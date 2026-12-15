"""Comptes de la démo : le compte modèle chargé avec la vitrine, et les copies jetables des visiteurs."""

from __future__ import annotations

from uuid import UUID, uuid4

from app.adapters.db import Queryable

MODEL_EMAIL = "modele@vitrine.invalid"
_VISITOR_PATTERN = "visiteur-%@vitrine.invalid"


class DemoRepository:
    """Lecture et écriture des comptes de démo."""

    def __init__(self, db: Queryable) -> None:
        self._db = db

    async def model_id(self) -> UUID | None:
        """Compte modèle de la vitrine, ou None s'il n'a pas été chargé."""
        row = await self._db.fetch_one(
            "SELECT id FROM app_user WHERE email = %(email)s", {"email": MODEL_EMAIL}
        )
        return row["id"] if row else None

    async def create_visitor(self) -> UUID:
        """Crée un visiteur jetable (adresse en .invalid, que personne ne peut recevoir)."""
        row = await self._db.fetch_one(
            "INSERT INTO app_user (display_name, email) VALUES ('Visiteur', %(email)s) RETURNING id",
            {"email": f"visiteur-{uuid4().hex}@vitrine.invalid"},
        )
        assert row is not None
        return row["id"]

    async def is_visitor(self, user_id: UUID) -> bool:
        """Vrai si cet utilisateur est un visiteur de la démo."""
        row = await self._db.fetch_one(
            "SELECT 1 FROM app_user WHERE id = %(id)s AND email LIKE %(pattern)s",
            {"id": user_id, "pattern": _VISITOR_PATTERN},
        )
        return row is not None

    async def delete_expired_visitors(self) -> int:
        """Efface les visiteurs qui n'ont plus de session valide (et, en cascade, leurs copies)."""
        rows = await self._db.fetch_all(
            """DELETE FROM app_user u
               WHERE u.email LIKE %(pattern)s
                 AND NOT EXISTS (SELECT 1 FROM user_session s WHERE s.user_id = u.id AND s.expires_at > now())
               RETURNING u.id""",
            {"pattern": _VISITOR_PATTERN},
        )
        return len(rows)

    async def push_back(self, playlist_id: UUID) -> None:
        """Fait passer cette playlist après les autres dans « les plus récentes » (le set reste en cours)."""
        await self._db.fetch_one(
            "UPDATE playlist SET updated_at = updated_at - interval '1 minute' WHERE id = %(id)s",
            {"id": playlist_id},
        )

    async def clear_visitor(self, user_id: UUID) -> None:
        """Efface les playlists, favoris et notes d'un visiteur, pour repartir de la copie d'origine."""
        params = {"id": user_id, "pattern": _VISITOR_PATTERN}
        guard = "AND %(id)s IN (SELECT id FROM app_user WHERE email LIKE %(pattern)s)"
        await self._db.fetch_one(f"DELETE FROM playlist WHERE owner_id = %(id)s {guard}", params)
        await self._db.fetch_one(f"DELETE FROM favorite WHERE user_id = %(id)s {guard}", params)
        await self._db.fetch_one(f"DELETE FROM transition_rating WHERE user_id = %(id)s {guard}", params)
