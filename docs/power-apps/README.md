# Connettore Power Apps

`arcade-milano.swagger.json` è il connettore personalizzato che collega le app Power Apps al backend. Contiene le 59 operazioni del contratto API. Power Apps importa solo OpenAPI 2.0, per questo il file si genera da `docs/openapi.yaml`:

```bash
python scripts/powerapps/genera_connettore.py --host localhost:8080 --scheme http
```

Se cambia il contratto, si rigenera il file e si aggiorna il connettore.

## Importazione

1. Power Apps → **Connettori personalizzati** → **Nuovo connettore personalizzato** → **Importa un file OpenAPI**. Nome: `ArcadeMilano`.
2. **Generale**: spuntare **Connetti tramite gateway dati locale**. Host `localhost:8080`, URL di base `/api/v1`.
3. **Sicurezza**: **Nessuna autenticazione**. Il token si passa azione per azione, come spiegato sotto.
4. **Crea connettore**, poi **Test** → nuova connessione scegliendo il gateway → prova `GetSystemHealth`.

## Gateway dati locale

L'API gira con Docker Compose sul portatile che fa da host durante la presentazione, mentre Power Apps gira nel cloud Microsoft e non raggiunge un indirizzo locale. Il ponte è il gateway dati locale, installato sullo stesso portatile e collegato con l'account del tenant scolastico. Il portatile deve restare acceso, con Docker avviato, per tutta la presentazione.

## Accesso

Un solo login per tutti i ruoli. Gli account di prova si creano sul database del portatile host:

```bash
python scripts/presentazione/crea_account.py --dsn postgresql://arcade_admin:PASSWORD@localhost:5432/arcade
```

Lo script stampa email e password di Staff, Commerciale, Amministratore e Direzione.

Nell'app, al pulsante di accesso:

```powerfx
Set(
    gblToken,
    "Bearer " & ArcadeMilano.Login({ email: txtEmail.Text, password: txtPassword.Text }).accessToken
)
```

Le azioni protette chiedono il token come primo argomento:

```powerfx
ClearCollect(colPratiche, ArcadeMilano.ListPratiche(gblToken, { stato: "BOZZA" }).items)
```

Il token dura poco: se un'azione risponde 401, si rifà il login.

## Azioni per area

| Area | Ruolo | Azioni |
| --- | --- | --- |
| Back office commerciale | Commerciale | `ListRichiesteCommerciali`, `ListPratiche`, `GetPratica`, `CreatePratica`, `UpdatePratica`, `UpdateStatoPratica`, `GenerateOfferta`, `ListDocumentiPratica`, `DownloadDocumentoPratica`, `AddAcconto`, `CreateRinnovo`, `ListListino`, `ListStand`, `CreateLeadMagnet` |
| Scansione agli stand | Staff | `ListLeadMagnet`, `ListStand`, `CreateScansione` |
| Varchi e staff | Staff | `ListEdizioni`, `ListPadiglioni`, `CreateAccesso`, `ListTurni`, `GetKpiAffluenza`, `ListAvvisi` |
| Cruscotti e KPI | Direzione | `GetKpiDirezione`, `GetKpiAffluenza`, `GetKpiStand`, `GetKpiEspositore`, `GetKpiLeadMagnet`, `GetMappa` |
| Amministrazione | Amministratore | `CreateAvviso`, `UpdateAvviso`, `PutEdizione`, `UpdateParametriEdizione`, `ListAuditEvents` |

Le azioni pubbliche (`ListEdizioni`, `ListPadiglioni`, `ListEspositori`, `GetMappa`, `ListLeadMagnet`) non chiedono il token. Pedane, sensori AI e peso (`CreateConteggioPedana`, `CreateConteggioSensoreAi`, `CreateRilevazionePeso`) sono dei dispositivi e durante la presentazione li alimenta il simulatore `scripts/dati/simula_giornata.py`, non l'app.

I nomi dei campi, gli stati ammessi e gli errori sono quelli di `docs/openapi.yaml`.
