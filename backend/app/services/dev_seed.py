"""Compte d'essai local : le set de la démo dans une vraie base, pour voir l'API et le SQL sans Spotify."""

from __future__ import annotations

from collections.abc import Sequence
from uuid import UUID

from app.adapters.analysis_repository import AnalysisRepository, PersonalCorrection
from app.adapters.db import Database, Queryable
from app.adapters.playlist_repository import PlaylistRepository
from app.adapters.track_repository import TrackRepository
from app.adapters.user_repository import UserRepository
from app.adapters.video_repository import TrackVideo, VideoRepository
from app.domain.camelot import CamelotKey
from app.domain.showcase import ShowcaseContent, ShowcaseTrack

# Le compte est retrouvé par cette adresse (« .test » : jamais une vraie).
SEED_EMAIL = "essai@mixin.test"
SEED_NAME = "Essai local"
# La réserve est un second set : suggestions et ponts ne cherchent d'abord que dans mes sets et mes favoris.
RESERVE_NAME = "Réserve"


class DatabaseInUseError(Exception):
    """La base contient déjà le compte de quelqu'un : on n'y ajoute pas de morceaux d'essai."""


async def seed(db: Database, content: ShowcaseContent) -> bool:
    """Charge le compte d'essai, ses morceaux et ses sets ; False s'il était déjà là (rien ne change)."""
    async with db.transaction() as tx:
        users = UserRepository(tx)
        if await users.find_by_email(SEED_EMAIL) is not None:
            return False
        if await users.count() > 0:
            raise DatabaseInUseError("Cette base contient déjà un compte : l'essai demande une base neuve.")
        user_id = await users.create(SEED_NAME, SEED_EMAIL)
        await _save_set(tx, user_id, content.set_name, content.tracks)
        await _save_set(tx, user_id, RESERVE_NAME, content.reserve)
    return True


async def _save_set(tx: Queryable, user_id: UUID, name: str, tracks: Sequence[ShowcaseTrack]) -> None:
    """Crée un set avec ces morceaux, dans l'ordre."""
    playlists = PlaylistRepository(tx)
    playlist_id = await playlists.create(user_id, name)
    track_ids = [await _save_track(tx, user_id, track) for track in tracks]
    await playlists.insert_items(playlist_id, track_ids, 0)


async def _save_track(tx: Queryable, user_id: UUID, track: ShowcaseTrack) -> UUID:
    """Crée le morceau et sa vidéo ; BPM et tonalité, relevés à la main, sont des corrections du compte."""
    tracks = TrackRepository(tx)
    # « done » : ses valeurs sont là, il n'y a rien à analyser.
    track_id = await tracks.create(track.title, track.duration_ms, None, "done")
    await tracks.set_artists(track_id, list(track.artists))
    values = PersonalCorrection(bpm=track.bpm, key=CamelotKey.parse(track.key))
    await AnalysisRepository(tx).save_personal_correction(track_id, user_id, values)
    await VideoRepository(tx).save(track_id, TrackVideo(track.video_id, "manual"))
    return track_id
