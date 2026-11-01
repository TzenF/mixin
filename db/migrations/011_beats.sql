-- =============================================================================
-- 011 : temps détectés par Essentia, pour caler « Écouter l'enchaînement » sur le tempo (spike 03).
--
-- beats           : position de chaque temps, en secondes depuis le début de l'extrait Deezer analysé
--                   (environ 60 nombres pour 30 s). Seulement sur la ligne Essentia ; jamais d'audio (règle n°5).
-- beats_deezer_id : identifiant Deezer de l'extrait mesuré : les temps ne valent que pour ce fichier-là.
--
-- Les morceaux déjà analysés n'ont pas de temps : `make analyze-beats` les remet en file.
--
-- Idempotent : en dev,
--   docker compose exec -T db psql -U dj -d dj -f /docker-entrypoint-initdb.d/011_beats.sql
-- =============================================================================

ALTER TABLE track_analysis
    ADD COLUMN IF NOT EXISTS beats real[],
    ADD COLUMN IF NOT EXISTS beats_deezer_id text;
