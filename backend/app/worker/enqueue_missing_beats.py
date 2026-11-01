"""Remet en file d'analyse les morceaux analysés sans leurs temps : `make analyze-beats`.

Les morceaux analysés avant la migration 011 n'ont que BPM et tonalité. La nouvelle analyse remplace la ligne
Essentia (mêmes valeurs si l'extrait n'a pas changé) et ajoute les temps ; le statut reste « done ».
Tourne dans le conteneur `api` : n'importe pas `worker.main`, qui a besoin d'Essentia.
"""

from __future__ import annotations

import asyncio

from app.adapters.analysis_repository import AnalysisRepository
from app.adapters.db import Database
from app.adapters.queue import TaskQueue
from app.config import get_settings
from app.services.track_analysis import enqueue_missing_beats


async def main() -> None:
    """Ouvre la base et la file, met en file les morceaux sans temps, puis affiche le bilan."""
    settings = get_settings()
    db = await Database.connect(settings.database_url)
    queue = await TaskQueue.connect(settings.redis_url)
    try:
        queued, already_queued = await enqueue_missing_beats(AnalysisRepository(db), queue)
    finally:
        await queue.close()
        await db.close()
    print(f"{queued} morceau(x) remis en file pour mesurer leurs temps, {already_queued} déjà en file.")


if __name__ == "__main__":
    asyncio.run(main())
