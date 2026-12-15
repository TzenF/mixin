"""Cas d'usage de la vitrine : écrire son contenu depuis la liste de l'auteur."""

from __future__ import annotations

from collections.abc import Iterable, Mapping

from app.adapters.track_repository import TrackRepository
from app.domain.showcase import ShowcaseContent, ShowcaseError, ShowcaseTrack, read_list
from app.services.video_check import VideoStatusSource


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
