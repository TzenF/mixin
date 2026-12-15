"""Limite d'appels par clé (une adresse IP, par exemple), comptés dans Redis sur une fenêtre fixe."""

from __future__ import annotations

from redis.asyncio import Redis


class RateLimiter:
    """Compte les appels d'une clé et dit si la limite est dépassée."""

    def __init__(self, redis: Redis) -> None:
        self._redis = redis

    @classmethod
    def connect(cls, url: str) -> RateLimiter:
        """Prépare la connexion à Redis à partir d'une URL redis:// (ouverte au premier appel)."""
        return cls(Redis.from_url(url))

    async def close(self) -> None:
        """Ferme la connexion à Redis."""
        await self._redis.aclose()

    async def allow(self, key: str, limit: int, window_seconds: int) -> bool:
        """Compte un appel ; vrai s'il reste sous la limite pendant cette fenêtre."""
        name = f"limit:{key}"
        count = await self._redis.incr(name)
        if count == 1:
            await self._redis.expire(name, window_seconds)
        return count <= limit
