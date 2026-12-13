"""Recherche de vidéos par l'API YouTube Data v3 (`search.list`) : 100 recherches par jour et par projet.

La clé part dans un en-tête, jamais dans l'URL : httpx écrit les URL dans les logs. Ce que l'API renvoie se
garde 30 jours au plus (voir `VideoRepository`).
"""

from __future__ import annotations

import html
import logging
from dataclasses import dataclass

import httpx

log = logging.getLogger(__name__)

SEARCH_URL = "https://www.googleapis.com/youtube/v3/search"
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
        try:
            resp = await self._client.get(
                SEARCH_URL,
                params={
                    "part": "snippet",
                    "q": words,
                    "type": "video",
                    "videoEmbeddable": "true",
                    "videoSyndicated": "true",
                    "regionCode": REGION,
                    "maxResults": limit,
                },
                headers={"X-Goog-Api-Key": self._api_key},
                timeout=10,
            )
        except httpx.HTTPError as e:
            raise YouTubeSearchError(f"YouTube injoignable : {e.__class__.__name__}") from e
        if resp.status_code != 200:
            raise _error(resp)
        return [
            YouTubeResult(
                video_id=item["id"]["videoId"],
                title=html.unescape(item["snippet"]["title"]),  # YouTube écrit « &amp; » pour « & »
                channel=html.unescape(item["snippet"]["channelTitle"]),
            )
            for item in resp.json().get("items", [])
        ]


def _error(resp: httpx.Response) -> YouTubeSearchError:
    """Traduit un refus de YouTube ; seul son code de raison est journalisé."""
    try:
        reasons = {e.get("reason", "") for e in resp.json()["error"].get("errors", [])}
    except (ValueError, KeyError, TypeError, AttributeError):
        reasons = set()
    if resp.status_code == 429 or reasons & _QUOTA_REASONS:
        return YouTubeQuotaError("Recherches YouTube du jour épuisées")
    log.warning("Recherche YouTube refusée : HTTP %s, %s", resp.status_code, ", ".join(sorted(reasons)))
    return YouTubeSearchError(f"YouTube a répondu HTTP {resp.status_code}")
