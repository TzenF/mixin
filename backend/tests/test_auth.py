"""Connexion : sessions, chiffrement des jetons, routes /auth (sans appeler Spotify)."""

import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from urllib.parse import parse_qs, urlparse

import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient

from app.adapters.db import Database
from app.adapters.spotify_auth import SpotifyTokens
from app.adapters.token_cipher import TokenCipher, TokenCipherError
from app.adapters.user_repository import UserRepository
from app.config import Settings, get_settings
from app.services.sessions import SessionService
from app.services.spotify_connection import SpotifyConnection
from tests.conftest import requires_services


def test_token_cipher_roundtrip() -> None:
    cipher = TokenCipher(Fernet.generate_key().decode())
    encrypted = cipher.encrypt("jeton-secret")
    assert b"jeton-secret" not in encrypted
    assert cipher.decrypt(encrypted) == "jeton-secret"


def test_token_cipher_rejects_missing_or_foreign_key() -> None:
    with pytest.raises(TokenCipherError):
        TokenCipher("")
    encrypted = TokenCipher(Fernet.generate_key().decode()).encrypt("x")
    with pytest.raises(TokenCipherError):
        TokenCipher(Fernet.generate_key().decode()).decrypt(encrypted)


@requires_services
@pytest.mark.anyio
async def test_session_lifecycle(db: Database, user_id: uuid.UUID) -> None:
    sessions = SessionService(db, days=1)
    token = await sessions.open(user_id)

    assert await sessions.user_id(token) == user_id
    assert await sessions.user_id("jeton-inconnu") is None
    await sessions.close(token)
    assert await sessions.user_id(token) is None


@requires_services
@pytest.mark.anyio
async def test_expired_session_is_rejected(db: Database, user_id: uuid.UUID) -> None:
    token = await SessionService(db, days=-1).open(user_id)

    assert await SessionService(db, days=1).user_id(token) is None


@requires_services
@pytest.mark.anyio
async def test_music_account_upsert_keeps_refresh_token(db: Database, user_id: uuid.UUID) -> None:
    users = UserRepository(db)
    expires = datetime.now(UTC) + timedelta(hours=1)
    puid = f"test-{uuid.uuid4()}"
    await users.save_music_account(user_id, "spotify", puid, b"a1", b"r1", ["s"], expires)
    # Spotify ne renvoie pas toujours de refresh_token : l'ancien doit être conservé
    await users.save_music_account(user_id, "spotify", puid, b"a2", None, ["s"], expires)

    account = await users.get_music_account(user_id, "spotify")
    assert account is not None
    assert (bytes(account.access_token_enc), bytes(account.refresh_token_enc or b"")) == (b"a2", b"r1")
    assert await users.find_by_provider_account("spotify", puid) == user_id


class _FakeSpotify:
    """Faux Spotify : accepte n'importe quel code et renvoie toujours le même profil."""

    def __init__(self, account: str) -> None:
        self._account = account

    async def exchange_code(self, code: str, verifier: str) -> SpotifyTokens:
        """Jetons factices, valables une heure."""
        return SpotifyTokens("acces", "rafraichissement", datetime.now(UTC) + timedelta(hours=1), ["s"])

    async def get_current_user(self, access_token: str) -> SimpleNamespace:
        """Profil du compte de test."""
        return SimpleNamespace(id=self._account, display_name="Nouvelle")


class _FakeStates:
    """Fausse mémoire des connexions en cours : tout `state` est connu."""

    async def pop(self, state: str) -> str:
        """Code PKCE factice."""
        return "verifier"


@requires_services
@pytest.mark.anyio
async def test_first_login_creates_the_user_then_finds_it_again(db: Database) -> None:
    spotify = _FakeSpotify(f"test-{uuid.uuid4()}")
    cipher = TokenCipher(Fernet.generate_key().decode())
    connection = SpotifyConnection(db, spotify, spotify, _FakeStates(), cipher)  # type: ignore[arg-type]

    first = await connection.complete_login("code", "state")
    try:
        user = await UserRepository(db).get(first)
        assert user is not None and user.display_name == "Nouvelle"
        assert await connection.complete_login("code", "state") == first
    finally:
        await db.fetch_one("DELETE FROM app_user WHERE id = %(id)s", {"id": first})


@pytest.fixture
def spotify_client() -> Iterator[TestClient]:
    """Client HTTP de test avec une configuration Spotify factice (aucun appel réel à Spotify)."""
    from app.main import create_app

    settings = Settings(
        **{
            **get_settings().model_dump(),
            "spotify_client_id": "client-de-test",
            "token_encryption_key": Fernet.generate_key().decode(),
            "app_url": "http://appli.test",
        }
    )
    with TestClient(create_app(settings)) as c:
        yield c


@requires_services
def test_me_requires_a_session(spotify_client: TestClient) -> None:
    assert spotify_client.get("/auth/me").status_code == 401
    assert spotify_client.get("/spotify/playlists").status_code == 401


@requires_services
@pytest.mark.anyio
async def test_me_with_a_session(spotify_client: TestClient, db: Database, user_id: uuid.UUID) -> None:
    token = await SessionService(db, days=1).open(user_id)
    spotify_client.cookies.set("session", token)

    resp = spotify_client.get("/auth/me")

    assert resp.status_code == 200
    assert resp.json() == {"id": str(user_id), "display_name": "Test", "spotify_connected": False}


@requires_services
def test_login_redirects_to_spotify_with_pkce(spotify_client: TestClient) -> None:
    resp = spotify_client.get("/auth/spotify/login", follow_redirects=False)

    assert resp.status_code == 302
    url = urlparse(resp.headers["location"])
    query = parse_qs(url.query)
    assert url.netloc == "accounts.spotify.com"
    assert query["code_challenge_method"] == ["S256"]
    assert query["state"] == [resp.cookies["oauth_state"]]


@requires_services
def test_callback_continues_on_the_app_address(spotify_client: TestClient) -> None:
    resp = spotify_client.get("/auth/spotify/callback?code=a%26b&state=s", follow_redirects=False)

    url = urlparse(resp.headers["location"])
    assert (resp.status_code, url.netloc, url.path) == (302, "appli.test", "/api/auth/spotify/callback")
    assert parse_qs(url.query) == {"code": ["a&b"], "state": ["s"], "forwarded": ["true"]}


@requires_services
def test_callback_rejects_a_state_from_another_browser(spotify_client: TestClient) -> None:
    spotify_client.get("/auth/spotify/login", follow_redirects=False)

    resp = spotify_client.get(
        "/auth/spotify/callback?code=x&state=pas-le-bon&forwarded=true", follow_redirects=False
    )

    assert resp.status_code == 302
    assert resp.headers["location"] == "/spotify?spotify_error=invalid_state"


@requires_services
def test_callback_when_user_refuses(spotify_client: TestClient) -> None:
    resp = spotify_client.get(
        "/auth/spotify/callback?error=access_denied&state=s&forwarded=true", follow_redirects=False
    )

    assert resp.headers["location"] == "/spotify?spotify_error=access_denied"
