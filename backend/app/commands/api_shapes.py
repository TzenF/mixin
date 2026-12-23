"""Écrit les réponses de l'API, champ par champ : `make api-shapes`.

Le front y compare son faux serveur de démo (`demo-contract.spec.ts`) : un champ renommé ici fait échouer
ses tests. Sur la sortie standard, un extrait du schéma OpenAPI : le code et le corps de chaque réponse
réussie, et les modèles qu'elles utilisent. `make check-api-shapes` vérifie le fichier du front.
"""

from __future__ import annotations

import json
import sys
from typing import Any

from app.main import app

# Ce qui ne change pas la forme d'une réponse : textes, valeurs par défaut, formats.
_NOISE = ("title", "description", "default", "examples", "format", "propertyNames")


def _shape(schema: Any) -> Any:
    """Schéma sans ses textes ; les noms de champs (`properties`), eux, sont tous gardés."""
    if isinstance(schema, list):
        return [_shape(item) for item in schema]
    if not isinstance(schema, dict):
        return schema
    return {
        key: {name: _shape(field) for name, field in value.items()} if key == "properties" else _shape(value)
        for key, value in schema.items()
        if key not in _NOISE
    }


def _models_in(shape: Any) -> set[str]:
    """Noms des modèles cités par ce schéma (`$ref`)."""
    if isinstance(shape, list):
        return {name for item in shape for name in _models_in(item)}
    if not isinstance(shape, dict):
        return set()
    own = {shape["$ref"].rsplit("/", 1)[-1]} if isinstance(shape.get("$ref"), str) else set()
    return own | {name for value in shape.values() for name in _models_in(value)}


def api_shapes(openapi: dict[str, Any]) -> dict[str, Any]:
    """Pour chaque route : code et schéma (null = vide) de sa réponse réussie ; puis les modèles utilisés."""
    routes: dict[str, Any] = {}
    for path, operations in openapi["paths"].items():
        for method, operation in operations.items():
            status, response = next(
                (code, body) for code, body in operation["responses"].items() if code.startswith("2")
            )
            schema = response.get("content", {}).get("application/json", {}).get("schema")
            routes[f"{method.upper()} {path}"] = {"status": int(status), "body": _shape(schema)}
    schemas = openapi["components"]["schemas"]
    models: dict[str, Any] = {}
    waiting = _models_in(list(routes.values()))
    while waiting:
        name = waiting.pop()
        if name not in models:
            models[name] = _shape(schemas[name])
            waiting |= _models_in(models[name])
    return {"routes": routes, "models": dict(sorted(models.items()))}


def main() -> None:
    """Écrit le JSON sur la sortie standard."""
    json.dump(api_shapes(app.openapi()), sys.stdout, ensure_ascii=False, indent=2)
    sys.stdout.write("\n")


if __name__ == "__main__":
    main()
