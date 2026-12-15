"""Charge le contenu de la vitrine dans une base vide : `make showcase-load`.

Lit le JSON écrit par `make showcase-export` sur l'entrée standard. Refuse une base qui a déjà des morceaux :
jamais sur la base de dev.
"""

from __future__ import annotations

import asyncio
import json
import sys

from app.adapters.db import Database
from app.config import get_settings
from app.domain.showcase import ShowcaseError, from_json
from app.services.showcase import load_showcase


async def main() -> int:
    """Lit le fichier, le charge et affiche le bilan ; renvoie le code de sortie."""
    try:
        content = from_json(json.loads(sys.stdin.read()))
    except (json.JSONDecodeError, ShowcaseError) as e:
        print(f"Fichier refusé :\n{e}", file=sys.stderr)
        return 1
    db = await Database.connect(get_settings().database_url)
    try:
        loaded = await load_showcase(db, content)
    except ShowcaseError as e:
        print(f"Refusé : {e}", file=sys.stderr)
        return 1
    finally:
        await db.close()
    print(f"{loaded.tracks} morceaux chargés ; compte modèle {loaded.model_id}.", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
