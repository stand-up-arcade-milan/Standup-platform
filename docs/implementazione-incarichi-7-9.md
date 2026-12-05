# Implementazione incarichi 7–9

Questa nota descrive le schermate aggiunte al frontend e i limiti ereditati dal contratto BID/BAD. Le formule KPI e i dati autorevoli restano responsabilità di BAD; BID conserva le letture e i metadati.

## 7. Biglietteria e accessi

- Nuova schermata `/accessi`, riservata a STAFF, DIREZIONE e AMMINISTRATORE.
- Caricamento delle edizioni e dei varchi da `GET /edizioni` e `GET /padiglioni`.
- Inserimento manuale del codice o lettura QR tramite `BarcodeDetector` quando il browser lo supporta.
- Invio a `POST /accessi`; l'esito è deciso esclusivamente dal backend.
- Visualizzazione distinta di `INGRESSO` e `INGRESSO_RIFIUTATO`, con motivi `BIGLIETTO_NON_VALIDO`, `GIA_USATO` e `GIORNO_NON_VALIDO`.
- Il client riutilizza `eventId` e timestamp se una richiesta fallisce, così il retry non crea un evento diverso. Modificare ticket, edizione o varco avvia una nuova lettura.
- Il confronto del giorno valido nel backend usa il fuso orario della fiera (`Europe/Rome`).
- L'OpenAPI dichiara sia il token dispositivo sia il token interno per questa rotta.

La vendita e l'emissione dei titoli restano esterne, come stabilito da `docs/schermate/verifica-accessi.md`: non è stato inventato un fornitore né un URL di pagamento. La pagina `/biglietteria` spiega questo confine.

## 8. Mappa interattiva

- Nuova schermata `/mappa`, con selezione dell'edizione, ricerca espositore e selezione del risultato.
- La ricerca usa `GET /espositori?q=` e mette in evidenza lo stand corrispondente nella sezione del padiglione.
- Gli stand sono distinti per stato (assegnato, libero, non disponibile); sono mostrati anche i varchi associati al padiglione.
- La vista di calore è disponibile solo a DIREZIONE e AMMINISTRATORE e usa `GET /mappa?includiAffollamento=true` con token autenticato.
- La migrazione `V031` crea `v_mappa_calore_stand`: scansioni riconciliate per m², usando `v_bi_stand` che preferisce le scansioni nuove alle visite storiche sovrapposte. La risposta conserva fonti, ultimo intervallo e flag di qualità; NULL resta distinto da zero.
- Il backend continua a restituire anche le osservazioni aggregate di saturazione KPI, ma la heatmap stand usa la metrica del foglio `Formule_Metabase`: `Sum(Scansioni) / Sum(Mq)`. Non è presentata come dato live.

La colonna `planimetria_stand.posizione` è testo e non coordinate geometriche: la schermata è una mappa interattiva dell'inventario per padiglione, non una planimetria in scala. Per una mappa spaziale precisa serve una fonte con coordinate/poligoni verificati.

## 9. Report

- Nuova schermata `/report`, riservata a DIREZIONE, AMMINISTRATORE e COMMERCIALE.
- Filtri server-side per edizione, giornata (`dal`/`al`), area/padiglione e fonte KPI su `GET /kpi/direzione`. Nel foglio storico `Formule_Metabase`, `fonte` del report ingressi indica il canale di vendita; nel contratto API corrente `fonte` è invece `KpiObservation.fonte`. La schermata usa il significato del contratto corrente e rende esplicito il filtro come “Fonte KPI”.
- Visualizzazione per codice KPI con valore, unità, periodo, dimensioni, fonte, qualità, flag, versione formula, aggiornamento e nota.
- Esportazione CSV dei dati filtrati.
- Dizionario funzionale dei KPI ripreso dai fogli `KPI_Confronto` e `Formule_Metabase`, inclusi limiti e parametri mancanti. Le descrizioni non sostituiscono le formule/versioni BAD e il frontend non ricalcola indicatori.
- I valori assenti restano assenti, non vengono convertiti in zero; nessun dato personale viene esportato.

## Verifiche manuali prima del merge

1. Avviare il progetto con la procedura del `README.md` e completare le migrazioni database. Il container PostgreSQL esegue le migrazioni solo su un volume vuoto; se `postgres_data` esiste già, verificare `v_mappa_calore_stand` e applicare V031 manualmente dopo un backup, ad esempio in PowerShell: `Get-Content -Raw database/migrations/V031__mappa_calore_scansioni_per_mq.sql | docker compose exec -T db psql -U arcade_admin -d arcade -v ON_ERROR_STOP=1`.
2. Accedere come STAFF e verificare una lettura valida, un QR inesistente, un biglietto già usato e un biglietto valido per un altro giorno.
3. Simulare una perdita di rete durante la lettura e riprovare senza cambiare ticket/varco: deve essere riutilizzato lo stesso `eventId`.
4. Aprire `/mappa`, cercare un espositore noto e verificare che lo stand selezionato corrisponda all'edizione scelta.
5. Accedere come DIREZIONE, attivare la vista di calore e verificare che fonte e qualità siano visibili. Senza osservazioni KPI, la UI deve dichiarare il dato non disponibile.
6. Aprire `/report`, provare singolarmente i quattro filtri, confrontare i risultati con le osservazioni BAD e scaricare il CSV.
7. Verificare che un ruolo non autorizzato riceva 403 dal server, non soltanto un messaggio di blocco nella UI.

## Limiti di verifica in questa consegna

Il repository fornito non contiene `.git`, credenziali, dataset operativo garantito o servizi avviati. L'installazione delle dipendenze frontend e l'esecuzione di Maven non sono state completate in questo ambiente; le nuove sorgenti TypeScript sono state sottoposte a controllo sintattico, ma il build completo, le migrazioni e i test end-to-end devono essere eseguiti nell'ambiente del gruppo.
