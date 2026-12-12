"""Cas d'usage « proposer un ordre » : l'ordre de ma playlist qui enchaîne le mieux, sans l'appliquer.

Le graphe vient du SQL (`transition_edges`), l'ordre du domaine (`best_order`). Appliquer la proposition passe
par le réordonnancement habituel (`PlaylistEditor.reorder`), qui refuse un ordre périmé. Les morceaux non
analysés n'ont aucun enchaînement connu : ils vont en fin, dans leur ordre actuel, et ne comptent pas dans le
bilan.
"""

from __future__ import annotations

from dataclasses import dataclass
from uuid import UUID

from app.adapters.db import Database
from app.adapters.playlist_repository import PlaylistRepository
from app.adapters.track_repository import TrackRepository, TransitionRow
from app.domain.reorder import OrderQuality, best_order, order_quality
from app.services.playlist_editor import owned_playlist


@dataclass(frozen=True, slots=True)
class ProposedStep:
    """Un enchaînement de l'ordre proposé ; score None = hors règle (tempo ou tonalité éloignés)."""

    transition: TransitionRow
    score: float | None


@dataclass(frozen=True, slots=True)
class ProposedOrder:
    """L'ordre proposé (éléments de la playlist), le bilan avant / après et chaque enchaînement."""

    item_ids: list[int]
    before: OrderQuality
    after: OrderQuality
    unanalysed: int  # morceaux non analysés, placés en fin
    steps: list[ProposedStep]  # entre morceaux analysés consécutifs


class PlaylistReorderer:
    """Propose un meilleur ordre pour mes playlists."""

    def __init__(self, db: Database) -> None:
        self._db = db

    async def propose(self, owner_id: UUID, playlist_id: UUID, bpm_tolerance: float) -> ProposedOrder:
        """Ordre proposé et bilan ; 404 si la playlist n'est pas à moi."""
        repo = PlaylistRepository(self._db)
        await owned_playlist(repo, owner_id, playlist_id)
        items = await repo.items_with_transitions(owner_id, playlist_id, bpm_tolerance)
        analysed, others = [], []
        for item in items:
            (analysed if item.track.bpm is not None and item.track.camelot is not None else others).append(
                item
            )
        tracks = TrackRepository(self._db)
        edges = await tracks.transitions_between(
            owner_id, list(dict.fromkeys(i.track.id for i in analysed)), bpm_tolerance
        )
        scores = {
            (a, b): edges[(x.track.id, y.track.id)].score
            for a, x in enumerate(analysed)
            for b, y in enumerate(analysed)
            if a != b and (x.track.id, y.track.id) in edges
        }
        order = best_order(len(analysed), scores)
        proposed = [analysed[k] for k in order]
        pairs = [(x.track.id, y.track.id) for x, y in zip(proposed, proposed[1:], strict=False)]
        # Les arêtes ne contiennent que les enchaînements compatibles : le détail des autres est lu à part.
        details = await tracks.transitions_of(owner_id, pairs, bpm_tolerance)
        return ProposedOrder(
            item_ids=[i.item_id for i in proposed + others],
            before=order_quality(list(range(len(analysed))), scores),
            after=order_quality(order, scores),
            unanalysed=len(others),
            steps=[ProposedStep(details[p], edges[p].score if p in edges else None) for p in pairs],
        )
