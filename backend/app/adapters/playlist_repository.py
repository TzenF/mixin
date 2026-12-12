"""Accès aux playlists de notre base (`playlist`, `playlist_item`)."""

from __future__ import annotations

from dataclasses import dataclass, fields
from datetime import datetime
from uuid import UUID

from psycopg.types.json import Jsonb

from app.adapters.db import Queryable
from app.adapters.rating_repository import RATING_JOIN_SQL, RatingRow
from app.adapters.track_repository import TRACK_COLUMNS_SQL, CatalogRow, TransitionRow


@dataclass(frozen=True, slots=True)
class PlaylistRow:
    """Une playlist ; source_provider est None pour une playlist créée dans l'application."""

    id: UUID
    name: str
    source_provider: str | None
    track_count: int
    updated_at: datetime
    slot_minutes: int | None = None  # créneau visé (None : pas de créneau)
    played_percent: int = 100  # part de chaque morceau jouée en mixant


@dataclass(frozen=True, slots=True)
class UndoRow:
    """Dernière modification annulable d'une playlist : 'add', 'reorder', 'remove' ou 'undo' (à rétablir)."""

    action: str
    saved_at: datetime


@dataclass(frozen=True, slots=True)
class ExportRow:
    """Lien entre une de nos playlists et sa copie exportée chez un service musical."""

    external_playlist_id: str
    last_synced_at: datetime


@dataclass(frozen=True, slots=True)
class ExternalTrackRow:
    """Un morceau d'une playlist à exporter : son ISRC et son identifiant chez le service, s'il en a un."""

    track_id: UUID
    isrc: str | None
    external_id: str | None


@dataclass(frozen=True, slots=True)
class PlaylistItemRow:
    """Un morceau de la playlist, et son enchaînement vers le suivant (None : dernier, ou non analysé)."""

    item_id: int
    position: int
    track: CatalogRow
    transition_to_next: TransitionRow | None
    my_rating: RatingRow | None = None  # ma note de ce morceau vers le suivant


_PLAYLIST_SQL = """
SELECT p.id, p.name, p.source_provider::text AS source_provider, p.updated_at, p.slot_minutes,
       p.played_percent::integer AS played_percent,
       (SELECT count(*) FROM playlist_item pi WHERE pi.playlist_id = p.id)::integer AS track_count
FROM playlist p
WHERE p.owner_id = %(owner)s::uuid
"""

# Réglages modifiables d'une playlist (PlaylistRepository.update).
_EDITABLE_COLUMNS = ("name", "slot_minutes", "played_percent")

# Morceaux dans l'ordre, valeurs affichées pour l'utilisateur, et enchaînement vers le suivant (LEAD).
_ITEMS_SQL = f"""
WITH items AS (
    SELECT pi.id AS item_id, pi.position, {TRACK_COLUMNS_SQL},
           f.bpm AS raw_bpm, f.camelot_num AS raw_num, f.camelot_letter::text AS raw_letter
    FROM playlist_item pi
    JOIN track t ON t.id = pi.track_id
    LEFT JOIN effective_features(%(owner)s::uuid) f ON f.track_id = t.id
    WHERE pi.playlist_id = %(playlist_id)s::uuid
),
paired AS (
    SELECT items.*,
           LEAD(raw_bpm) OVER w AS next_bpm,
           LEAD(raw_num) OVER w AS next_num,
           LEAD(raw_letter) OVER w AS next_letter,
           LEAD(id) OVER w AS next_track_id
    FROM items
    WINDOW w AS (ORDER BY position)
)
SELECT p.*, tr.key_move, tr.key_distance, tr.half_double,
       tr.bpm_diff::float AS bpm_diff, tr.bpm_change::float AS bpm_change,
       tr.bpm_diff <= %(tolerance)s::numeric AS tempo_ok, p.raw_letter = p.next_letter AS same_mode,
       tr.compatible, my_r.rating AS my_rating, my_r.comment AS my_comment
FROM paired p
LEFT JOIN LATERAL transition(p.raw_bpm, p.raw_num, p.raw_letter,
                             p.next_bpm, p.next_num, p.next_letter, %(tolerance)s::numeric) tr ON true
{RATING_JOIN_SQL.format(from_col="p.id", to_col="p.next_track_id")}
ORDER BY p.position
"""

_TRACK_FIELDS = [f.name for f in fields(CatalogRow)]
_TRANSITION_FIELDS = [f.name for f in fields(TransitionRow)]


class PlaylistRepository:
    """Lecture et écriture des playlists et de leurs morceaux."""

    def __init__(self, db: Queryable) -> None:
        self._db = db

    async def find_by_source(self, owner_id: UUID, provider: str, external_id: str) -> UUID | None:
        """Renvoie la playlist déjà importée depuis cette playlist d'origine, ou None."""
        row = await self._db.fetch_one(
            """SELECT id FROM playlist
               WHERE owner_id = %(owner)s AND source_provider = %(provider)s::music_provider
                 AND source_external_id = %(ext)s""",
            {"owner": owner_id, "provider": provider, "ext": external_id},
        )
        return row["id"] if row else None

    async def imported_sources(self, owner_id: UUID, provider: str) -> set[str]:
        """Identifiants des playlists d'origine que l'utilisateur a déjà importées depuis ce service."""
        rows = await self._db.fetch_all(
            """SELECT source_external_id FROM playlist
               WHERE owner_id = %(owner)s AND source_provider = %(provider)s::music_provider""",
            {"owner": owner_id, "provider": provider},
        )
        return {r["source_external_id"] for r in rows}

    async def create_imported(self, owner_id: UUID, name: str, provider: str, external_id: str) -> UUID:
        """Crée une playlist importée d'un service musical et renvoie son identifiant."""
        row = await self._db.fetch_one(
            """INSERT INTO playlist (owner_id, name, source_provider, source_external_id, imported_at)
               VALUES (%(owner)s, %(name)s, %(provider)s::music_provider, %(ext)s, now()) RETURNING id""",
            {"owner": owner_id, "name": name, "provider": provider, "ext": external_id},
        )
        assert row is not None
        return row["id"]

    async def mark_imported(self, playlist_id: UUID) -> None:
        """Note qu'elle vient d'être réimportée, à la même heure que ses écritures : pas modifiée depuis."""
        await self._db.fetch_one(
            "UPDATE playlist SET imported_at = now(), updated_at = now() WHERE id = %(id)s",
            {"id": playlist_id},
        )

    async def edited_since_import(self, playlist_id: UUID) -> bool:
        """Vrai si la playlist importée a été modifiée ici depuis son dernier import."""
        row = await self._db.fetch_one(
            "SELECT updated_at > imported_at AS edited FROM playlist WHERE id = %(id)s", {"id": playlist_id}
        )
        return row is not None and bool(row["edited"])

    async def create(self, owner_id: UUID, name: str, forked_from: UUID | None = None) -> UUID:
        """Crée une playlist vide dans l'application (forked_from : playlist dont elle est la copie)."""
        row = await self._db.fetch_one(
            """INSERT INTO playlist (owner_id, name, forked_from_id)
               VALUES (%(owner)s, %(name)s, %(forked_from)s) RETURNING id""",
            {"owner": owner_id, "name": name, "forked_from": forked_from},
        )
        assert row is not None
        return row["id"]

    async def lock(self, playlist_id: UUID) -> None:
        """Verrouille la playlist jusqu'à la fin de la transaction, pour ajouter sans conflit de position."""
        await self._db.fetch_one("SELECT 1 FROM playlist WHERE id = %(id)s FOR UPDATE", {"id": playlist_id})

    async def insert_items(
        self, playlist_id: UUID, track_ids: list[UUID], position: int
    ) -> list[tuple[int, int]]:
        """Insère ces morceaux, dans l'ordre, à cette position (au plus en fin) ; les suivants descendent.

        Renvoie (élément, position) de chaque morceau inséré. Unicité des positions vérifiée au commit
        (contrainte DEFERRABLE) : à appeler sous `lock`.
        """
        await self._db.fetch_one(
            """UPDATE playlist_item SET position = position + %(n)s
               WHERE playlist_id = %(id)s AND position >= %(position)s""",
            {"id": playlist_id, "position": position, "n": len(track_ids)},
        )
        rows = await self._db.fetch_all(
            """INSERT INTO playlist_item (playlist_id, track_id, position)
               SELECT %(id)s, t.track_id,
                      LEAST(%(position)s, (SELECT count(*) FROM playlist_item WHERE playlist_id = %(id)s))
                      + (t.ord - 1)::integer
               FROM unnest(%(track_ids)s::uuid[]) WITH ORDINALITY AS t(track_id, ord)
               RETURNING id, position""",
            {"id": playlist_id, "track_ids": track_ids, "position": position},
        )
        await self._touch(playlist_id)
        return sorted(((r["id"], r["position"]) for r in rows), key=lambda item: item[1])

    async def item_ids(self, playlist_id: UUID) -> list[int]:
        """Identifiants des éléments de la playlist, dans l'ordre."""
        rows = await self._db.fetch_all(
            "SELECT id FROM playlist_item WHERE playlist_id = %(id)s ORDER BY position", {"id": playlist_id}
        )
        return [r["id"] for r in rows]

    async def reorder(self, playlist_id: UUID, item_ids: list[int]) -> None:
        """Place les éléments dans cet ordre (0, 1, 2…) ; unicité des positions vérifiée au commit."""
        await self._db.fetch_one(
            """UPDATE playlist_item pi SET position = (t.ord - 1)::integer
               FROM unnest(%(ids)s::bigint[]) WITH ORDINALITY AS t(id, ord)
               WHERE pi.id = t.id AND pi.playlist_id = %(playlist_id)s""",
            {"playlist_id": playlist_id, "ids": item_ids},
        )
        await self._touch(playlist_id)

    async def remove_items(self, playlist_id: UUID, item_ids: list[int]) -> int:
        """Retire ces éléments, recompacte les positions ; renvoie le nombre retiré (les autres : ignorés)."""
        rows = await self._db.fetch_all(
            """DELETE FROM playlist_item
               WHERE id = ANY(%(items)s::bigint[]) AND playlist_id = %(id)s RETURNING id""",
            {"id": playlist_id, "items": item_ids},
        )
        if not rows:
            return 0
        await self._db.fetch_one(
            """UPDATE playlist_item pi SET position = (r.rn - 1)::integer
               FROM (SELECT id, row_number() OVER (ORDER BY position) AS rn
                     FROM playlist_item WHERE playlist_id = %(id)s) r
               WHERE pi.id = r.id""",
            {"id": playlist_id},
        )
        await self._touch(playlist_id)
        return len(rows)

    async def copy_items(self, source_id: UUID, target_id: UUID) -> None:
        """Recopie les morceaux de `source_id` dans `target_id`, dans le même ordre."""
        await self._db.fetch_one(
            """INSERT INTO playlist_item (playlist_id, track_id, position)
               SELECT %(target)s, track_id, position FROM playlist_item WHERE playlist_id = %(source)s""",
            {"source": source_id, "target": target_id},
        )

    async def save_undo(self, playlist_id: UUID, action: str) -> None:
        """Garde les morceaux tels qu'ils sont, pour annuler la modification `action` qui va suivre."""
        await self._db.fetch_one(
            """INSERT INTO playlist_undo (playlist_id, action, items)
               SELECT %(id)s, %(action)s,
                      coalesce(jsonb_agg(jsonb_build_object('id', id, 'track_id', track_id,
                                                            'position', position, 'added_at', added_at)
                                         ORDER BY position), '[]'::jsonb)
               FROM playlist_item WHERE playlist_id = %(id)s
               ON CONFLICT (playlist_id) DO UPDATE
                   SET action = EXCLUDED.action, items = EXCLUDED.items, saved_at = now()""",
            {"id": playlist_id, "action": action},
        )

    async def undo_info(self, playlist_id: UUID) -> UndoRow | None:
        """La dernière modification annulable de la playlist, ou None."""
        row = await self._db.fetch_one(
            "SELECT action, saved_at FROM playlist_undo WHERE playlist_id = %(id)s", {"id": playlist_id}
        )
        return UndoRow(**row) if row else None

    async def undo(self, playlist_id: UUID) -> bool:
        """Remet les morceaux gardés (mêmes éléments) et garde l'état annulé à la place ; False si rien.

        À appeler sous `lock`.
        """
        row = await self._db.fetch_one(
            "SELECT items FROM playlist_undo WHERE playlist_id = %(id)s", {"id": playlist_id}
        )
        if row is None:
            return False
        await self.save_undo(playlist_id, "undo")
        await self._db.fetch_one("DELETE FROM playlist_item WHERE playlist_id = %(id)s", {"id": playlist_id})
        await self._db.fetch_one(
            """INSERT INTO playlist_item (id, playlist_id, track_id, position, added_at)
               SELECT x.id, %(id)s, x.track_id, x.position, x.added_at
               FROM jsonb_to_recordset(%(items)s) AS x(id bigint, track_id uuid, position integer,
                                                       added_at timestamptz)""",
            {"id": playlist_id, "items": Jsonb(row["items"])},
        )
        await self._touch(playlist_id)
        return True

    async def delete(self, playlist_id: UUID) -> None:
        """Supprime la playlist et ses éléments (les morceaux restent dans le catalogue)."""
        await self._db.fetch_one("DELETE FROM playlist WHERE id = %(id)s", {"id": playlist_id})

    async def _touch(self, playlist_id: UUID) -> None:
        """Note que la playlist vient d'être modifiée."""
        await self._db.fetch_one(
            "UPDATE playlist SET updated_at = now() WHERE id = %(id)s", {"id": playlist_id}
        )

    async def update(self, playlist_id: UUID, changes: dict[str, object]) -> None:
        """Change ces réglages (nom, créneau, part jouée) ; un réglage absent reste tel quel."""
        columns = [c for c in _EDITABLE_COLUMNS if c in changes]
        if not columns:
            return
        # Noms de colonnes tirés d'une liste fermée : jamais une valeur venue de la requête HTTP.
        assignments = ", ".join(f"{c} = %({c})s" for c in columns)
        await self._db.fetch_one(
            f"UPDATE playlist SET {assignments}, updated_at = now() WHERE id = %(id)s",
            {"id": playlist_id, **{c: changes[c] for c in columns}},
        )

    async def replace_items(self, playlist_id: UUID, track_ids: list[UUID]) -> None:
        """Remplace tous les morceaux de la playlist, dans l'ordre donné (positions 0, 1, 2…)."""
        await self._db.fetch_one("DELETE FROM playlist_item WHERE playlist_id = %(id)s", {"id": playlist_id})
        await self._db.fetch_one(
            """INSERT INTO playlist_item (playlist_id, track_id, position)
               SELECT %(id)s, t.track_id, (t.ord - 1)::integer
               FROM unnest(%(track_ids)s::uuid[]) WITH ORDINALITY AS t(track_id, ord)""",
            {"id": playlist_id, "track_ids": track_ids},
        )
        await self._touch(playlist_id)

    async def track_ids(self, playlist_id: UUID) -> list[UUID]:
        """Morceaux de la playlist, dans l'ordre."""
        rows = await self._db.fetch_all(
            "SELECT track_id FROM playlist_item WHERE playlist_id = %(id)s ORDER BY position",
            {"id": playlist_id},
        )
        return [r["track_id"] for r in rows]

    async def list_for_owner(self, owner_id: UUID) -> list[PlaylistRow]:
        """Playlists de l'utilisateur, les plus récemment modifiées d'abord."""
        rows = await self._db.fetch_all(
            f"{_PLAYLIST_SQL} ORDER BY p.updated_at DESC, lower(p.name)", {"owner": owner_id}
        )
        return [PlaylistRow(**r) for r in rows]

    async def keys_for_owner(self, owner_id: UUID) -> dict[UUID, list[str | None]]:
        """Tonalités (« 8A », None si inconnue) de chacune de mes playlists, dans l'ordre des morceaux."""
        rows = await self._db.fetch_all(
            """SELECT i.playlist_id,
                      array_agg(f.camelot_num::text || f.camelot_letter ORDER BY i.position) AS keys
               FROM playlist p
               JOIN playlist_item i ON i.playlist_id = p.id
               LEFT JOIN effective_features(%(owner)s::uuid) f ON f.track_id = i.track_id
               WHERE p.owner_id = %(owner)s::uuid
               GROUP BY i.playlist_id""",
            {"owner": owner_id},
        )
        return {r["playlist_id"]: r["keys"] for r in rows}

    async def get_for_owner(self, owner_id: UUID, playlist_id: UUID) -> PlaylistRow | None:
        """La playlist si elle appartient à cet utilisateur, sinon None (même si elle existe)."""
        row = await self._db.fetch_one(
            f"{_PLAYLIST_SQL} AND p.id = %(playlist_id)s::uuid",
            {"owner": owner_id, "playlist_id": playlist_id},
        )
        return PlaylistRow(**row) if row else None

    async def items_with_transitions(
        self, owner_id: UUID, playlist_id: UUID, bpm_tolerance: float
    ) -> list[PlaylistItemRow]:
        """Morceaux dans l'ordre (valeurs vues par le propriétaire) et enchaînement vers le suivant."""
        rows = await self._db.fetch_all(
            _ITEMS_SQL,
            {"owner": owner_id, "user_id": owner_id, "playlist_id": playlist_id, "tolerance": bpm_tolerance},
        )
        return [
            PlaylistItemRow(
                item_id=r["item_id"],
                position=r["position"],
                track=CatalogRow(**{k: r[k] for k in _TRACK_FIELDS if k in r}),
                transition_to_next=(
                    TransitionRow(**{k: r[k] for k in _TRANSITION_FIELDS})
                    if r["key_distance"] is not None
                    else None
                ),
                my_rating=RatingRow(r["my_rating"], r["my_comment"]) if r["my_rating"] is not None else None,
            )
            for r in rows
        ]

    async def external_track_ids(self, playlist_id: UUID, provider: str) -> list[ExternalTrackRow]:
        """Chaque morceau, dans l'ordre, avec son ISRC et son identifiant chez ce service (s'il en a un)."""
        rows = await self._db.fetch_all(
            """SELECT pi.track_id, t.isrc, e.external_id
               FROM playlist_item pi
               JOIN track t ON t.id = pi.track_id
               LEFT JOIN track_external_id e
                      ON e.track_id = pi.track_id AND e.provider = %(provider)s::music_provider
               WHERE pi.playlist_id = %(id)s
               ORDER BY pi.position""",
            {"id": playlist_id, "provider": provider},
        )
        return [ExternalTrackRow(**r) for r in rows]

    async def get_export(self, playlist_id: UUID, provider: str) -> ExportRow | None:
        """Dernier export de la playlist vers ce service, ou None."""
        row = await self._db.fetch_one(
            """SELECT external_playlist_id, last_synced_at FROM playlist_export
               WHERE playlist_id = %(id)s AND provider = %(provider)s::music_provider""",
            {"id": playlist_id, "provider": provider},
        )
        return ExportRow(**row) if row else None

    async def save_export(self, playlist_id: UUID, provider: str, external_playlist_id: str) -> ExportRow:
        """Enregistre (ou met à jour) l'export de la playlist vers ce service."""
        row = await self._db.fetch_one(
            """INSERT INTO playlist_export (playlist_id, provider, external_playlist_id)
               VALUES (%(id)s, %(provider)s::music_provider, %(ext)s)
               ON CONFLICT (playlist_id, provider) DO UPDATE
                   SET external_playlist_id = EXCLUDED.external_playlist_id, last_synced_at = now()
               RETURNING external_playlist_id, last_synced_at""",
            {"id": playlist_id, "provider": provider, "ext": external_playlist_id},
        )
        assert row is not None
        return ExportRow(**row)
