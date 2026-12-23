"""Données de la démo statique : le contenu de la vitrine et ses enchaînements, au format lu par le front."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from app.adapters.transition_table import Pair, TransitionTable
from app.domain.camelot import CamelotKey
from app.domain.set_path import SetPath, find_paths
from app.domain.showcase import ShowcaseContent

# Tolérance de tempo de la démo : celle des suggestions par défaut (6 %).
BPM_TOLERANCE = 0.06
# Écarts proposés par la page des suggestions (TOLERANCES de suggestions.page.ts).
TOLERANCES = (0.02, 0.04, 0.06, 0.08, 0.1, 0.12)
# Version du format lu par le front (web/src/app/demo/demo-data.ts).
STATIC_FORMAT_VERSION = 3
# Ponts gardés par couple : ce que le panneau d'ajout en demande (MAX_BRIDGES de bridge-finder.component.ts).
MAX_BRIDGES = 15


def track_id(index: int) -> str:
    """Identifiant d'un morceau de la démo, stable tant que la liste ne change pas d'ordre."""
    return f"demo-{index + 1:02d}"


def _between(path: SetPath) -> list[int]:
    """Places, dans la liste, des morceaux entre les deux bouts d'un chemin."""
    return [track.int for track in path.track_ids[1:-1]]


def links_between(pairs: list[Pair]) -> tuple[list[list[Any]], list[list[Any]]]:
    """Ponts de chaque couple, puis chemins de ceux qui n'en ont pas : [source, cible, morceaux].

    Les morceaux sont donnés par leur place dans la liste. Mêmes ponts que la fonction SQL `bridge_tracks`,
    mêmes chemins que l'API ; un couple qui passe déjà n'a pas de chemin (l'appli n'en propose pas).
    """
    graph: dict[UUID, list[tuple[UUID, float]]] = {}
    for p in pairs:
        if p.compatible and p.score is not None:
            graph.setdefault(UUID(int=p.source), []).append((UUID(int=p.target), p.score))
    bridges: list[list[Any]] = []
    paths: list[list[Any]] = []
    for p in pairs:
        start, end = UUID(int=p.source), UUID(int=p.target)
        found = find_paths(graph, start, end, max_intermediates=1, count=MAX_BRIDGES)
        if found:
            bridges.append([p.source, p.target, [_between(path)[0] for path in found]])
        elif not p.compatible and (longer := find_paths(graph, start, end)):
            paths.append([p.source, p.target, [_between(path) for path in longer]])
    return bridges, paths


async def build_static_demo(
    content: ShowcaseContent,
    table: TransitionTable,
    tolerance: float,
    tolerances: tuple[float, ...] = TOLERANCES,
) -> dict[str, Any]:
    """Morceaux, set, réserve ; enchaînements, ponts et chemins à `tolerance` ; suggestions par écart."""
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
    bridges, paths = links_between(pairs)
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
        "bridges": bridges,
        "paths": paths,
    }
