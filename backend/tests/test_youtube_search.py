"""Recherche YouTube testée contre une fausse API (httpx.MockTransport) : aucun appel réseau."""

import logging
from collections.abc import Callable

import httpx
import pytest

from app.adapters.youtube_search import (
    YouTubeQuotaError,
    YouTubeResult,
    YouTubeSearch,
    YouTubeSearchError,
)

pytestmark = pytest.mark.anyio


def _youtube(respond: Callable[[httpx.Request], httpx.Response]) -> YouTubeSearch:
    """Recherche branchée sur une fausse API."""
    return YouTubeSearch(httpx.AsyncClient(transport=httpx.MockTransport(respond)), "cle-secrete")


def _refusal(status: int, reason: str) -> Callable[[httpx.Request], httpx.Response]:
    """Fausse API qui refuse, comme YouTube, avec ce code de raison."""
    return lambda _req: httpx.Response(status, json={"error": {"errors": [{"reason": reason}]}})


async def test_finds_videos_without_writing_the_key_in_the_url(caplog: pytest.LogCaptureFixture) -> None:
    def respond(request: httpx.Request) -> httpx.Response:
        """Répond comme YouTube ; la clé doit être dans l'en-tête seulement."""
        assert request.headers["X-Goog-Api-Key"] == "cle-secrete"
        assert request.url.params["q"] == "Artiste Titre & Co"
        assert request.url.params["videoEmbeddable"] == "true"
        snippet = {"title": "Titre &amp; Co", "channelTitle": "Artiste"}
        return httpx.Response(200, json={"items": [{"id": {"videoId": "n4tK7LYFxI0"}, "snippet": snippet}]})

    with caplog.at_level(logging.DEBUG):
        found = await _youtube(respond).search("Artiste Titre & Co")
    assert found == [YouTubeResult("n4tK7LYFxI0", "Titre & Co", "Artiste")]
    assert "cle-secrete" not in caplog.text


async def test_no_result() -> None:
    assert await _youtube(lambda _req: httpx.Response(200, json={"items": []})).search("rien") == []


@pytest.mark.parametrize(("status", "reason"), [(403, "quotaExceeded"), (429, "autre")])
async def test_quota(status: int, reason: str) -> None:
    with pytest.raises(YouTubeQuotaError):
        await _youtube(_refusal(status, reason)).search("x")


@pytest.mark.parametrize(
    "respond",
    [_refusal(400, "keyInvalid"), _refusal(403, "forbidden"), lambda _req: httpx.Response(500, text="panne")],
)
async def test_other_refusals_are_not_a_quota(respond: Callable[[httpx.Request], httpx.Response]) -> None:
    with pytest.raises(YouTubeSearchError) as exc:
        await _youtube(respond).search("x")
    assert not isinstance(exc.value, YouTubeQuotaError)


async def test_playable_drops_dead_and_blocked_videos() -> None:
    def video(video_id: str, embeddable: bool = True, region: dict[str, list[str]] | None = None) -> dict:
        """Vidéo telle que la décrit YouTube."""
        details = {} if region is None else {"regionRestriction": region}
        return {"id": video_id, "status": {"embeddable": embeddable}, "contentDetails": details}

    items = [
        video("libre"),
        video("pas-integrable", embeddable=False),
        video("ok-en-france", region={"allowed": ["BE", "FR"]}),
        video("pas-en-france", region={"allowed": ["US"]}),
        video("bloquee-ailleurs", region={"blocked": ["US"]}),
        video("bloquee-ici", region={"blocked": ["FR"]}),
    ]
    youtube = _youtube(lambda _req: httpx.Response(200, json={"items": items}))
    asked = [item["id"] for item in items] + ["supprimee"]
    assert await youtube.playable(asked) == {"libre", "ok-en-france", "bloquee-ailleurs"}


async def test_playable_asks_50_videos_at_a_time() -> None:
    sizes: list[int] = []

    def respond(request: httpx.Request) -> httpx.Response:
        """Note combien de vidéos sont demandées."""
        sizes.append(len(request.url.params["id"].split(",")))
        return httpx.Response(200, json={"items": []})

    assert await _youtube(respond).playable([f"v{n}" for n in range(120)]) == set()
    assert sizes == [50, 50, 20]


async def test_network_error() -> None:
    def respond(request: httpx.Request) -> httpx.Response:
        """Simule une coupure réseau."""
        raise httpx.ConnectError("coupé", request=request)

    with pytest.raises(YouTubeSearchError):
        await _youtube(respond).search("x")
