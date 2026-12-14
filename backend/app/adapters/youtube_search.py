"""API YouTube Data v3 : recherche (`search.list`, 100 par jour) et vérification (`videos.list`, à part).

La clé part dans un en-tête, jamais dans l'URL : httpx écrit les URL dans les logs. Ce que l'API renvoie se
garde 30 jours au plus sans être revérifié (voir `VideoRepository`).
"""

from __future__ import annotations

import html
import logging
from collections.abc import Sequence
from dataclasses import dataclass
from itertools import batched
from typing import Any

import httpx

log = logging.getLogger(__name__)

SEARCH_URL = "https://www.googleapis.com/youtube/v3/search"
VIDEOS_URL = "https://www.googleapis.com/youtube/v3/videos"
# Vidéos vérifiées par appel, au maximum.
CHECK_BATCH = 50
# Pays où la vidéo doit être lisible.
REGION = "FR"
_QUOTA_REASONS = frozenset({"quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded"})


class YouTubeSearchError(Exception):
    """La recherche n'a pas pu se faire (réseau, clé refusée, panne de YouTube)."""


class YouTubeQuotaError(YouTubeSearchError):
    """Les recherches du jour sont épuisées."""


@dataclass(frozen=True, slots=True)
class YouTubeResult:
    """Une vidéo trouvée : identifiant, titre et chaîne."""

    video_id: str
    title: str
    channel: str


class YouTubeSearch:
    """Accès à la recherche de YouTube."""

    def __init__(self, client: httpx.AsyncClient, api_key: str) -> None:
        self._client = client
        self._api_key = api_key

    async def search(self, words: str, limit: int = 10) -> list[YouTubeResult]:
        """Vidéos lisibles hors de YouTube qui répondent à ces mots, dans l'ordre de YouTube."""
        items = await self._items(
            SEARCH_URL,
            {
                "part": "snippet",
                "q": words,
                "type": "video",
                "videoEmbeddable": "true",
                "videoSyndicated": "true",
                "regionCode": REGION,
                "maxResults": limit,
            },
        )
        return [
            YouTubeResult(
                video_id=item["id"]["videoId"],
                title=html.unescape(item["snippet"]["title"]),  # YouTube écrit « &amp; » pour « & »
                channel=html.unescape(item["snippet"]["channelTitle"]),
            )
            for item in items
        ]

    async def playable(self, video_ids: Sequence[str]) -> set[str]:
        """Celles de ces vidéos qui existent encore et se lisent hors de YouTube."""
        found: set[str] = set()
        for batch in batched(video_ids, CHECK_BATCH, strict=False):
            items = await self._items(VIDEOS_URL, {"part": "status,contentDetails", "id": ",".join(batch)})
            found.update(item["id"] for item in items if _is_playable(item))
        return found

    async def _items(self, url: str, params: dict[str, str | int]) -> list[dict[str, Any]]:
        """Réponse de YouTube à cette demande ; YouTubeSearchError si elle échoue."""
        try:
            resp = await self._client.get(
                url, params=params, headers={"X-Goog-Api-Key": self._api_key}, timeout=10
            )
        except httpx.HTTPError as e:
            raise YouTubeSearchError(f"YouTube injoignable : {e.__class__.__name__}") from e
        if resp.status_code != 200:
            raise _error(resp)
        return resp.json().get("items", [])


def _is_playable(item: dict[str, Any]) -> bool:
    """Vrai si la vidéo se lit hors de YouTube et dans notre pays."""
    region = item.get("contentDetails", {}).get("regionRestriction", {})
    allowed = REGION in region.get("allowed", [REGION]) and REGION not in region.get("blocked", [])
    return bool(item.get("status", {}).get("embeddable")) and allowed


def _error(resp: httpx.Response) -> YouTubeSearchError:
    """Traduit un refus de YouTube ; seul son code de raison est journalisé."""
    try:
        reasons = {e.get("reason", "") for e in resp.json()["error"].get("errors", [])}
    except (ValueError, KeyError, TypeError, AttributeError):
        reasons = set()
    if resp.status_code == 429 or reasons & _QUOTA_REASONS:
        return YouTubeQuotaError("Recherches YouTube du jour épuisées")
    log.warning("Demande refusée par YouTube : HTTP %s, %s", resp.status_code, ", ".join(sorted(reasons)))
    return YouTubeSearchError(f"YouTube a répondu HTTP {resp.status_code}")
