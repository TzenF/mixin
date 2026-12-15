"""Cas d'usage de la vitrine : l'écrire depuis la liste de l'auteur, le charger dans une base vide."""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from uuid import UUID

from app.adapters.analysis_repository import AnalysisRepository
from app.adapters.db import Database, Queryable
from app.adapters.demo_repository import MODEL_EMAIL
from app.adapters.playlist_repository import PlaylistRepository
from app.adapters.track_repository import TrackRepository
from app.adapters.user_repository import UserRepository
from app.adapters.video_repository import TrackVideo, VideoRepository
from app.domain.camelot import CamelotKey
from app.domain.showcase import ShowcaseContent, ShowcaseError, ShowcaseTrack, read_list
from app.services.video_check import VideoStatusSource

# Compte modèle (adresse MODEL_EMAIL) que la démo copie pour chaque visiteur.
MODEL_NAME = "Démo"
RESERVE_NAME = "Réserve"


@dataclass(frozen=True, slots=True)
class LoadedShowcase:
    """Ce que le chargement a créé : le compte modèle et le nombre de morceaux."""

    model_id: UUID
    tracks: int


async def build_showcase(
    rows: Iterable[Mapping[str, str]], set_name: str, tracks: TrackRepository, youtube: VideoStatusSource
) -> ShowcaseContent:
    """Contenu de la vitrine tiré de la liste ; ShowcaseError si un morceau ou sa vidéo manque."""
    listed = read_list(rows)
    durations = await tracks.durations([t.track_id for t in listed])
    problems = [
        f"{t.title} : morceau introuvable dans la base" for t in listed if t.track_id not in durations
    ]
    playable = await youtube.playable([t.video_id for t in listed])
    problems += [
        f"{t.title} : la vidéo {t.video_id} ne se lit plus hors de YouTube"
        for t in listed
        if t.video_id not in playable
    ]
    if problems:
        raise ShowcaseError(problems)
    built = [
        (t.place, ShowcaseTrack(t.title, t.artists, t.bpm, t.key, durations[t.track_id], t.video_id))
        for t in listed
    ]
    return ShowcaseContent(
        set_name=set_name,
        tracks=tuple(track for place, track in built if place is not None),
        reserve=tuple(track for place, track in built if place is None),
    )


async def load_showcase(db: Database, content: ShowcaseContent) -> LoadedShowcase:
    """Charge le contenu dans une base sans morceau, en une transaction ; ShowcaseError sinon."""
    async with db.transaction() as tx:
        if await TrackRepository(tx).count() > 0:
            raise ShowcaseError(
                ["la base contient déjà des morceaux : la vitrine se charge dans une base vide"]
            )
        return await write_showcase(tx, content)


async def write_showcase(tx: Queryable, content: ShowcaseContent) -> LoadedShowcase:
    """Écrit les morceaux, leurs valeurs, leurs vidéos et le compte modèle avec ses deux playlists."""
    tracks, analyses, videos = TrackRepository(tx), AnalysisRepository(tx), VideoRepository(tx)
    playlists, users = PlaylistRepository(tx), UserRepository(tx)
    ids: list[UUID] = []
    for track in content.all_tracks():
        track_id = await tracks.create(track.title, track.duration_ms, None, status="done")
        await tracks.set_artists(track_id, list(track.artists))
        await analyses.save_global_values(track_id, track.bpm, CamelotKey.parse(track.key))
        await videos.save(track_id, TrackVideo(video_id=track.video_id, origin="manual"))
        ids.append(track_id)
    model_id = await users.create(MODEL_NAME, MODEL_EMAIL)
    count = len(content.tracks)
    for name, part in ((content.set_name, ids[:count]), (RESERVE_NAME, ids[count:])):
        playlist_id = await playlists.create(model_id, name)
        if part:
            await playlists.insert_items(playlist_id, part, 0)
    return LoadedShowcase(model_id=model_id, tracks=len(ids))
