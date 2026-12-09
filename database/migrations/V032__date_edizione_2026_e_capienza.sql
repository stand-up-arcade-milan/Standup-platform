-- V032: date dell'edizione 2026 e capienza dei padiglioni come decisioni del team Stand up.
--
-- Date: le edizioni storiche si tengono venerdì, sabato e domenica del weekend
-- prima di Natale (20-22 dicembre 2024, 19-21 dicembre 2025). Il 2026 segue la
-- stessa regola: 18, 19 e 20 dicembre 2026.
--
-- Capienza: 6.000 persone per padiglione, calcolata in V030 sulla domanda 2026.

SET search_path TO arcade;

UPDATE edizione
SET inizio_fiera = DATE '2026-12-18',
    fine_fiera   = DATE '2026-12-20'
WHERE anno = 2026
  AND inizio_fiera IS NULL
  AND fine_fiera IS NULL;

UPDATE dizionario_dati
SET descrizione = 'Persone ammesse contemporaneamente nel padiglione: 6.000 per padiglione, calcolata dal team sulla domanda 2026'
WHERE tabella = 'padiglione' AND colonna = 'capienza';
