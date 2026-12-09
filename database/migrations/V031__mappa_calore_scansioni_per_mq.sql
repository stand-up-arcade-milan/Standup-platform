-- Mappa di calore direzionale: visite riconciliate per superficie dello stand.
-- v_bi_stand preferisce le scansioni live alle visite storiche sovrapposte e
-- conserva NULL quando non esiste una misurazione: la mappa non inventa zeri.
SET search_path TO arcade;

CREATE VIEW v_mappa_calore_stand AS
WITH visite AS (
    SELECT edizione, codice_stand,
           sum(visite)::bigint AS scansioni,
           max(intervallo_dal) AS aggiornato_il
      FROM v_bi_stand
     GROUP BY edizione, codice_stand
), fonti AS (
    SELECT edizione, codice_stand,
           array_agg(DISTINCT fonte ORDER BY fonte)::text[] AS fonti
      FROM (
          SELECT b.edizione, b.codice_stand, f.fonte
            FROM v_bi_stand b
            CROSS JOIN LATERAL unnest(b.fonti) AS f(fonte)
      ) x
     GROUP BY edizione, codice_stand
), flag AS (
    SELECT edizione, codice_stand,
           array_agg(DISTINCT codice ORDER BY codice)::text[] AS flag_qualita
      FROM (
          SELECT b.edizione, b.codice_stand, q.codice
            FROM v_bi_stand b
            CROSS JOIN LATERAL unnest(b.flag_qualita) AS q(codice)
      ) x
     GROUP BY edizione, codice_stand
)
SELECT e.anno AS edizione,
       s.codice AS codice_stand,
       coalesce(ps.padiglione, s.padiglione) AS padiglione,
       coalesce(ps.superficie_mq, s.superficie_mq) AS superficie_mq,
       v.scansioni,
       CASE WHEN v.scansioni IS NOT NULL
                  AND coalesce(ps.superficie_mq, s.superficie_mq) > 0
            THEN round(v.scansioni::numeric / coalesce(ps.superficie_mq, s.superficie_mq), 2)
            ELSE NULL END AS scansioni_per_mq,
       v.aggiornato_il,
       coalesce(f.fonti, '{}'::text[]) AS fonti,
       coalesce(q.flag_qualita, '{}'::text[]) AS flag_qualita
  FROM edizione e
 CROSS JOIN stand s
  LEFT JOIN planimetria_stand ps
    ON ps.anno = e.anno AND ps.codice_stand = s.codice
  LEFT JOIN visite v
    ON v.edizione = e.anno AND v.codice_stand = s.codice
  LEFT JOIN fonti f
    ON f.edizione = e.anno AND f.codice_stand = s.codice
  LEFT JOIN flag q
    ON q.edizione = e.anno AND q.codice_stand = s.codice;

GRANT SELECT ON v_mappa_calore_stand TO arcade_api;
COMMENT ON VIEW v_mappa_calore_stand IS
    'Heatmap aggregata scansioni/m² per stand. Usa visite BID riconciliate; NULL significa fonte o superficie non disponibile.';
