-- =============================================================================
-- 016 : autres vidéos d'un morceau, à essayer quand la sienne est bloquée.
--
-- candidates : identifiants YouTube de la même recherche, du meilleur au moins bon, sans video_id.
--              Vide = plus rien à essayer. NULL = jamais relevés (recherche d'avant cette migration, lien collé).
--              Mêmes 30 jours de conservation que la vidéo : ils s'effacent avec elle.
--
-- Idempotent : en dev,
--   docker compose exec -T db psql -v ON_ERROR_STOP=1 -U dj -d dj -f /docker-entrypoint-initdb.d/016_video_candidates.sql
-- =============================================================================

ALTER TABLE track_video ADD COLUMN IF NOT EXISTS candidates text[];
