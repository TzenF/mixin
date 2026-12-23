"""Charge le set de la démo dans une base neuve, pour essayer la vraie appli sans Spotify : `make seed-dev`.

Lit `db/showcase/set.json` sur l'entrée standard. Relancée, la commande ne change rien. Elle refuse une base
qui contient déjà un compte. La connexion à ce compte demande `DEV_LOGIN=true` (voir `app/api/dev_login.py`).
"""

from __future__ import annotations

import asyncio
import json
import sys

from app.adapters.db import Database
from app.config import get_settings
from app.domain.showcase import ShowcaseError, from_json
from app.services.dev_seed import SEED_NAME, DatabaseInUseError, seed


async def main() -> int:
    """Lit le contenu et charge le compte d'essai ; renvoie le code de sortie."""
    settings = get_settings()
    if settings.is_production:
        print("Pas de compte d'essai en production.", file=sys.stderr)
        return 1
    try:
        content = from_json(json.loads(sys.stdin.read()))
    except (json.JSONDecodeError, ShowcaseError) as e:
        print(f"Fichier refusé :\n{e}", file=sys.stderr)
        return 1
    db = await Database.connect(settings.database_url)
    try:
        created = await seed(db, content)
    except DatabaseInUseError as e:
        print(e, file=sys.stderr)
        return 1
    finally:
        await db.close()
    total = len(content.all_tracks())
    print(f"Compte « {SEED_NAME} » chargé : {total} morceaux." if created else "Déjà chargé, rien à faire.")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
