"""Vidéo YouTube d'un morceau : coller un lien, le remplacer, l'effacer ; recherche trop ancienne ignorée."""

import uuid

import psycopg
import pytest
from fastapi.testclient import TestClient

from app.adapters.db import Database
from app.adapters.video_repository import TrackVideo, VideoRepository
from app.config import get_settings
from tests.conftest import requires_services

pytestmark = requires_services

SHINE = "n4tK7LYFxI0"
SKY_HIGH = "TW9d8vYrVFQ"


@pytest.fixture
def track(tracks: dict[str, uuid.UUID]) -> uuid.UUID:
    """Un morceau de test sans vidéo."""
    return tracks["Von dutch"]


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
