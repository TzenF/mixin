"""Cas d'usage « trouver la vidéo d'un morceau » : à sa première écoute, une recherche, gardée 30 jours."""

from __future__ import annotations

from typing import Literal, Protocol
from uuid import UUID

from app.adapters.video_repository import TrackVideo, VideoRepository
from app.adapters.youtube_search import YouTubeQuotaError, YouTubeResult, YouTubeSearchError
from app.domain.video_choice import choose_video

VideoMissingReason = Literal["no_key", "no_result", "quota", "search_failed"]

_MESSAGES: dict[VideoMissingReason, str] = {
    "no_key": "Pas encore de vidéo pour ce morceau",
    "no_result": "La bonne vidéo n'a pas été trouvée : colle son lien",
    "quota": "Les recherches YouTube du jour sont épuisées : colle un lien, ou réessaie demain",
    "search_failed": "La recherche sur YouTube n'a pas marché : colle un lien, ou réessaie",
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
        if self._youtube is None:
            raise VideoNotFoundError("no_key")
        try:
            results = await self._youtube.search(" ".join([", ".join(artists), title]).strip())
        except YouTubeQuotaError as e:
            raise VideoNotFoundError("quota") from e
        except YouTubeSearchError as e:
            raise VideoNotFoundError("search_failed") from e
        rank = choose_video(title, [r.title for r in results])
        if rank is None:
            raise VideoNotFoundError("no_result")
        return await self._videos.save_found(track_id, results[rank].video_id)
