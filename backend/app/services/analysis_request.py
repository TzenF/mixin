"""Demander l'analyse de morceaux : seul chemin de « non analysé » (not_requested) vers « en attente ».

Utilisé par le bouton « Analyser », l'import de playlists, les sources automatiques de l'Explorer et l'ajout
d'un morceau à une playlist ou aux favoris. À appeler après la validation (commit) : sinon le worker pourrait
chercher un morceau pas encore visible.
"""

from __future__ import annotations

import logging
from typing import Protocol
from uuid import UUID

from app.adapters.db import Database
from app.adapters.track_repository import TrackRepository

log = logging.getLogger(__name__)


class AnalysisQueue(Protocol):
    """Ce dont on a besoin de la file de tâches."""

    async def enqueue_analysis(self, track_id: str) -> str | None:
        """Met l'analyse d'un morceau en file."""
        ...


class AnalysisRequester:
    """Fait passer des morceaux non analysés en attente, puis les met en file d'analyse."""

    def __init__(self, db: Database, queue: AnalysisQueue) -> None:
        self._db = db
        self._queue = queue

    async def request(self, track_ids: list[UUID]) -> int:
        """Demande l'analyse de ceux qui ne l'avaient pas encore ; renvoie combien ont été mis en file."""
        requested = await TrackRepository(self._db).request_analysis(track_ids)
        queued = 0
        for track_id in requested:
            try:
                await self._queue.enqueue_analysis(str(track_id))
                queued += 1
            except Exception:
                # Déjà « pending » : `make analyze-pending` le relancera.
                log.exception("Mise en file impossible pour %s", track_id)
        return queued
