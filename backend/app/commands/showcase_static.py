"""Écrit les données de la démo statique depuis le contenu de la vitrine : `make showcase-static`.

Lit `db/showcase/set.json` sur l'entrée standard ; écrit sur la sortie standard le JSON chargé par le front
en démo : morceaux, set, réserve, et tous les enchaînements calculés par les fonctions SQL de la règle.
"""

from __future__ import annotations

import asyncio
import json
import sys

from app.adapters.db import Database
from app.adapters.transition_table import TransitionTable
from app.config import get_settings
from app.domain.showcase import ShowcaseError, from_json
from app.services.showcase_static import BPM_TOLERANCE, build_static_demo


async def main() -> int:
    """Lit le contenu, calcule les enchaînements et écrit le JSON ; renvoie le code de sortie."""
    try:
        content = from_json(json.loads(sys.stdin.read()))
    except (json.JSONDecodeError, ShowcaseError) as e:
        print(f"Fichier refusé :\n{e}", file=sys.stderr)
        return 1
    db = await Database.connect(get_settings().database_url)
    try:
        demo = await build_static_demo(content, TransitionTable(db), BPM_TOLERANCE)
    finally:
        await db.close()
    json.dump(demo, sys.stdout, ensure_ascii=False, separators=(",", ":"))
    sys.stdout.write("\n")
    print(f"{len(demo['tracks'])} morceaux, {len(demo['pairs'])} enchaînements.", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
