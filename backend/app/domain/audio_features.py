"""Résultat d'une analyse audio : tempo, tonalité et temps d'un morceau."""

from __future__ import annotations

from dataclasses import dataclass

from app.domain.camelot import CamelotKey


@dataclass(frozen=True, slots=True)
class AudioFeatures:
    """BPM et tonalité mesurés sur un extrait, avec la confiance dans la tonalité (0 à 1) et ses temps."""

    bpm: float
    key: CamelotKey
    key_confidence: float
    beats: tuple[float, ...] = ()  # position de chaque temps dans l'extrait, en secondes


@dataclass(frozen=True, slots=True)
class BeatGrid:
    """Temps d'un extrait et BPM mesuré par Essentia sur ce même extrait (jamais une correction : l'audio)."""

    bpm: float
    beats: tuple[float, ...]
