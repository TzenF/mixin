"""Compte d'essai local : son chargement, et les deux verrous de sa connexion sans mot de passe."""

import uuid
from collections.abc import AsyncIterator

import pytest
from fastapi.testclient import TestClient

from app.adapters.db import Database
from app.adapters.transition_table import TransitionTable
from app.config import Settings, get_settings
from app.domain.showcase import ShowcaseContent, ShowcaseTrack
from app.services.dev_seed import SEED_EMAIL, DatabaseInUseError, seed
from app.services.showcase_static import BPM_TOLERANCE, build_static_demo
from tests.conftest import requires_services

pytestmark = [requires_services, pytest.mark.anyio]


def _track(title: str, bpm: int, key: str) -> ShowcaseTrack:
    """Morceau d'essai minimal."""
    return ShowcaseTrack(title, ("Artiste d'essai",), bpm, key, 200_000, "n4tK7LYFxI0")


CONTENT = ShowcaseContent(
    "Mon set",
    (_track("Un", 120, "8A"), _track("Deux", 122, "9A")),
    (_track("Trois", 121, "8B"), _track("Quatre", 140, "3B")),
)


@pytest.fixture
async def seeded(db: Database) -> AsyncIterator[Database]:
    """Base de test avec le compte d'essai chargé, puis retiré avec ses morceaux."""
    assert await seed(db, CONTENT)
    try:
        yield db
    finally:
        await db.fetch_one("DELETE FROM app_user WHERE email = %(email)s", {"email": SEED_EMAIL})
        await db.fetch_one(
            """DELETE FROM track WHERE id IN (
                   SELECT ta.track_id FROM track_artist ta JOIN artist a ON a.id = ta.artist_id
                   WHERE a.name = %(name)s)""",
            {"name": "Artiste d'essai"},
        )


def _client(**changes: object) -> TestClient:
    """Client HTTP d'une application lancée avec ces réglages."""
    from app.main import create_app

    return TestClient(create_app(Settings(**{**get_settings().model_dump(), **changes})))  # type: ignore[arg-type]


async def test_loading_twice_changes_nothing(seeded: Database) -> None:
    count = "SELECT (SELECT count(*) FROM track) AS tracks, (SELECT count(*) FROM playlist) AS sets"
    before = await seeded.fetch_one(count)

    assert not await seed(seeded, CONTENT)

    assert await seeded.fetch_one(count) == before


async def test_a_database_in_use_is_left_alone(db: Database, user_id: uuid.UUID) -> None:
    with pytest.raises(DatabaseInUseError):
        await seed(db, CONTENT)

    row = await db.fetch_one("SELECT 1 FROM app_user WHERE email = %(email)s", {"email": SEED_EMAIL})
    assert row is None


async def test_the_account_opens_and_suggests_what_the_demo_suggests(seeded: Database) -> None:
    demo = await build_static_demo(CONTENT, TransitionTable(seeded), BPM_TOLERANCE)
    titles = {t["id"]: t["title"] for t in demo["tracks"]}
    expected = {titles[s[1]]: s[5] for s in demo["suggestions"][str(BPM_TOLERANCE)] if s[0] == "demo-01"}

    with _client(dev_login=True) as client:
        assert client.get("/auth/options").json() == {"dev_login": True}
        assert client.post("/auth/dev-login").status_code == 204
        assert client.get("/auth/me").json()["display_name"] == "Essai local"
        sets = {s["name"]: s["id"] for s in client.get("/playlists").json()}
        assert set(sets) == {"Mon set", "Réserve"}
        items = client.get(f"/playlists/{sets['Mon set']}").json()["items"]
        assert [i["track"]["title"] for i in items] == ["Un", "Deux"]
        found = client.get(f"/tracks/{items[0]['track']['id']}/suggestions").json()

    assert expected
    assert {s["title"]: s["score"] for s in found} == pytest.approx(expected)


async def test_the_login_says_when_the_account_is_not_loaded(db: Database) -> None:
    with _client(dev_login=True) as client:
        assert client.post("/auth/dev-login").status_code == 409


# Verrou 1 : le réglage, éteint par défaut.
async def test_the_login_does_not_exist_by_default() -> None:
    assert Settings.model_fields["dev_login"].default is False
    with _client(dev_login=False) as client:
        assert client.get("/auth/options").json() == {"dev_login": False}
        assert client.post("/auth/dev-login").status_code == 404


# Verrou 2 : l'environnement, même si la vérification au démarrage était contournée.
async def test_the_login_does_not_exist_in_production() -> None:
    from app.main import create_app

    settings = get_settings().model_copy(update={"environment": "production", "dev_login": True})
    client = TestClient(create_app(settings))  # sans `with` : seules les routes comptent
    assert client.post("/auth/dev-login").status_code == 404
