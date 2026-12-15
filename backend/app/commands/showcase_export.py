"""Écrit le contenu de la vitrine depuis la liste de l'auteur : `make showcase-export`.

Lit la liste (CSV séparé par des points-virgules) sur l'entrée standard, écrit le JSON sur la sortie standard.
Vidéos vérifiées auprès de YouTube : il faut la clé `YOUTUBE_API_KEY`. Rien n'est écrit en cas de refus.
"""

from __future__ import annotations

import argparse
import asyncio
import csv
import io
import json
import sys

import httpx

from app.adapters.db import Database
from app.adapters.track_repository import TrackRepository
from app.adapters.youtube_search import YouTubeSearch, YouTubeSearchError
from app.config import get_settings
from app.domain.showcase import ShowcaseError, to_json
from app.services.showcase import build_showcase


async def main(set_name: str) -> int:
    """Lit la liste, construit le contenu et l'écrit ; renvoie le code de sortie."""
    settings = get_settings()
    if not settings.youtube_api_key:
        print("Clé YouTube absente : les vidéos ne peuvent pas être vérifiées.", file=sys.stderr)
        return 1
    rows = list(csv.DictReader(io.StringIO(sys.stdin.read().lstrip("﻿")), delimiter=";"))
    db = await Database.connect(settings.database_url)
    try:
        async with httpx.AsyncClient() as client:
            youtube = YouTubeSearch(client, settings.youtube_api_key)
            content = await build_showcase(rows, set_name, TrackRepository(db), youtube)
    except ShowcaseError as e:
        print("Refusé :\n- " + "\n- ".join(e.problems), file=sys.stderr)
        return 1
    except YouTubeSearchError as e:
        print(f"Vidéos non vérifiées : {e}", file=sys.stderr)
        return 1
    finally:
        await db.close()
    json.dump(to_json(content), sys.stdout, ensure_ascii=False, indent=2)
    sys.stdout.write("\n")
    print(f"{len(content.tracks)} morceaux dans le set, {len(content.reserve)} en réserve.", file=sys.stderr)
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("set_name", help="nom du set affiché sur la vitrine")
    sys.exit(asyncio.run(main(parser.parse_args().set_name)))
