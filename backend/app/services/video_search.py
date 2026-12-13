"""Cas d'usage « trouver la vidéo d'un morceau » : à sa première écoute, une recherche, gardée 30 jours."""

from __future__ import annotations

from typing import Literal, Protocol
from uuid import UUID

from app.adapters.video_repository import TrackVideo, VideoRepository
from app.adapters.youtube_search import YouTubeQuotaError, YouTubeResult, YouTubeSearchError
from app.domain.video_choice import rank_videos

VideoMissingReason = Literal["no_key", "no_result", "quota", "search_failed", "blocked"]

_MESSAGES: dict[VideoMissingReason, str] = {
    "no_key": "Pas encore de vidéo pour ce morceau",
    "no_result": "La bonne vidéo n'a pas été trouvée : colle son lien",
    "quota": "Les recherches YouTube du jour sont épuisées : colle un lien, ou réessaie demain",
    "search_failed": "La recherche sur YouTube n'a pas marché : colle un lien, ou réessaie",
    "blocked": "Aucune vidéo trouvée ne peut être lue ici : colle le lien d'une autre",
}


class VideoNotFoundError(Exception):
    """Aucune vidéo trouvée pour ce morceau ; `reason` dit pourquoi."""

    def __init__(self, reason: VideoMissingReason) -> None:
        super().__init__(_MESSAGES[reason])
        self.reason = reason


class VideoSource(Protocol):
    """Ce dont le service a besoin de YouTube."""

    async def search(self, words: str) -> list[YouTubeResult]:
        """Cherche des vidéos."""
        ...


class VideoFinder:
    """Trouve et enregistre la vidéo d'un morceau qui n'en a pas."""

    def __init__(self, videos: VideoRepository, youtube: VideoSource | None) -> None:
        """`youtube` vaut None quand aucune clé n'est configurée."""
        self._videos = videos
        self._youtube = youtube

    async def find(self, track_id: UUID, title: str, artists: list[str]) -> TrackVideo:
        """Vidéo connue du morceau, sinon cherchée et enregistrée ; VideoNotFoundError si rien ne convient."""
        known = await self._videos.find(track_id)
        if known is not None:
            return known
        ids = await self._search(title, artists)
        if not ids:
            raise VideoNotFoundError("no_result")
        return await self._videos.save_found(track_id, ids[0], ids[1:])

    async def replace_blocked(
        self, track_id: UUID, title: str, artists: list[str], blocked: str
    ) -> TrackVideo:
        """Vidéo suivante quand celle-ci est bloquée ; VideoNotFoundError s'il n'y en a plus."""
        known = await self._videos.find(track_id)
        if known is not None and known.video_id != blocked:
            return known  # déjà remplacée entre-temps
        if known is not None and known.origin == "manual":
            raise VideoNotFoundError("blocked")
        following = await self._videos.use_next(track_id, blocked)
        if following is not None:
            return following
        if known is not None and await self._videos.has_candidates(track_id):
            raise VideoNotFoundError("blocked")
        ids = [video_id for video_id in await self._search(title, artists) if video_id != blocked]
        if not ids:
            await self._videos.save_found(track_id, blocked)  # retenu, pour ne pas rechercher à chaque écoute
            raise VideoNotFoundError("blocked")
        return await self._videos.save_found(track_id, ids[0], ids[1:])

    async def _search(self, title: str, artists: list[str]) -> list[str]:
        """Identifiants des vidéos qui conviennent, la meilleure d'abord (coûte une recherche)."""
        if self._youtube is None:
            raise VideoNotFoundError("no_key")
        try:
            results = await self._youtube.search(" ".join([", ".join(artists), title]).strip())
        except YouTubeQuotaError as e:
            raise VideoNotFoundError("quota") from e
        except YouTubeSearchError as e:
            raise VideoNotFoundError("search_failed") from e
        return [results[rank].video_id for rank in rank_videos(title, [r.title for r in results])]
