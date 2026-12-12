-- =============================================================================
-- 014 : rekordbox disparaît du schéma.
--
-- L'import n'a jamais existé : la table et les valeurs d'énumération prévues dans 001 sont restées vides.
-- PostgreSQL ne sait pas retirer une valeur d'un type ENUM : chaque type est recréé sans elle.
-- S'il restait des données rekordbox, la migration échoue sans rien changer.
--
-- Priorité de effective_features : correction perso > correction admin (globale) > Essentia.
--
-- Idempotent : en dev,
--   docker compose exec -T db psql -v ON_ERROR_STOP=1 -U dj -d dj -f /docker-entrypoint-initdb.d/014_drop_rekordbox.sql
-- =============================================================================

BEGIN;

DO $$
BEGIN
    IF to_regclass('rekordbox_unmatched') IS NOT NULL THEN
        IF EXISTS (SELECT 1 FROM rekordbox_unmatched) THEN
            RAISE EXCEPTION 'rekordbox_unmatched contient des données';
        END IF;
        DROP TABLE rekordbox_unmatched;
    END IF;

    IF 'rekordbox_xml' = ANY (enum_range(NULL::import_kind)::text[]) THEN
        ALTER TYPE import_kind RENAME TO import_kind_old;
        CREATE TYPE import_kind AS ENUM ('spotify_playlist', 'spotify_liked');
        ALTER TABLE import_job ALTER COLUMN kind TYPE import_kind USING kind::text::import_kind;
        DROP TYPE import_kind_old;
    END IF;

    IF 'rekordbox' = ANY (enum_range(NULL::analysis_source)::text[]) THEN
        DROP FUNCTION effective_features(uuid);
        DROP FUNCTION source_rank(analysis_source, boolean);
        ALTER TABLE track_analysis DROP CONSTRAINT track_analysis_check2;  -- rekordbox toujours personnel
        ALTER TABLE track_analysis DROP CONSTRAINT track_analysis_check3;  -- Essentia toujours globale
        ALTER TYPE analysis_source RENAME TO analysis_source_old;
        CREATE TYPE analysis_source AS ENUM ('manual', 'essentia');
        ALTER TABLE track_analysis ALTER COLUMN source TYPE analysis_source USING source::text::analysis_source;
        DROP TYPE analysis_source_old;
        ALTER TABLE track_analysis ADD CONSTRAINT track_analysis_essentia_global
            CHECK (source <> 'essentia' OR user_id IS NULL);
    END IF;
END $$;

CREATE OR REPLACE FUNCTION source_rank(src analysis_source, is_personal boolean) RETURNS smallint
LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE
        WHEN src = 'manual'   AND is_personal     THEN 1
        WHEN src = 'manual'   AND NOT is_personal THEN 2
        WHEN src = 'essentia'                     THEN 3
    END::smallint
$$;

CREATE OR REPLACE FUNCTION effective_features(p_user uuid)
RETURNS TABLE (
    track_id       uuid,
    bpm            numeric,
    bpm_source     analysis_source,
    camelot_num    smallint,
    camelot_letter char(1),
    key_source     analysis_source,
    key_confidence real
)
LANGUAGE sql STABLE AS $$
    WITH visible AS (
        SELECT a.*, source_rank(a.source, a.user_id IS NOT NULL) AS rnk
        FROM track_analysis a
        WHERE a.user_id IS NULL OR a.user_id = p_user
    ),
    best_bpm AS (
        SELECT DISTINCT ON (v.track_id) v.track_id, v.bpm, v.source
        FROM visible v WHERE v.bpm IS NOT NULL
        ORDER BY v.track_id, v.rnk
    ),
    best_key AS (
        SELECT DISTINCT ON (v.track_id) v.track_id, v.camelot_num, v.camelot_letter, v.source,
               -- une valeur saisie par un humain est sûre ; sinon on garde la confiance calculée
               CASE WHEN v.source = 'manual' THEN 1.0::real ELSE v.key_confidence END AS conf
        FROM visible v WHERE v.camelot_num IS NOT NULL
        ORDER BY v.track_id, v.rnk
    )
    SELECT COALESCE(b.track_id, k.track_id), b.bpm, b.source,
           k.camelot_num, k.camelot_letter, k.source, k.conf
    FROM best_bpm b FULL JOIN best_key k ON k.track_id = b.track_id
$$;

COMMIT;
