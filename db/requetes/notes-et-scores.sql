-- Le score prédit-il mes notes d'enchaînements ? Lecture seule : `make ratings-check`.
--
-- Pour chaque note donnée à l'oreille (1 à 5) : nombre d'enchaînements, part que la règle accepte, écart de tempo
-- moyen et score moyen (enchaînements acceptés seulement : les autres n'ont pas de score). Dernière ligne : tout, et
-- la corrélation entre note et score. En dessous d'une trentaine de notes, ne rien en conclure.

WITH features AS (
    SELECT u.id AS user_id, f.*
    FROM app_user u CROSS JOIN LATERAL effective_features(u.id) f
), rated AS (
    SELECT r.rating, tr.compatible, abs(tr.bpm_diff) AS bpm_gap,
           CASE WHEN tr.compatible THEN transition_score(
               tr.key_move, tr.half_double, tr.bpm_diff,
               LEAST(COALESCE(a.key_confidence, 0.5), COALESCE(b.key_confidence, 0.5)), 0.06) END AS score
    FROM transition_rating r
    JOIN features a ON a.user_id = r.user_id AND a.track_id = r.from_track_id
    JOIN features b ON b.user_id = r.user_id AND b.track_id = r.to_track_id
    CROSS JOIN LATERAL transition(a.bpm, a.camelot_num, a.camelot_letter::text,
                                  b.bpm, b.camelot_num, b.camelot_letter::text, 0.06) tr
)
SELECT COALESCE(rating::text, 'toutes')                          AS "note",
       count(*)                                                  AS "enchaînements",
       round(100.0 * avg((compatible)::int))                     AS "acceptés (%)",
       round(100 * avg(bpm_gap)::numeric, 1)                     AS "écart de tempo (%)",
       round(avg(score)::numeric, 2)                             AS "score moyen",
       CASE WHEN rating IS NULL THEN round(corr(rating_value, score)::numeric, 2) END AS "corrélation note / score"
FROM (SELECT rated.*, rating AS rating_value FROM rated) r
GROUP BY GROUPING SETS ((rating), ())
ORDER BY rating NULLS LAST;
