"""Cas d'usage « importer une playlist » : copie une playlist d'un service musical dans notre base.

Les morceaux sont dédoublonnés par ISRC puis par identifiant externe ; ceux qui n'étaient pas encore analysés
(nouveaux, ou venus d'un top de l'Explorer) sont mis en file d'analyse. Réimporter la même playlist met à
jour la playlist déjà importée, sans dupliquer de morceau ; si je l'ai modifiée ici depuis, il faut le
confirmer (`replace`), et l'import s'annule comme une autre modification.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from uuid import UUID

from app.adapters.db import Database, Queryable
from app.adapters.import_job_repository import ImportJobRepository
from app.adapters.playlist_repository import PlaylistRepository
from app.adapters.track_repository import TrackRepository
from app.domain.music_provider import MusicProvider, ProviderTrack
from app.services.analysis_request import AnalysisQueue, AnalysisRequester
from app.services.track_import import save_provider_tracks


class PlaylistEditedError(Exception):
    """La playlist a été modifiée ici depuis son import : la réimporter effacerait ces modifications."""


@dataclass(frozen=True, slots=True)
class ImportStats:
    """Bilan d'un import : total = nouveaux + déjà connus + ignorés."""

    total: int
    new: int
    known: int
    skipped: int
    queued: int


@dataclass(frozen=True, slots=True)
class ImportResult:
    """Résultat d'un import : la playlist de notre base et le bilan."""

    import_job_id: UUID
    playlist_id: UUID
    name: str
    created: bool  # False : la playlist existait déjà et a été mise à jour
    stats: ImportStats


class PlaylistImporter:
    """Importe une playlist d'un service musical dans notre base."""

    def __init__(self, db: Database, provider: MusicProvider, queue: AnalysisQueue) -> None:
        self._db = db
        self._provider = provider
        self._requester = AnalysisRequester(db, queue)

    async def import_playlist(
        self, user_id: UUID, access_token: str, playlist_id: str, replace: bool = False
    ) -> ImportResult:
        """Importe la playlist, noté dans import_job ; `replace` accepte de perdre mes modifications."""
        if not replace:
            await self._refuse_if_edited(user_id, playlist_id)
        jobs = ImportJobRepository(self._db)
        job_id = await jobs.start(user_id, f"{self._provider.name}_playlist")
        try:
            source = await self._provider.get_playlist(access_token, playlist_id)
            async with self._db.transaction() as tx:
                playlist_id_db, created = await self._save_playlist(
                    tx, user_id, source.external_id, source.name
                )
                track_ids, new_ids = await self._save_tracks(tx, source.tracks)
                playlists = PlaylistRepository(tx)
                await playlists.replace_items(playlist_id_db, track_ids)
                await playlists.mark_imported(playlist_id_db)
        except Exception as e:
            await jobs.finish(job_id, "failed", {"playlist": playlist_id, "error": str(e)[:500]})
            raise

        # Après la validation (commit) : sinon le worker pourrait chercher un morceau pas encore visible.
        stats = ImportStats(
            total=len(source.tracks),
            new=len(new_ids),
            known=len(track_ids) - len(new_ids),
            skipped=len(source.tracks) - len(track_ids),
            queued=await self._requester.request(track_ids),
        )
        await jobs.finish(
            job_id,
            "done",
            {"playlist": source.external_id, "playlist_id": str(playlist_id_db), **asdict(stats)},
        )
        return ImportResult(job_id, playlist_id_db, source.name, created, stats)

    async def _refuse_if_edited(self, user_id: UUID, external_id: str) -> None:
        """Lève PlaylistEditedError si cette playlist, déjà importée, a été modifiée ici depuis."""
        playlists = PlaylistRepository(self._db)
        existing = await playlists.find_by_source(user_id, self._provider.name, external_id)
        if existing is not None and await playlists.edited_since_import(existing):
            raise PlaylistEditedError("Tu as modifié ce set depuis son import")

    async def _save_playlist(
        self, tx: Queryable, user_id: UUID, external_id: str, name: str
    ) -> tuple[UUID, bool]:
        """Retrouve la playlist déjà importée (et la renomme) ou la crée ; indique si elle est nouvelle."""
        playlists = PlaylistRepository(tx)
        existing = await playlists.find_by_source(user_id, self._provider.name, external_id)
        if existing is not None:
            await playlists.lock(existing)
            await playlists.save_undo(existing, "import")
            await playlists.update(existing, {"name": name})
            return existing, False
        return await playlists.create_imported(user_id, name, self._provider.name, external_id), True

    async def _save_tracks(self, tx: Queryable, tracks: list[ProviderTrack]) -> tuple[list[UUID], list[UUID]]:
        """Enregistre les morceaux lisibles ; renvoie leurs identifiants (en ordre), puis les nouveaux."""
        return await save_provider_tracks(TrackRepository(tx), self._provider.name, tracks)
