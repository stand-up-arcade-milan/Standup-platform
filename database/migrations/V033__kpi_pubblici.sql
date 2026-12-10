-- V033: lettura pubblica dei soli contatori aggregati per la home del portale.
-- L'endpoint GET /kpi/pubblico gira con il ruolo arcade_pubblico e legge solo
-- lotti KPI gia ricevuti da BAD: numeri aggregati per edizione, nessun dato personale.
SET search_path TO arcade;

GRANT SELECT ON lotto_kpi, kpi_osservazione TO arcade_pubblico;
