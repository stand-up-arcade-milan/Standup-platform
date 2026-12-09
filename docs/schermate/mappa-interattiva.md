# Mappa interattiva

**Utenti:** visitatori e staff; la vista di calore direzionale è riservata alla Direzione · **Client:** React (`/mappa`); Power BI può usare gli stessi KPI · **Priorità:** RF-29 facoltativo.

## Contenuto

- Planimetria per padiglione con stand, varchi, legenda e stato dei dati.
- Ricerca espositore, evidenziazione del suo stand e indicazione del varco più vicino quando la planimetria lo consente.
- Aree affollate tramite indicatori aggregati, solo quando l'opzione è disponibile e la fonte è aggiornata.

## Azioni e API

- Caricare `GET /mappa?edizione=&includiAffollamento=` e, se necessario, `GET /espositori?q=`.
- Selezionare padiglione/stand, aprire una scheda espositore e azzerare la ricerca.
- Il percorso è una guida visuale fino allo stand, non navigazione turn-by-turn.

## Stati e limiti

- Distinguere dato non disponibile, area senza conteggi e area con conteggio pari a zero.
- Non esporre coordinate personali o tracce individuali. L'affollamento è aggregato.
- La mappa di calore per stand e padiglioni è una vista direzionale/report, con fonte e aggiornamento; non va mostrata come dato live se il contratto non lo garantisce.
- `GET /mappa` restituisce padiglioni con la proprietà `stands` e i varchi associati. La superficie proviene dal layout dell’edizione o dall’anagrafica stand; la capienza può essere `null` perché non è presente nella fonte.

## Metrica di calore disponibile

La vista direzionale usa `v_mappa_calore_stand` (migrazione V031): `scansioni_per_mq = scansioni riconciliate / superficie_mq`. Le visite sono lette da `v_bi_stand`, che preferisce le scansioni nuove alle visite storiche sovrapposte e restituisce fonti e flag di qualità. Se manca la fonte delle visite o la superficie, il valore resta `null`, non zero. Le coordinate X/Y percentuali indicate nel vecchio foglio `Formule_Metabase` non sono presenti nella planimetria attuale: la UI mostra una griglia indicativa degli stand, non una mappa in scala.
