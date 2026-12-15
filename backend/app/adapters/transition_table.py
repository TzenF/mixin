"""Table de tous les enchaînements entre des morceaux donnés, calculée par les fonctions SQL de la règle."""

from __future__ import annotations

from dataclasses import dataclass

from app.adapters.db import Queryable
from app.domain.camelot import CamelotKey

# Confiance d'une tonalité saisie à la main (`effective_features` : 1.0 pour la source `manual`).
MANUAL_CONFIDENCE = 1.0

_PAIRS_SQL = """
WITH v AS (
    SELECT u.i, u.bpm, u.num, u.letter
    FROM unnest(%(bpm)s::numeric[], %(num)s::smallint[], %(letter)s::text[])
         WITH ORDINALITY AS u(bpm, num, letter, i)
)
SELECT (a.i - 1)::integer AS source, (b.i - 1)::integer AS target,
       tr.key_move, tr.key_distance::integer AS key_distance, tr.half_double,
       tr.bpm_diff::float AS bpm_diff, tr.bpm_change::float AS bpm_change, tr.compatible,
       CASE WHEN tr.compatible
            THEN transition_score(tr.key_move, tr.half_double, tr.bpm_diff,
                                  %(confidence)s::double precision, %(tolerance)s::numeric)::float
       END AS score
FROM v a
CROSS JOIN v b
CROSS JOIN LATERAL transition(a.bpm, a.num, a.letter, b.bpm, b.num, b.letter, %(tolerance)s::numeric) tr
WHERE a.i <> b.i
ORDER BY a.i, b.i
"""


@dataclass(frozen=True, slots=True)
class Pair:
    """Enchaînement du morceau `source` vers le morceau `target` (leurs places dans la liste donnée)."""

    source: int
    target: int
    key_move: str | None
    key_distance: int
    half_double: bool
    bpm_diff: float
    bpm_change: float
    compatible: bool
    score: float | None


class TransitionTable:
    """Calcule les enchaînements avec `transition` et `transition_score`, sans rien lire ni écrire en base."""

    def __init__(self, db: Queryable) -> None:
        self._db = db

    async def pairs(self, values: list[tuple[float, CamelotKey]], tolerance: float) -> list[Pair]:
        """Tous les enchaînements entre ces morceaux (BPM, tonalité saisis à la main), dans les deux sens."""
        rows = await self._db.fetch_all(
            _PAIRS_SQL,
            {
                "bpm": [bpm for bpm, _ in values],
                "num": [key.number for _, key in values],
                "letter": [key.letter for _, key in values],
                "confidence": MANUAL_CONFIDENCE,
                "tolerance": tolerance,
            },
        )
        return [Pair(**row) for row in rows]
