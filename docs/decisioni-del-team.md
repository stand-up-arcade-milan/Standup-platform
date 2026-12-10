# Decisioni del team

Scelte prese dal team Stand Up dove i dati o il brief non davano una risposta. Ogni voce indica dove la decisione è applicata.

## Edizione 2026

| Tema | Decisione | Dove |
| --- | --- | --- |
| Date | 18, 19 e 20 dicembre 2026: venerdì, sabato e domenica prima di Natale, come nel 2024 e nel 2025 | `V032` |
| Capienza | 6.000 persone per padiglione, 18.000 in totale, calcolate sulla domanda 2026 | `V030`, `V032` |
| Biglietteria | La vendita resta al sistema di biglietteria ufficiale; il portale ha una pagina biglietteria che porta all'acquisto, il cui indirizzo si imposta con `VITE_BIGLIETTERIA_URL` | `frontend/src/routes/biglietteria.tsx` |

## Dati storici

| Caso | Decisione |
| --- | --- |
| Orario di acquisto dopo il primo ingresso | È l'orario di registrazione: non si usa per le analisi orarie delle vendite |
| Picco di 912 scansioni di P1-A02 alle 08:00 | Escluso dai KPI e conservato nel registro anomalie |
| Sconto EARLY10 usato in fiera | Tenuto come dato e mostrato separato |
| Codici SCUOLA e STUDENTI | Tenuti come tracciamento del canale |
| Biglietti inesistenti e riutilizzi | Ingressi rifiutati, mai visitatori |
| Contratti senza espositore univoco | Non attribuiti per supposizione: restano fuori dai report per espositore |
| Numeri pubblici della home | La FAQ mostra gli ingressi ai varchi dell’edizione precedente letti da `GET /kpi/pubblico`: si dice “ingressi”, mai “visitatori”; senza un lotto BAD resta il messaggio riservato. Il totale conta le letture valide ai varchi (2025: 54.597), non le persone pesate per categoria di biglietto; espositori e stand sono le assegnazioni dell’anno |
| Visitatori, ingressi e biglietti | Sono quattro quantità distinte e il cruscotto le tiene separate: `visitatori_venduti` sono le persone coperte dai biglietti venduti, `ingressi_effettivi` le letture valide ai varchi, `biglietti_utilizzati` i biglietti distinti che hanno aperto un varco, `persone_da_biglietti_usati` le persone che quei biglietti coprono. Per il 2025: 54.597 ingressi e 85.494 persone coperte, perché un biglietto famiglia ne copre quattro con una lettura sola |

## KPI e integrazione con BAD

| Tema | Decisione |
| --- | --- |
| Formule | Restano di BAD; BID conserva e serve i valori con fonte, qualità e versione della formula |
| MQL | Contatto adulto, con consenso, interesse dichiarato e lead magnet richiesto. I contatti 2025 utilizzabili valgono come MQL perché il lead magnet non esisteva |
| Costo per contatto | Il KPI si chiama `costo_per_mql` |
| Picco | Massimo degli ingressi in un'ora; le persone presenti nello stesso momento si leggono nella saturazione dei padiglioni |
| Presenze dal peso | Solo per gli espositori con pacchetto premium |

## Accesso e documenti

| Tema | Decisione |
| --- | --- |
| Ingresso | Una sola pagina di accesso per tutti i ruoli: email e password, Google o Microsoft. La vista cambia dopo l'autenticazione |
| Presentazione | Si entra con email e password degli account di prova; Google e Microsoft si accendono impostando i rispettivi client id |
| Offerte | La piattaforma genera l'offerta in PDF e archivia un riepilogo alla firma; il contratto firmato resta il documento ufficiale dell'organizzazione |
| Dati personali | Email e QR non escono mai negli export e nei KPI; ogni espositore vede solo i propri contatti |
