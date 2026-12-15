"""Données de la démo statique : le contenu de la vitrine et ses enchaînements, au format lu par le front."""

from __future__ import annotations

from typing import Any

from app.adapters.transition_table import TransitionTable
from app.domain.camelot import CamelotKey
from app.domain.showcase import ShowcaseContent

# Tolérance de tempo de la démo : celle des suggestions par défaut (6 %).
BPM_TOLERANCE = 0.06
# Écarts proposés par la page des suggestions (TOLERANCES de suggestions.page.ts).
TOLERANCES = (0.02, 0.04, 0.06, 0.08, 0.1, 0.12)
# Version du format lu par le front (web/src/app/demo/demo-data.ts).
STATIC_FORMAT_VERSION = 2


def track_id(index: int) -> str:
    """Identifiant d'un morceau de la démo, stable tant que la liste ne change pas d'ordre."""
    return f"demo-{index + 1:02d}"


async def build_static_demo(
    content: ShowcaseContent,
    table: TransitionTable,
    tolerance: float,
    tolerances: tuple[float, ...] = TOLERANCES,
) -> dict[str, Any]:
    """Morceaux, set, réserve, enchaînements à `tolerance`, et suggestions pour chaque écart proposé."""
    tracks = list(content.all_tracks())
    values = [(t.bpm, CamelotKey.parse(t.key)) for t in tracks]
    pairs = await table.pairs(values, tolerance)
    # L'écart change le résultat (compatible, demi/double, score) : une table par écart, compatibles seuls.
    suggestions = {
        str(tol): [
            [
                track_id(p.source),
                track_id(p.target),
                p.key_move,
                p.half_double,
                round(p.bpm_diff, 4),
                p.score,
            ]
            for p in await table.pairs(values, tol)
            if p.compatible
        ]
        for tol in tolerances
    }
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
        "suggestion_fields": ["source", "target", "key_move", "half_double", "bpm_diff", "score"],
        "suggestions": suggestions,
    }
