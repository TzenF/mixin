"""Accès aux vidéos YouTube des morceaux (`track_video`) : une vidéo au plus par morceau."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal
from uuid import UUID

from app.adapters.db import Queryable

VideoOrigin = Literal["manual", "search"]
# YouTube : après 30 jours, un résultat de son API est effacé ou revérifié (règle III.E.4.d, lue en 12/2026).
SEARCH_MAX_DAYS = 30
# Revérifier bien avant laisse de la marge si l'ordinateur reste éteint.
CHECK_AFTER_DAYS = 7


@dataclass(frozen=True, slots=True)
class TrackVideo:
    """Vidéo d'un morceau : identifiant YouTube, et d'où elle vient (lien collé ou recherche)."""

    video_id: str
    origin: VideoOrigin


@dataclass(frozen=True, slots=True)
class FoundVideo:
    """Vidéo trouvée par recherche : morceau, identifiant et remplaçantes (None : jamais relevées)."""

    track_id: UUID
    video_id: str
    candidates: list[str] | None


class VideoRepository:
    """Lecture et écriture de la vidéo d'un morceau."""

    def __init__(self, db: Queryable) -> None:
        self._db = db

    async def find(self, track_id: UUID) -> TrackVideo | None:
        """Vidéo du morceau ; None s'il n'en a pas, ou si une recherche n'a pas été revérifiée à temps."""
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
                   SET video_id = EXCLUDED.video_id, origin = EXCLUDED.origin,
                       found_at = now(), candidates = NULL""",
            {"track": track_id, "video": video.video_id, "origin": video.origin},
        )

    async def save_found(self, track_id: UUID, video_id: str, candidates: Sequence[str] = ()) -> TrackVideo:
        """Enregistre une vidéo trouvée et ses remplaçantes, sauf si un lien est collé ; renvoie la gardée."""
        await self._db.fetch_one(
            """INSERT INTO track_video (track_id, video_id, origin, candidates)
               VALUES (%(track)s, %(video)s, 'search', %(candidates)s::text[])
               ON CONFLICT (track_id) DO UPDATE
                   SET video_id = EXCLUDED.video_id, candidates = EXCLUDED.candidates, found_at = now()
                   WHERE track_video.origin = 'search'""",
            {"track": track_id, "video": video_id, "candidates": list(candidates)},
        )
        return await self.find(track_id) or TrackVideo(video_id=video_id, origin="search")

    async def use_next(self, track_id: UUID, blocked: str) -> TrackVideo | None:
        """Remplace cette vidéo bloquée par la suivante de la même recherche ; None s'il n'en reste pas."""
        row = await self._db.fetch_one(
            """UPDATE track_video SET video_id = candidates[1], candidates = candidates[2:]
               WHERE track_id = %(track)s AND origin = 'search' AND video_id = %(blocked)s
                 AND cardinality(candidates) > 0
               RETURNING video_id""",
            {"track": track_id, "blocked": blocked},
        )
        return TrackVideo(video_id=row["video_id"], origin="search") if row else None

    async def has_candidates(self, track_id: UUID) -> bool:
        """Vrai si les remplaçantes ont été relevées, même s'il n'en reste aucune."""
        row = await self._db.fetch_one(
            "SELECT 1 FROM track_video WHERE track_id = %(track)s AND candidates IS NOT NULL",
            {"track": track_id},
        )
        return row is not None

    async def due_for_check(self) -> list[FoundVideo]:
        """Vidéos trouvées par recherche qu'il est temps de revérifier."""
        rows = await self._db.fetch_all(
            """SELECT track_id, video_id, candidates FROM track_video
               WHERE origin = 'search' AND found_at <= now() - make_interval(days => %(days)s::int)""",
            {"days": CHECK_AFTER_DAYS},
        )
        return [FoundVideo(r["track_id"], r["video_id"], r["candidates"]) for r in rows]

    async def keep_checked(self, before: FoundVideo, video_id: str, candidates: list[str] | None) -> None:
        """Garde cette vidéo revérifiée pour 30 jours, sauf si elle a changé entre-temps."""
        await self._db.fetch_one(
            """UPDATE track_video
               SET video_id = %(video)s, candidates = %(candidates)s::text[], found_at = now()
               WHERE track_id = %(track)s AND origin = 'search' AND video_id = %(before)s""",
            {
                "track": before.track_id,
                "before": before.video_id,
                "video": video_id,
                "candidates": candidates,
            },
        )

    async def delete_dead(self, dead: FoundVideo) -> None:
        """Efface une vidéo qui ne marche plus, sauf si elle a changé entre-temps."""
        await self._db.fetch_one(
            """DELETE FROM track_video
               WHERE track_id = %(track)s AND origin = 'search' AND video_id = %(video)s""",
            {"track": dead.track_id, "video": dead.video_id},
        )

    async def delete_expired(self) -> int:
        """Efface les vidéos trouvées par recherche et non revérifiées à temps ; renvoie leur nombre."""
        rows = await self._db.fetch_all(
            """DELETE FROM track_video
               WHERE origin = 'search' AND found_at <= now() - make_interval(days => %(days)s::int)
               RETURNING track_id""",
            {"days": SEARCH_MAX_DAYS},
        )
        return len(rows)

    async def delete(self, track_id: UUID) -> None:
        """Efface la vidéo du morceau (sans effet s'il n'en a pas)."""
        await self._db.fetch_one("DELETE FROM track_video WHERE track_id = %(track)s", {"track": track_id})
