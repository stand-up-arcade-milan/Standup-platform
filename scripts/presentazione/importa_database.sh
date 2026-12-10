#!/usr/bin/env bash
# Carica sul proprio computer il database esportato da un altro membro del team:
# schema, dati storici delle edizioni e account di accesso.
#
#   bash scripts/presentazione/importa_database.sh arcade-presentazione.dump
#
# Attenzione: sostituisce il contenuto del database locale.
set -euo pipefail

cd "$(dirname "$0")/../.."

UTENTE="${POSTGRES_USER:-arcade_admin}"
INGRESSO="${1:-arcade-presentazione.dump}"

if [ ! -f "$INGRESSO" ]; then
  echo "File non trovato: $INGRESSO" >&2
  exit 1
fi

if ! docker compose ps --status running db | grep -q db; then
  echo "Il servizio db non e in esecuzione. Lancia prima: docker compose up -d" >&2
  exit 1
fi

echo "Carico $INGRESSO nel database locale ..."
# pg_restore segnala come errori gli oggetti che non esistevano prima della
# ricreazione: sono attesi, quindi non interrompono il caricamento.
docker compose exec -T db pg_restore -U "$UTENTE" -d arcade \
  --clean --if-exists --no-password --no-owner < "$INGRESSO" || true

echo "Verifico il contenuto ..."
docker compose exec -T db psql -U "$UTENTE" -d arcade -tAc \
  "select 'espositori: '||count(*) from espositore
   union all select 'contratti: '||count(*) from contratto
   union all select 'account interni: '||count(*) from account_interno;"

echo
echo "Ora riavvia il backend perche riapra le connessioni:"
echo "  docker compose restart backend"
