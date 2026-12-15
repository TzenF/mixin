"""Cas d'usage de la démo : chaque visiteur reçoit sa copie des playlists du compte modèle de la vitrine."""

from __future__ import annotations

from uuid import UUID

from app.adapters.db import Database, Queryable
from app.adapters.demo_repository import DemoRepository
from app.adapters.playlist_repository import PlaylistRepository
from app.services.showcase import RESERVE_NAME

# Une copie vit autant que sa session : effacée 7 jours après sa création.
VISITOR_DAYS = 7


class DemoUnavailableError(Exception):
    """La vitrine n'a pas été chargée : il n'y a pas de compte modèle à copier."""


class NotAVisitorError(Exception):
    """Seul un visiteur de la démo peut réinitialiser sa copie."""


class DemoService:
    """Crée les visiteurs de la démo et remet leur copie à neuf."""

    def __init__(self, db: Database) -> None:
        self._db = db

    async def start(self) -> UUID:
        """Crée un visiteur et sa copie, après avoir effacé les expirés ; renvoie son identifiant."""
        async with self._db.transaction() as tx:
            demo = DemoRepository(tx)
            await demo.delete_expired_visitors()
            model_id = await demo.model_id()
            if model_id is None:
                raise DemoUnavailableError
            visitor_id = await demo.create_visitor()
            await _copy_playlists(tx, model_id, visitor_id)
            return visitor_id

    async def reset(self, user_id: UUID) -> None:
        """Remet la copie du visiteur dans son état d'origine (playlists, favoris et notes)."""
        async with self._db.transaction() as tx:
            demo = DemoRepository(tx)
            if not await demo.is_visitor(user_id):
                raise NotAVisitorError
            model_id = await demo.model_id()
            if model_id is None:
                raise DemoUnavailableError
            await demo.clear_visitor(user_id)
            await _copy_playlists(tx, model_id, user_id)


async def _copy_playlists(tx: Queryable, model_id: UUID, visitor_id: UUID) -> None:
    """Recopie chaque playlist du modèle chez le visiteur ; la réserve passe après le set."""
    playlists, demo = PlaylistRepository(tx), DemoRepository(tx)
    for source in await playlists.list_for_owner(model_id):
        copy_id = await playlists.create(visitor_id, source.name, forked_from=source.id)
        await playlists.copy_items(source.id, copy_id)
        if source.name == RESERVE_NAME:
            await demo.push_back(copy_id)
