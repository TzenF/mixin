-- =============================================================================
-- 012 : Explorer — analyse à la demande pour certaines sources (Top France, Top Worldwide).
--
-- not_requested : le morceau est en base (titre, artistes, ISRC, identifiant Deezer : extrait écoutable) mais son
--                 analyse n'a pas été demandée. Sans BPM ni tonalité, il sort des suggestions, ponts et chemins ;
--                 le catalogue le cache (sauf dans la vue d'une source de l'Explorer). Le bouton « Analyser »,
--                 un import, une source automatique, un ajout en playlist ou en favori le passent en « pending ».
-- auto_analyze  : une source automatique fait analyser ses morceaux à chaque synchronisation.
--
-- Une seule fois (quand la colonne auto_analyze est créée) : les morceaux déjà analysés qui ne viennent que des
-- sources manuelles, hors playlists, favoris et corrections, perdent leur analyse Essentia (décidé le 01/11/2026).
--
-- Idempotent : en dev,
--   docker compose exec -T db psql -U dj -d dj -f /docker-entrypoint-initdb.d/012_analysis_on_demand.sql
-- =============================================================================

-- Hors transaction : la nouvelle valeur n'est utilisable qu'une fois validée.
ALTER TYPE analysis_status ADD VALUE IF NOT EXISTS 'not_requested';

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'explore_source' AND column_name = 'auto_analyze') THEN
        RETURN;  -- déjà appliquée : ne pas défaire les analyses demandées depuis
    END IF;

    ALTER TABLE explore_source ADD COLUMN auto_analyze boolean NOT NULL DEFAULT true;
    UPDATE explore_source SET auto_analyze = false
    WHERE provider = 'deezer' AND external_id IN ('1109890291', '3155776842');  -- Top France, Top Worldwide

    CREATE TEMP TABLE manual_only ON COMMIT DROP AS
    SELECT t.id FROM track t
    WHERE t.analysis_status IN ('done', 'pending')
      AND EXISTS (SELECT 1 FROM explore_item ei JOIN explore_source s ON s.id = ei.source_id
                  WHERE ei.track_id = t.id AND NOT s.auto_analyze)
      AND NOT EXISTS (SELECT 1 FROM explore_item ei JOIN explore_source s ON s.id = ei.source_id
                      WHERE ei.track_id = t.id AND s.auto_analyze)
      AND NOT EXISTS (SELECT 1 FROM playlist_item pi WHERE pi.track_id = t.id)
      AND NOT EXISTS (SELECT 1 FROM favorite f WHERE f.track_id = t.id)
      AND NOT EXISTS (SELECT 1 FROM track_analysis a WHERE a.track_id = t.id AND a.source <> 'essentia');

    DELETE FROM track_analysis a USING manual_only m WHERE a.track_id = m.id AND a.source = 'essentia';
    UPDATE track t SET analysis_status = 'not_requested' FROM manual_only m WHERE t.id = m.id;
END $$;
