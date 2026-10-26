-- =============================================================================
-- 010 : annuler la dernière modification d'une playlist.
--
-- Une ligne par playlist au plus : les morceaux tels qu'ils étaient juste avant la dernière modification
-- (ajout, insertion, nouvel ordre, retrait). Annuler remet ces morceaux en place, avec leurs identifiants,
-- et garde à la place l'état annulé : annuler une seconde fois rétablit la modification.
--
-- action : ce que l'annulation défait ('add', 'reorder', 'remove', ou 'undo' = une annulation).
-- items  : [{"id", "track_id", "position", "added_at"}, …] dans l'ordre.
--
-- Idempotent : en dev,
--   docker compose exec -T db psql -U dj -d dj -f /docker-entrypoint-initdb.d/010_playlist_undo.sql
-- =============================================================================

CREATE TABLE IF NOT EXISTS playlist_undo (
    playlist_id uuid PRIMARY KEY REFERENCES playlist(id) ON DELETE CASCADE,
    action      text NOT NULL CHECK (action IN ('add', 'reorder', 'remove', 'undo')),
    items       jsonb NOT NULL,
    saved_at    timestamptz NOT NULL DEFAULT now()
);
