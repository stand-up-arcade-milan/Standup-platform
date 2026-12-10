# Avviare il progetto completo su un altro computer

Su GitHub c'e il codice, non i dati. Ogni `docker compose up` crea un database
vuoto, quindi su una macchina nuova le schermate funzionano ma sono senza
contenuti e gli account di accesso non esistono. Questa guida serve a ottenere
il progetto completo, dati compresi.

Servono: Docker Desktop, Git, Python 3.

## 1. Chi ha il database completo lo esporta

```bash
bash scripts/presentazione/esporta_database.sh
```

Produce `arcade-presentazione.dump` nella cartella del progetto. Va consegnato
per vie private, non va messo nella repository, perche contiene i dati del
cliente e gli account.

## 2. Chi riceve il progetto lo avvia

```bash
git clone https://github.com/stand-up-arcade-milan/Standup-platform.git
cd Standup-platform
docker compose up -d --build
```

Il primo avvio costruisce le immagini e applica le 33 migrazioni, quindi
richiede qualche minuto. Quando il backend risponde:

```bash
curl http://localhost:8080/stato
```

## 3. Carica il database ricevuto

Copia `arcade-presentazione.dump` nella cartella del progetto, poi:

```bash
bash scripts/presentazione/importa_database.sh arcade-presentazione.dump
docker compose restart backend
```

Lo script stampa i conteggi di espositori, contratti e account: se i numeri
compaiono, il caricamento e andato a buon fine.

## 4. Verifica

Apri `http://localhost:5173` ed entra con uno degli account interni. Le
credenziali arrivano insieme al file esportato, per vie private.

Controlla in particolare:

- la home mostra le date dell'edizione e i numeri degli espositori;
- la pagina Espositori elenca gli espositori con i rispettivi stand;
- il pannello di controllo mostra i KPI delle edizioni concluse.

## In alternativa: ricreare solo gli account

Se i dati storici non servono e basta poter entrare, non c'e bisogno del file
esportato. Serve solo il file delle password condivise, descritto in
`scripts/presentazione/password.env.esempio`:

```bash
pip install "psycopg[binary]"
python scripts/presentazione/crea_account.py \
  --dsn "postgresql://arcade_admin:arcade_dev_only@localhost:5432/arcade" \
  --password-file scripts/presentazione/password.env
```

## Se qualcosa non funziona

| Sintomo | Causa | Rimedio |
| --- | --- | --- |
| Credenziali rifiutate | database vuoto, account non creati | passo 3, oppure lo script degli account |
| Schermate vuote ma accesso riuscito | database senza dati | passo 3 |
| Il backend non risponde | immagini non costruite | `docker compose up -d --build` e attendere |
| `port is already allocated` | un altro servizio occupa 5432 o 8080 | cambiare `POSTGRES_PORT` o `API_PORT` nel proprio `.env` |
| Errori di `pg_restore` sugli oggetti inesistenti | attesi al primo caricamento | si possono ignorare, contano i conteggi finali |
