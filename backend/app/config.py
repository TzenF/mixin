"""Configuration lue depuis les variables d'environnement (voir .env.example)."""

from functools import lru_cache
from typing import Literal, Self

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# Mot de passe de la base de dev (docker-compose.yml) : interdit en production.
DEV_DATABASE_CREDENTIALS = "dj:dj@"


class Settings(BaseSettings):
    """Réglages de l'application ; chaque champ peut être surchargé par une variable d'environnement."""

    # hide_input_in_errors : une erreur de configuration ne recopie pas les valeurs (secrets) dans les logs.
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", hide_input_in_errors=True)

    # « production » refuse de démarrer avec des réglages de dev (voir _check_production).
    environment: Literal["development", "production"] = "development"

    # repr=False : un secret ne s'affiche jamais, même dans une erreur de test qui montre les réglages.
    database_url: str = Field("postgresql://dj:dj@localhost:5432/dj", repr=False)
    redis_url: str = "redis://localhost:6379/0"
    cors_origins: list[str] = ["http://localhost:4200"]

    spotify_client_id: str = ""
    # Passe par le proxy Angular : front et API partagent la même origine, donc le cookie de session.
    spotify_redirect_uri: str = "http://127.0.0.1:4200/api/auth/spotify/callback"

    # Adresse où s'ouvre l'appli, si ce n'est pas celle du retour de Spotify. En dev : http://localhost:4200,
    # car YouTube bloque la musique sur 127.0.0.1 et Spotify refuse localhost. Vide : la même adresse.
    app_url: str = ""

    # Clé Fernet qui chiffre les jetons des services musicaux en base (voir .env.example).
    token_encryption_key: str = Field("", repr=False)
    # Clé de l'API YouTube Data v3 ; vide : pas de recherche, les liens se collent à la main.
    youtube_api_key: str = Field("", repr=False)
    session_days: int = 30
    # True dès que l'application est servie en HTTPS ; False en dev (http://localhost).
    session_cookie_secure: bool = False

    # Ouvre la connexion sans mot de passe au compte d'essai local ; refusé en production.
    dev_login: bool = False

    @property
    def dev_login_enabled(self) -> bool:
        """Vrai si le compte d'essai s'ouvre sans mot de passe : en développement, et demandé."""
        return self.environment == "development" and self.dev_login

    @property
    def is_production(self) -> bool:
        """Indique si l'application tourne en production."""
        return self.environment == "production"

    @model_validator(mode="after")
    def _check_production(self) -> Self:
        """En production, refuse de démarrer avec un réglage de dev (et liste tout ce qui manque)."""
        if not self.is_production:
            return self
        problems = []
        if not self.session_cookie_secure:
            problems.append("SESSION_COOKIE_SECURE doit valoir true (cookie envoyé en HTTPS seulement)")
        if not self.token_encryption_key:
            problems.append("TOKEN_ENCRYPTION_KEY est vide")
        if not self.spotify_redirect_uri.startswith("https://"):
            problems.append("SPOTIFY_REDIRECT_URI doit être en https://")
        if DEV_DATABASE_CREDENTIALS in self.database_url:
            problems.append("DATABASE_URL utilise le mot de passe de dev")
        if self.dev_login:
            problems.append("DEV_LOGIN doit valoir false (connexion sans mot de passe)")
        if problems:
            raise ValueError("Réglages de dev en production :\n- " + "\n- ".join(problems))
        return self


@lru_cache
def get_settings() -> Settings:
    """Renvoie la configuration, lue une seule fois."""
    return Settings()
