# Collegare la Power App al backend

## Come funziona, in breve

- **La Power App** vive nel cloud Microsoft, non sul computer di chi la costruisce.
- **Il backend** (API e database) gira con Docker sul portatile host.
- Il cloud non vede il portatile. Il ponte è il **gateway dati locale**, un programma Microsoft installato sul portatile host.
- **Il connettore** (`arcade-milano.swagger.json`) dice a Power Apps quali azioni può chiedere al backend: login, pratiche, scansioni, varchi, KPI.

Percorso di ogni richiesta: Power App → connettore → gateway → API sul portatile → database.

## Parte 1. Sul portatile host (BID)

1. **Avvia il backend.** Nella cartella della repo: `git pull`, poi `docker compose up -d`. Controlla che http://localhost:8080/api/v1/health risponda `"status":"UP"`.
2. **Crea gli account.** `python scripts/presentazione/crea_account.py --dsn postgresql://arcade_admin:PASSWORD@localhost:5432/arcade`. Lo script stampa email e password di Staff, Commerciale, Amministratore e Direzione: passale al gruppo a parte, non per email.
3. **Installa il gateway.** Cerca "on-premises data gateway download" sul sito Microsoft e scarica la versione **standard**, non la "personal mode". Installala.
4. **Registra il gateway.** Al termine accedi con l'account della scuola (@edu-its.it), scegli "Registra un nuovo gateway", nome `StandUp`, poi una chiave di ripristino da conservare. Prima di confermare controlla che la regione sia la stessa dell'ambiente Power Apps della scuola: se è diversa, "Cambia regione".
5. **Condividi il gateway.** Su https://admin.powerplatform.microsoft.com, Dati → Gateway dati locali → `StandUp` → Gestisci utenti: aggiungi chi costruisce l'app, con il permesso di utilizzo.
6. **Durante la presentazione** il portatile resta acceso, in carica, con Docker avviato e senza sospensione.

## Parte 2. In Power Apps (chi costruisce l'app)

### Importare il connettore (una volta sola)

1. Apri https://make.powerapps.com con l'account della scuola e controlla in alto a destra di essere nell'ambiente dove c'è l'app.
2. Menu a sinistra: **Altro → Connettori personalizzati** (oppure Dati → Connettori personalizzati).
3. **+ Nuovo connettore personalizzato → Importa un file OpenAPI.** Nome `ArcadeMilano`, scegli `arcade-milano.swagger.json`, Continua.
4. Scheda **Generale**: spunta **Connetti tramite gateway dati locale**. Schema `HTTP`, host `localhost:8080`, URL di base `/api/v1`.
5. Scheda **Sicurezza**: tipo di autenticazione **Nessuna autenticazione**.
6. In alto: **Crea connettore**. Il resto (Definizione, Codice) non va toccato.

### Provare il collegamento

1. Scheda **Test → + Nuova connessione**. Scegli il gateway `StandUp`. Se chiede un tipo di autenticazione, scegli **Anonimo**.
2. Torna su Test, scegli l'azione `GetSystemHealth` e premi **Testa operazione**. Se la risposta contiene `"status": "UP"`, il collegamento funziona.

### Usarlo nell'app

1. Apri l'app in modifica → **Dati → Aggiungi dati** → cerca `ArcadeMilano` → scegli la connessione appena creata.
2. Nella schermata di accesso, due caselle di testo (`txtEmail`, `txtPassword`) e un pulsante. Nella proprietà **OnSelect** del pulsante:

   ```powerfx
   Set(gblToken, "Bearer " & ArcadeMilano.Login({ email: txtEmail.Text, password: txtPassword.Text }).accessToken);
   Navigate(scrHome)
   ```

3. In ogni azione protetta il primo argomento è `gblToken`. Per esempio, nella proprietà **Items** di una raccolta:

   ```powerfx
   ArcadeMilano.ListPratiche(gblToken, { stato: "BOZZA" }).items
   ```

4. Le azioni pubbliche non vogliono il token: `ArcadeMilano.ListEdizioni().items`.

## Quale azione per quale schermata

| Parte dell'app | Account con cui entrare | Azioni |
| --- | --- | --- |
| Back office commerciale | Commerciale | `ListRichiesteCommerciali`, `ListPratiche`, `GetPratica`, `CreatePratica`, `UpdatePratica`, `UpdateStatoPratica`, `GenerateOfferta`, `ListDocumentiPratica`, `DownloadDocumentoPratica`, `AddAcconto`, `CreateRinnovo`, `ListListino`, `ListStand`, `CreateLeadMagnet` |
| Scansione agli stand | Staff | `ListLeadMagnet`, `ListStand`, `CreateScansione` |
| Varchi e staff | Staff | `ListEdizioni`, `ListPadiglioni`, `CreateAccesso`, `ListTurni`, `GetKpiAffluenza`, `ListAvvisi` |
| Cruscotti e KPI | Direzione | `GetKpiDirezione`, `GetKpiAffluenza`, `GetKpiStand`, `GetKpiEspositore`, `GetKpiLeadMagnet`, `GetMappa` |
| Amministrazione | Amministratore | `CreateAvviso`, `UpdateAvviso`, `PutEdizione`, `UpdateParametriEdizione`, `ListAuditEvents` |

Pedane, sensori AI e peso non passano dall'app: durante la presentazione li alimenta il simulatore `scripts/dati/simula_giornata.py`.

## Se qualcosa non va

| Cosa succede | Cosa fare |
| --- | --- |
| Creando la connessione il gateway non compare | Il gateway non è stato condiviso (Parte 1, punto 5), oppure è in un'altra regione |
| Il test dà errore di connessione | Sul portatile host Docker è spento, il portatile è in sospensione o il servizio del gateway è fermo |
| Un'azione risponde 401 | Token scaduto o mancante: rifare il login |
| Un'azione risponde 403 | Account con il ruolo sbagliato per quell'azione: vedi la tabella sopra |
| Un'azione risponde 400 | Manca un campo obbligatorio o ha un valore non ammesso: nomi e valori sono in `docs/openapi.yaml` |

## Dopo la presentazione

Esportare l'app da Power Apps → **Soluzioni** → seleziona la soluzione → **Esporta**, e mettere il `.zip` nella repository in `powerplatform/`.

## Rigenerare il connettore

Se cambia il contratto API, rigenerate il connettore e sostituite il file in Power Apps
con **Aggiorna da OpenAPI**:

```bash
pip install -r scripts/powerapps/requirements.txt
python scripts/powerapps/genera_connettore.py
```
