"""Contenu de la vitrine en ligne : un set et sa réserve, avec les valeurs relues dans Rekordbox.

Logique pure : lire les lignes de la liste remplie par l'auteur, contrôler chaque morceau, passer en JSON et
revenir. Un morceau sans vidéo, sans BPM ou sans tonalité est refusé : la vitrine n'a ni Deezer ni analyse.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from app.domain.camelot import CamelotKey
from app.domain.youtube_link import video_id_from_link

FORMAT_VERSION = 1
BPM_MIN, BPM_MAX = 40, 250
_VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")

# Colonnes de la liste (spikes/vitrine/data/reserve.csv).
ROLE, PLACE, KEEP = "Rôle", "N° dans le set", "À garder (oui/non)"
TITLE, ARTISTS, BPM, KEY, LINK, TRACK_ID = (
    "Titre",
    "Artistes",
    "BPM Rekordbox",
    "Tonalité Rekordbox",
    "Lien YouTube",
    "Identifiant (ne pas toucher)",
)


class ShowcaseError(ValueError):
    """Le contenu de la vitrine est refusé ; `problems` dit pourquoi, ligne par ligne."""

    def __init__(self, problems: list[str]) -> None:
        super().__init__("\n".join(problems))
        self.problems = problems


@dataclass(frozen=True, slots=True)
class ShowcaseTrack:
    """Un morceau de la vitrine : titre, artistes, BPM entier, tonalité Camelot, durée et vidéo."""

    title: str
    artists: tuple[str, ...]
    bpm: int
    key: str
    duration_ms: int | None
    video_id: str


@dataclass(frozen=True, slots=True)
class ShowcaseContent:
    """Le set de la vitrine (dans l'ordre) et sa réserve."""

    set_name: str
    tracks: tuple[ShowcaseTrack, ...]
    reserve: tuple[ShowcaseTrack, ...]

    def all_tracks(self) -> tuple[ShowcaseTrack, ...]:
        """Tous les morceaux : le set, puis la réserve."""
        return self.tracks + self.reserve


@dataclass(frozen=True, slots=True)
class ListedTrack:
    """Morceau retenu dans la liste, sans durée : sa place (None = réserve) et son identifiant local."""

    place: int | None
    track_id: UUID
    title: str
    artists: tuple[str, ...]
    bpm: int
    key: str
    video_id: str


def read_list(rows: Iterable[Mapping[str, str]]) -> list[ListedTrack]:
    """Morceaux retenus (le set dans l'ordre, puis la réserve gardée) ; ShowcaseError au moindre problème."""
    listed: list[ListedTrack] = []
    problems: list[str] = []
    for line, row in enumerate(rows, start=2):  # ligne 1 : les noms des colonnes
        role = row.get(ROLE, "").strip().lower()
        if role == "réserve" and row.get(KEEP, "").strip().lower() != "oui":
            continue
        if role not in ("set", "réserve"):
            problems.append(f"ligne {line} : rôle inconnu {row.get(ROLE)!r}")
            continue
        errors: list[str] = []
        track = _listed(row, role == "set", errors)
        if errors or track is None:
            problems.append(
                f"ligne {line} ({row.get(TITLE, '').strip() or 'sans titre'}) : {', '.join(errors)}"
            )
        else:
            listed.append(track)
    places = [t.place for t in listed if t.place is not None]
    if not places:
        problems.append("aucun morceau dans le set")
    elif sorted(places) != list(range(1, len(places) + 1)):
        problems.append(f"places du set incomplètes ou en double : {sorted(places)}")
    ids = [t.track_id for t in listed]
    if len(set(ids)) != len(ids):
        problems.append("un même morceau apparaît deux fois")
    if problems:
        raise ShowcaseError(problems)
    return sorted(listed, key=lambda t: (t.place is None, t.place or 0))


def _listed(row: Mapping[str, str], in_set: bool, errors: list[str]) -> ListedTrack | None:
    """Une ligne contrôlée ; chaque problème trouvé est ajouté à `errors`."""
    title = row.get(TITLE, "").strip()
    artists = tuple(a.strip() for a in row.get(ARTISTS, "").split(",") if a.strip())
    if not title:
        errors.append("titre vide")
    if not artists:
        errors.append("aucun artiste")
    bpm = _bpm(row.get(BPM, ""), errors)
    key = _key(row.get(KEY, ""), errors)
    video_id = video_id_from_link(row.get(LINK, "").strip())
    if video_id is None:
        errors.append("lien YouTube absent ou invalide")
    place: int | None = None
    if in_set:
        try:
            place = int(row.get(PLACE, ""))
        except ValueError:
            errors.append("place dans le set absente")
    try:
        track_id = UUID(row.get(TRACK_ID, "").strip())
    except ValueError:
        errors.append("identifiant modifié")
        return None
    if errors or bpm is None or key is None or video_id is None:
        return None
    return ListedTrack(place, track_id, title, artists, bpm, key, video_id)


def _bpm(text: str, errors: list[str]) -> int | None:
    """BPM entier lu dans la liste, ou None (problème ajouté à `errors`)."""
    try:
        value = float(text.strip().replace(",", "."))
    except ValueError:
        errors.append("BPM absent")
        return None
    if value != int(value) or not BPM_MIN <= value <= BPM_MAX:
        errors.append(f"BPM {text.strip()} : un entier entre {BPM_MIN} et {BPM_MAX} est attendu")
        return None
    return int(value)


def _key(text: str, errors: list[str]) -> str | None:
    """Tonalité en Camelot (« 9A ») lue dans la liste, en Camelot ou en notes ; None si illisible."""
    try:
        return str(CamelotKey.parse(text))
    except ValueError:
        errors.append(f"tonalité {text.strip()!r} illisible" if text.strip() else "tonalité absente")
        return None


def to_json(content: ShowcaseContent) -> dict[str, Any]:
    """Contenu de la vitrine prêt à écrire en JSON."""
    return {
        "version": FORMAT_VERSION,
        "set_name": content.set_name,
        "set": [_track_json(t) for t in content.tracks],
        "reserve": [_track_json(t) for t in content.reserve],
    }


def _track_json(track: ShowcaseTrack) -> dict[str, Any]:
    """Un morceau prêt à écrire en JSON."""
    return {
        "title": track.title,
        "artists": list(track.artists),
        "bpm": track.bpm,
        "key": track.key,
        "duration_ms": track.duration_ms,
        "video_id": track.video_id,
    }


def from_json(data: Mapping[str, Any]) -> ShowcaseContent:
    """Contenu de la vitrine relu depuis le JSON ; ShowcaseError s'il est incomplet ou faux."""
    if data.get("version") != FORMAT_VERSION:
        raise ShowcaseError([f"version de fichier inconnue : {data.get('version')!r}"])
    problems: list[str] = []
    tracks = _tracks_from_json(data.get("set"), "set", problems)
    reserve = _tracks_from_json(data.get("reserve"), "réserve", problems)
    name = data.get("set_name")
    if not isinstance(name, str) or not name.strip():
        problems.append("nom du set absent")
    if not tracks:
        problems.append("aucun morceau dans le set")
    if problems:
        raise ShowcaseError(problems)
    return ShowcaseContent(str(name), tracks, reserve)


def _tracks_from_json(items: Any, part: str, problems: list[str]) -> tuple[ShowcaseTrack, ...]:
    """Morceaux d'une partie du JSON ; chaque problème trouvé est ajouté à `problems`."""
    if not isinstance(items, list):
        problems.append(f"{part} : liste absente")
        return ()
    tracks: list[ShowcaseTrack] = []
    for n, item in enumerate(items, start=1):
        try:
            track = ShowcaseTrack(
                title=_text(item["title"]),
                artists=tuple(_text(a) for a in item["artists"]) or _missing("artistes"),
                bpm=_bounded_bpm(item["bpm"]),
                key=str(CamelotKey.parse(item["key"])),
                duration_ms=item.get("duration_ms"),
                video_id=_video(item["video_id"]),
            )
        except (KeyError, TypeError, ValueError) as e:
            problems.append(f"{part}, morceau {n} : {e}")
            continue
        if track.duration_ms is not None and not isinstance(track.duration_ms, int):
            problems.append(f"{part}, morceau {n} : durée invalide")
            continue
        tracks.append(track)
    return tuple(tracks)


def _text(value: Any) -> str:
    """Texte non vide, sinon ValueError."""
    if not isinstance(value, str) or not value.strip():
        raise ValueError("texte vide")
    return value.strip()


def _missing(what: str) -> tuple[str, ...]:
    """Lève l'erreur d'un champ vide."""
    raise ValueError(f"{what} absents")


def _bounded_bpm(value: Any) -> int:
    """BPM entier dans les bornes, sinon ValueError."""
    if not isinstance(value, int) or isinstance(value, bool) or not BPM_MIN <= value <= BPM_MAX:
        raise ValueError(f"BPM {value!r} invalide")
    return value


def _video(value: Any) -> str:
    """Identifiant de vidéo YouTube (11 caractères), sinon ValueError."""
    if not isinstance(value, str) or not _VIDEO_ID.fullmatch(value):
        raise ValueError(f"vidéo {value!r} invalide")
    return value
