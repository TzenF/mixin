"""Vidéo YouTube d'un morceau : coller un lien, le remplacer, l'effacer ; recherche trop ancienne ignorée."""

import uuid
from dataclasses import dataclass, field
from typing import Annotated

import psycopg
import pytest
from fastapi import Depends
from fastapi.testclient import TestClient

from app.adapters.db import Database
from app.adapters.video_repository import TrackVideo, VideoRepository
from app.adapters.youtube_search import YouTubeQuotaError, YouTubeResult, YouTubeSearchError
from app.api.deps import get_video_finder, get_video_repository
from app.config import get_settings
from app.services.video_search import VideoFinder, VideoNotFoundError
from tests.conftest import requires_services

pytestmark = requires_services

SHINE = "n4tK7LYFxI0"
SKY_HIGH = "TW9d8vYrVFQ"


@pytest.fixture
def track(tracks: dict[str, uuid.UUID]) -> uuid.UUID:
    """Un morceau de test sans vidéo."""
    return tracks["Von dutch"]


@dataclass
class FakeYouTube:
    """Fausse recherche : renvoie ces vidéos ou lève cette erreur ; note les recherches."""

    results: list[YouTubeResult] = field(default_factory=list)
    error: Exception | None = None
    calls: list[str] = field(default_factory=list)

    async def search(self, words: str) -> list[YouTubeResult]:
        """Note la recherche et répond."""
        self.calls.append(words)
        if self.error is not None:
            raise self.error
        return self.results


@pytest.fixture
def fake_youtube(client: TestClient) -> FakeYouTube:
    """Remplace YouTube par un faux dans l'application de test (la base reste la vraie)."""
    youtube = FakeYouTube()

    def finder(videos: Annotated[VideoRepository, Depends(get_video_repository)]) -> VideoFinder:
        """Service branché sur la fausse recherche."""
        return VideoFinder(videos, youtube)

    client.app.dependency_overrides[get_video_finder] = finder
    return youtube


def _age(track_id: uuid.UUID, days: int) -> None:
    """Vieillit la vidéo du morceau du nombre de jours donné."""
    with psycopg.connect(get_settings().database_url, autocommit=True) as conn:
        conn.execute(
            "UPDATE track_video SET found_at = now() - make_interval(days => %s) WHERE track_id = %s",
            (days, track_id),
        )


def test_paste_replace_and_delete(logged_in_client: TestClient, track: uuid.UUID) -> None:
    url = f"/tracks/{track}/video"
    missing = logged_in_client.get(url)
    assert (missing.status_code, missing.json()["reason"]) == (404, "no_video")

    saved = logged_in_client.put(url, json={"link": f"https://youtu.be/{SHINE}?si=abc"})
    assert (saved.status_code, saved.json()) == (200, {"video_id": SHINE, "origin": "manual"})
    assert logged_in_client.get(url).json() == {"video_id": SHINE, "origin": "manual"}

    logged_in_client.put(url, json={"link": f"https://www.youtube.com/watch?v={SKY_HIGH}"})
    assert logged_in_client.get(url).json()["video_id"] == SKY_HIGH

    for _ in range(2):  # deux fois : sans effet la seconde
        assert logged_in_client.delete(url).status_code == 204
    assert logged_in_client.get(url).status_code == 404


def test_a_bad_link_changes_nothing(logged_in_client: TestClient, track: uuid.UUID) -> None:
    url = f"/tracks/{track}/video"
    logged_in_client.put(url, json={"link": f"https://youtu.be/{SHINE}"})

    refused = logged_in_client.put(url, json={"link": "https://www.deezer.com/fr/track/2651012"})
    assert refused.status_code == 422 and "YouTube" in refused.json()["detail"]
    for body in ({}, {"link": ""}, {"link": "x" * 2001}):
        assert logged_in_client.put(url, json=body).status_code == 422, body
    assert logged_in_client.get(url).json()["video_id"] == SHINE


def test_two_tracks_can_share_a_video(logged_in_client: TestClient, tracks: dict[str, uuid.UUID]) -> None:
    for title in ("Von dutch", "Dernière danse"):
        resp = logged_in_client.put(
            f"/tracks/{tracks[title]}/video", json={"link": f"https://youtu.be/{SHINE}"}
        )
        assert resp.status_code == 200


def test_unknown_track(logged_in_client: TestClient) -> None:
    url = f"/tracks/{uuid.uuid4()}/video"
    missing = logged_in_client.get(url)
    assert missing.status_code == 404 and "reason" not in missing.json()  # à distinguer de « pas de vidéo »
    assert logged_in_client.put(url, json={"link": f"https://youtu.be/{SHINE}"}).status_code == 404


def test_video_requires_a_session(client: TestClient) -> None:
    url = f"/tracks/{uuid.uuid4()}/video"
    assert client.get(url).status_code == 401
    assert client.put(url, json={"link": f"https://youtu.be/{SHINE}"}).status_code == 401
    assert client.delete(url).status_code == 401
    assert client.post(f"{url}/search").status_code == 401
    assert client.post(f"{url}/next", json={"blocked": SHINE}).status_code == 401


@pytest.mark.anyio
async def test_an_old_search_result_is_ignored(db: Database, track: uuid.UUID) -> None:
    videos = VideoRepository(db)
    found = TrackVideo(video_id=SHINE, origin="search")
    await videos.save(track, found)
    _age(track, 29)
    assert await videos.find(track) == found
    _age(track, 31)
    assert await videos.find(track) is None

    await videos.save(track, found)  # retrouvée : le délai repart de zéro
    assert await videos.find(track) == found


@pytest.mark.anyio
async def test_a_pasted_link_never_expires(db: Database, track: uuid.UUID) -> None:
    videos = VideoRepository(db)
    pasted = TrackVideo(video_id=SHINE, origin="manual")
    await videos.save(track, pasted)
    _age(track, 400)
    assert await videos.find(track) == pasted


@pytest.mark.anyio
async def test_search_once_then_remember(db: Database, track: uuid.UUID) -> None:
    videos = VideoRepository(db)
    youtube = FakeYouTube(
        [
            YouTubeResult(SKY_HIGH, "Von dutch (Live)", "Charli"),
            YouTubeResult(SHINE, "Charli xcx - Von dutch", "Charli"),
        ]
    )
    finder = VideoFinder(videos, youtube)
    found = TrackVideo(video_id=SHINE, origin="search")
    for _ in range(2):  # la seconde écoute ne cherche plus
        assert await finder.find(track, "Von dutch", ["Charli xcx", "Autre"]) == found
    assert youtube.calls == ["Charli xcx, Autre Von dutch"]

    _age(track, 31)  # trop ancienne : redemandée
    assert await finder.find(track, "Von dutch", []) == found
    assert youtube.calls[1:] == ["Von dutch"]


@pytest.mark.anyio
async def test_search_never_replaces_a_pasted_link(db: Database, track: uuid.UUID) -> None:
    videos = VideoRepository(db)
    pasted = TrackVideo(video_id=SHINE, origin="manual")
    await videos.save(track, pasted)
    assert await VideoFinder(videos, None).find(track, "Von dutch", []) == pasted
    assert await videos.save_found(track, SKY_HIGH) == pasted  # lien collé pendant la recherche


@pytest.mark.anyio
async def test_a_blocked_video_gives_way_to_the_next(db: Database, track: uuid.UUID) -> None:
    videos = VideoRepository(db)
    youtube = FakeYouTube(
        [
            YouTubeResult(SKY_HIGH, "Von dutch (Remix)", "Autre"),
            YouTubeResult(SHINE, "Charli xcx - Von dutch", "Charli"),
        ]
    )
    finder = VideoFinder(videos, youtube)
    await finder.find(track, "Von dutch", [])

    for _ in range(2):  # deux pages ouvertes signalent le même blocage : on n'avance que d'une vidéo
        assert (await finder.replace_blocked(track, "Von dutch", [], SHINE)).video_id == SKY_HIGH
    for _ in range(2):
        with pytest.raises(VideoNotFoundError) as exc:
            await finder.replace_blocked(track, "Von dutch", [], SKY_HIGH)
        assert exc.value.reason == "blocked"
    assert len(youtube.calls) == 1


@pytest.mark.anyio
async def test_a_video_found_before_candidates_is_searched_again_once(db: Database, track: uuid.UUID) -> None:
    videos = VideoRepository(db)
    await videos.save(track, TrackVideo(video_id=SHINE, origin="search"))  # remplaçantes jamais relevées
    youtube = FakeYouTube([YouTubeResult(SHINE, "Von dutch", "Charli")])
    for _ in range(2):
        with pytest.raises(VideoNotFoundError) as exc:
            await VideoFinder(videos, youtube).replace_blocked(track, "Von dutch", [], SHINE)
        assert exc.value.reason == "blocked"
    assert len(youtube.calls) == 1


@pytest.mark.anyio
async def test_a_blocked_pasted_link_is_kept(db: Database, track: uuid.UUID) -> None:
    videos = VideoRepository(db)
    pasted = TrackVideo(video_id=SHINE, origin="manual")
    await videos.save_found(track, SKY_HIGH, [SHINE])
    await videos.save(track, pasted)
    with pytest.raises(VideoNotFoundError):
        await VideoFinder(videos, FakeYouTube()).replace_blocked(track, "Von dutch", [], SHINE)
    assert await videos.find(track) == pasted


@pytest.mark.anyio
async def test_reasons_when_the_search_finds_nothing(db: Database, track: uuid.UUID) -> None:
    async def reason(youtube: FakeYouTube | None) -> str:
        """Raison donnée avec cette recherche."""
        with pytest.raises(VideoNotFoundError) as exc:
            await VideoFinder(VideoRepository(db), youtube).find(track, "Von dutch", [])
        return exc.value.reason

    assert await reason(None) == "no_key"
    assert await reason(FakeYouTube()) == "no_result"
    assert await reason(FakeYouTube(error=YouTubeQuotaError())) == "quota"
    assert await reason(FakeYouTube(error=YouTubeSearchError())) == "search_failed"
    assert await VideoRepository(db).find(track) is None


@pytest.mark.anyio
async def test_expired_searches_are_deleted(db: Database, tracks: dict[str, uuid.UUID]) -> None:
    videos = VideoRepository(db)
    old, pasted, recent = (tracks[t] for t in ("Von dutch", "Dernière danse", "Don't Wake Me Up"))
    await videos.save_found(old, SHINE)
    await videos.save(pasted, TrackVideo(video_id=SHINE, origin="manual"))
    await videos.save_found(recent, SHINE)
    _age(old, 31)
    _age(pasted, 31)

    assert await videos.delete_expired() >= 1
    rows = await db.fetch_all(
        "SELECT track_id FROM track_video WHERE track_id = ANY(%(ids)s)", {"ids": [old, pasted, recent]}
    )
    assert {r["track_id"] for r in rows} == {pasted, recent}


def test_search_route(logged_in_client: TestClient, track: uuid.UUID, fake_youtube: FakeYouTube) -> None:
    url = f"/tracks/{track}/video/search"
    missing = logged_in_client.post(url)
    assert (missing.status_code, missing.json()["reason"]) == (404, "no_result")

    fake_youtube.results = [YouTubeResult(SHINE, "Von dutch", "Charli")]
    assert logged_in_client.post(url).json() == {"video_id": SHINE, "origin": "search"}

    following = f"/tracks/{track}/video/next"
    assert logged_in_client.post(following, json={"blocked": "pas un identifiant"}).status_code == 422
    blocked = logged_in_client.post(following, json={"blocked": SHINE})
    assert (blocked.status_code, blocked.json()["reason"]) == (404, "blocked")

    unknown = logged_in_client.post(f"/tracks/{uuid.uuid4()}/video/search")
    assert unknown.status_code == 404 and "reason" not in unknown.json()
