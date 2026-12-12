-- =============================================================================
-- 013 : une playlist importée devient modifiable.
--
-- imported_at : heure du dernier import (NULL = créée ici). Si updated_at est plus récent, je l'ai modifiée
-- depuis : la réimporter demande une confirmation, car ses morceaux et son nom seront remplacés.
-- Les playlists déjà importées étaient en lecture seule : leur dernière écriture est leur import.
--
-- playlist_undo accepte 'import' : une réimportation s'annule comme une autre modification.
--
-- Idempotent : en dev,
--   docker compose exec -T db psql -U dj -d dj -f /docker-entrypoint-initdb.d/013_imported_editable.sql
-- =============================================================================

ALTER TABLE playlist ADD COLUMN IF NOT EXISTS imported_at timestamptz;

UPDATE playlist SET imported_at = updated_at
WHERE source_provider IS NOT NULL AND imported_at IS NULL;

ALTER TABLE playlist_undo DROP CONSTRAINT IF EXISTS playlist_undo_action_check;
ALTER TABLE playlist_undo ADD CONSTRAINT playlist_undo_action_check
    CHECK (action IN ('add', 'reorder', 'remove', 'import', 'undo'));
