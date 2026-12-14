"""Cas d'usage « garder les vidéos tant qu'elles marchent » : revérifier celles de la recherche."""

from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol

from app.adapters.video_repository import FoundVideo, VideoRepository


class VideoStatusSource(Protocol):
    """Ce dont le service a besoin de YouTube."""

    async def playable(self, video_ids: Sequence[str]) -> set[str]:
        """Garde les vidéos encore lisibles."""
        ...


class VideoChecker:
    """Revérifie des vidéos auprès de YouTube et met la base à jour."""

    def __init__(self, videos: VideoRepository, youtube: VideoStatusSource) -> None:
        self._videos = videos
        self._youtube = youtube

    async def check(self, found: Sequence[FoundVideo]) -> int:
        """Garde celles qui marchent, remplace ou efface les autres ; renvoie le nombre de vidéos mortes."""
        ids = dict.fromkeys(i for video in found for i in [video.video_id, *(video.candidates or [])])
        alive = await self._youtube.playable(list(ids))
        dead = 0
        for video in found:
            spares = None if video.candidates is None else [i for i in video.candidates if i in alive]
            if video.video_id in alive:
                await self._videos.keep_checked(video, video.video_id, spares)
                continue
            dead += 1
            if spares:
                await self._videos.keep_checked(video, spares[0], spares[1:])
            else:
                await self._videos.delete_dead(video)  # une nouvelle recherche se fera à la prochaine écoute
        return dead
