"""Conversions de tonalité vers la notation Camelot."""

from __future__ import annotations

# Index de classe de hauteur (0 = C ... 11 = B) -> numéro Camelot
_MAJOR = {0: 8, 1: 3, 2: 10, 3: 5, 4: 12, 5: 7, 6: 2, 7: 9, 8: 4, 9: 11, 10: 6, 11: 1}
_MINOR = {0: 5, 1: 12, 2: 7, 3: 2, 4: 9, 5: 4, 6: 11, 7: 6, 8: 1, 9: 8, 10: 3, 11: 10}


def camelot_from_pitch(key: int | None, mode: int | None) -> str | None:
    """Format Spotify/ReccoBeats : key 0-11 (-1 = inconnu), mode 1 = majeur, 0 = mineur."""
    if key is None or mode is None or key < 0:
        return None
    return f"{_MAJOR[key]}B" if mode == 1 else f"{_MINOR[key]}A"
