-- =============================================================================
-- 015 : vidéo YouTube d'un morceau, pour l'écouter.
--
-- Une vidéo au plus par morceau, partagée par tous les utilisateurs. Table à part plutôt que
-- track_external_id : là-bas un identifiant ne sert qu'à un morceau, or deux versions d'un même titre
-- peuvent pointer vers la même vidéo.
--
-- origin   : 'manual' = lien collé à la main, gardé sans limite ;
--            'search' = trouvée par l'API de YouTube, dont les résultats se gardent 30 jours au plus.
-- found_at : date du lien ou de la recherche (une vidéo 'search' trop ancienne est ignorée à la lecture).
--
-- Idempotent : en dev,
--   docker compose exec -T db psql -v ON_ERROR_STOP=1 -U dj -d dj -f /docker-entrypoint-initdb.d/015_track_video.sql
-- =============================================================================

CREATE TABLE IF NOT EXISTS track_video (
    track_id uuid PRIMARY KEY REFERENCES track(id) ON DELETE CASCADE,
    video_id text NOT NULL CHECK (video_id ~ '^[A-Za-z0-9_-]{11}$'),
    origin   text NOT NULL CHECK (origin IN ('manual', 'search')),
    found_at timestamptz NOT NULL DEFAULT now()
);
