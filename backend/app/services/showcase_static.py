"""Données de la démo statique : le contenu de la vitrine et ses enchaînements, au format lu par le front."""

from __future__ import annotations

from typing import Any

from app.adapters.transition_table import TransitionTable
from app.domain.camelot import CamelotKey
from app.domain.showcase import ShowcaseContent

# Tolérance de tempo de la démo : celle des suggestions par défaut (6 %).
BPM_TOLERANCE = 0.06
# Version du format lu par le front (web/src/app/demo/demo-data.ts).
STATIC_FORMAT_VERSION = 1


def track_id(index: int) -> str:
    """Identifiant d'un morceau de la démo, stable tant que la liste ne change pas d'ordre."""
    return f"demo-{index + 1:02d}"


async def build_static_demo(
    content: ShowcaseContent, table: TransitionTable, tolerance: float
) -> dict[str, Any]:
    """Morceaux, set, réserve et enchaînements (une ligne par paire, colonnes de `pair_fields`)."""
    tracks = list(content.all_tracks())
    pairs = await table.pairs([(t.bpm, CamelotKey.parse(t.key)) for t in tracks], tolerance)
    n_set = len(content.tracks)
    return {
        "version": STATIC_FORMAT_VERSION,
        "bpm_tolerance": tolerance,
        "set_name": content.set_name,
        "tracks": [
            {
                "id": track_id(i),
                "title": t.title,
                "artists": list(t.artists),
                "bpm": t.bpm,
                "camelot": t.key,
                "duration_ms": t.duration_ms,
                "video_id": t.video_id,
            }
            for i, t in enumerate(tracks)
        ],
        "set": [track_id(i) for i in range(n_set)],
        "reserve": [track_id(i) for i in range(n_set, len(tracks))],
        "pair_fields": [
            "source",
            "target",
            "key_move",
            "key_distance",
            "half_double",
            "bpm_diff",
            "bpm_change",
            "compatible",
            "score",
        ],
        "pairs": [
            [
                track_id(p.source),
                track_id(p.target),
                p.key_move,
                p.key_distance,
                p.half_double,
                round(p.bpm_diff, 4),  # écart relatif : 4 décimales suffisent à l'affichage
                p.bpm_change,
                p.compatible,
                p.score,
            ]
            for p in pairs
        ],
    }
