"""Accès aux vidéos YouTube des morceaux (`track_video`) : une vidéo au plus par morceau."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal
from uuid import UUID

from app.adapters.db import Queryable

VideoOrigin = Literal["manual", "search"]
# Durée maximale de conservation d'un résultat de l'API YouTube (conditions lues le 12/12/2026).
SEARCH_MAX_DAYS = 30


@dataclass(frozen=True, slots=True)
class TrackVideo:
    """Vidéo d'un morceau : identifiant YouTube, et d'où elle vient (lien collé ou recherche)."""

    video_id: str
    origin: VideoOrigin


class VideoRepository:
    """Lecture et écriture de la vidéo d'un morceau."""

    def __init__(self, db: Queryable) -> None:
        self._db = db

    async def find(self, track_id: UUID) -> TrackVideo | None:
        """Vidéo du morceau ; None s'il n'en a pas, ou si elle vient d'une recherche trop ancienne."""
        row = await self._db.fetch_one(
            """SELECT video_id, origin FROM track_video
               WHERE track_id = %(track)s
                 AND (origin = 'manual' OR found_at > now() - make_interval(days => %(days)s::int))""",
            {"track": track_id, "days": SEARCH_MAX_DAYS},
        )
        return TrackVideo(video_id=row["video_id"], origin=row["origin"]) if row else None

    async def save(self, track_id: UUID, video: TrackVideo) -> None:
        """Enregistre la vidéo du morceau en remplaçant la précédente."""
        await self._db.fetch_one(
            """INSERT INTO track_video (track_id, video_id, origin)
               VALUES (%(track)s, %(video)s, %(origin)s)
               ON CONFLICT (track_id) DO UPDATE
                   SET video_id = EXCLUDED.video_id, origin = EXCLUDED.origin, found_at = now()""",
            {"track": track_id, "video": video.video_id, "origin": video.origin},
        )

    async def delete(self, track_id: UUID) -> None:
        """Efface la vidéo du morceau (sans effet s'il n'en a pas)."""
        await self._db.fetch_one("DELETE FROM track_video WHERE track_id = %(track)s", {"track": track_id})
