"""Démo et vitrine : copie par visiteur, remise à neuf, nettoyage, limite par adresse, routes absentes."""

import uuid
from collections.abc import Iterator

import psycopg
import pytest
import redis
from fastapi.testclient import TestClient

from app.adapters.demo_repository import MODEL_EMAIL
from app.api import demo
from app.config import Settings, get_settings
from app.main import create_app
from tests.conftest import requires_services

pytestmark = requires_services

SET_NAME = "Set de la vitrine"


def _sql(query: str, *params: object) -> list[tuple]:
    """Exécute une requête sur la base de test et renvoie ses lignes."""
    with psycopg.connect(get_settings().database_url, autocommit=True) as conn:
        cur = conn.execute(query, params)
        return cur.fetchall() if cur.description else []


def _clear_limits() -> None:
    """Remet à zéro le compteur de démos du client de test (base Redis des tests)."""
    redis.Redis.from_url(get_settings().redis_url).delete("limit:demo:testclient")


@pytest.fixture
def model(tracks: dict[str, uuid.UUID]) -> Iterator[uuid.UUID]:
    """Compte modèle : un set de deux morceaux, une réserve d'un morceau ; visiteurs effacés après."""
    _clear_limits()
    model_id = uuid.uuid4()
    _sql("INSERT INTO app_user (id, display_name, email) VALUES (%s, 'Démo', %s)", model_id, MODEL_EMAIL)
    for name, titles in ((SET_NAME, ["Where Have You Been", "Don't Wake Me Up"]), ("Réserve", ["Von dutch"])):
        (playlist_id,) = _sql(
            "INSERT INTO playlist (owner_id, name) VALUES (%s, %s) RETURNING id", model_id, name
        )[0]
        for position, title in enumerate(titles):
            _sql(
                "INSERT INTO playlist_item (playlist_id, track_id, position) VALUES (%s, %s, %s)",
                playlist_id,
                tracks[title],
                position,
            )
    yield model_id
    # La base de dev n'a jamais de visiteur : ceux-ci viennent tous des tests.
    _sql("DELETE FROM app_user WHERE id = %s OR email LIKE 'visiteur-%%@vitrine.invalid'", model_id)
    _clear_limits()


def _start(client: TestClient) -> dict:
    """Ouvre une démo et renvoie l'utilisateur ; le client garde la session du nouveau visiteur."""
    client.cookies.clear()
    resp = client.post("/demo")
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_a_visitor_gets_a_copy_with_the_set_first(client: TestClient, model: uuid.UUID) -> None:
    me = _start(client)
    assert me["demo"] is True and client.get("/auth/me").json()["demo"] is True
    playlists = client.get("/playlists").json()
    assert [p["name"] for p in playlists] == [SET_NAME, "Réserve"]
    items = client.get(f"/playlists/{playlists[0]['id']}").json()["items"]
    assert [i["track"]["title"] for i in items] == ["Where Have You Been", "Don't Wake Me Up"]
    assert (
        _sql("SELECT count(*) FROM playlist WHERE owner_id = %s", model)[0][0] == 2
    )  # le modèle n'a pas bougé


def test_two_visitors_do_not_see_each_other(client: TestClient, model: uuid.UUID) -> None:
    _start(client)
    first = client.get("/playlists").json()[0]["id"]
    _start(client)
    assert client.get(f"/playlists/{first}").status_code == 404
    assert client.delete(f"/playlists/{first}").status_code == 404


def test_reset_brings_back_the_original_copy(client: TestClient, model: uuid.UUID, tracks: dict) -> None:
    _start(client)
    set_id = client.get("/playlists").json()[0]["id"]
    item = client.get(f"/playlists/{set_id}").json()["items"][0]["item_id"]
    assert client.delete(f"/playlists/{set_id}/items/{item}").status_code == 204
    assert client.put(f"/tracks/{tracks['Von dutch']}/favorite").status_code == 204
    assert client.post("/playlists", json={"name": "Le mien"}).status_code == 201

    assert client.post("/demo/reset").status_code == 204
    playlists = client.get("/playlists").json()
    assert [(p["name"], p["track_count"]) for p in playlists] == [(SET_NAME, 2), ("Réserve", 1)]
    me = client.get("/auth/me").json()["id"]
    assert _sql("SELECT count(*) FROM favorite WHERE user_id = %s", me)[0][0] == 0


def test_only_a_visitor_can_reset(logged_in_client: TestClient, model: uuid.UUID) -> None:
    assert logged_in_client.post("/demo/reset").status_code == 403
    assert logged_in_client.get("/auth/me").json()["demo"] is False


def test_expired_visitors_are_deleted_at_the_next_start(client: TestClient, model: uuid.UUID) -> None:
    old = _start(client)["id"]
    _sql("UPDATE user_session SET expires_at = now() - interval '1 second' WHERE user_id = %s", old)
    _start(client)
    assert _sql("SELECT count(*) FROM app_user WHERE id = %s", old)[0][0] == 0


def test_too_many_demos_from_one_address(
    client: TestClient, model: uuid.UUID, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(demo, "VISITORS_PER_HOUR", 1)
    _start(client)
    assert client.post("/demo").status_code == 429


def test_no_demo_without_the_showcase_loaded(client: TestClient) -> None:
    _clear_limits()
    assert not _sql("SELECT 1 FROM app_user WHERE email = %s", MODEL_EMAIL)
    resp = client.post("/demo")
    assert resp.status_code == 503 and "cookie" not in resp.headers.get("set-cookie", "")
    _clear_limits()


@pytest.fixture
def showcase_client() -> Iterator[TestClient]:
    """Application démarrée en mode vitrine."""
    with TestClient(create_app(get_settings().model_copy(update={"showcase": True}))) as c:
        yield c


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", "/auth/spotify/login"),
        ("get", "/auth/spotify/callback"),
        ("get", "/spotify/playlists"),
        ("get", "/explore/sources"),
        ("patch", f"/tracks/{uuid.uuid4()}/correction"),
        ("post", f"/tracks/{uuid.uuid4()}/analysis"),
        ("post", f"/tracks/{uuid.uuid4()}/key/flip-mode"),
        ("post", f"/tracks/{uuid.uuid4()}/video/search"),
        ("post", f"/tracks/{uuid.uuid4()}/video/next"),
        ("put", f"/tracks/{uuid.uuid4()}/video"),
        ("delete", f"/tracks/{uuid.uuid4()}/video"),
        ("post", f"/playlists/{uuid.uuid4()}/export/spotify"),
    ],
)
def test_local_routes_do_not_exist_in_the_showcase(
    showcase_client: TestClient, method: str, path: str
) -> None:
    assert getattr(showcase_client, method)(path, follow_redirects=False).status_code in (404, 405)


def test_the_showcase_keeps_the_demo_and_the_sets(showcase_client: TestClient, client: TestClient) -> None:
    assert showcase_client.get("/mode").json() == {"showcase": True}
    assert client.get("/mode").json() == {"showcase": False}
    assert showcase_client.get("/playlists").status_code == 401  # présente, mais réservée aux connectés
    assert showcase_client.get(f"/tracks/{uuid.uuid4()}/video").status_code == 401
    assert client.get("/auth/spotify/login", follow_redirects=False).status_code == 302


def test_the_showcase_starts_in_production_without_spotify() -> None:
    settings = Settings(
        environment="production",
        showcase=True,
        session_cookie_secure=True,
        database_url="postgresql://vitrine:secret@db:5432/vitrine",
        token_encryption_key="",
    )
    assert settings.showcase
    with pytest.raises(ValueError, match="TOKEN_ENCRYPTION_KEY"):
        Settings(
            environment="production",
            session_cookie_secure=True,
            database_url=settings.database_url,
            token_encryption_key="",
        )


def test_settings_never_show_their_secrets() -> None:
    shown = repr(Settings(token_encryption_key="cle-secrete", youtube_api_key="cle-youtube"))
    assert "cle-secrete" not in shown and "cle-youtube" not in shown and "dj:dj" not in shown
