#!/usr/bin/env bash
# Esporta tutto il contenuto del database (schema, dati storici, account) in un
# unico file, per poterlo consegnare a un altro computer del team.
#
#   bash scripts/presentazione/esporta_database.sh
#
# Produce ./arcade-presentazione.dump nella cartella del progetto.
set -euo pipefail

cd "$(dirname "$0")/../.."

UTENTE="${POSTGRES_USER:-arcade_admin}"
USCITA="${1:-arcade-presentazione.dump}"

if ! docker compose ps --status running db | grep -q db; then
  echo "Il servizio db non e in esecuzione. Lancia prima: docker compose up -d" >&2
  exit 1
fi

echo "Esporto il database in $USCITA ..."
docker compose exec -T db pg_dump -U "$UTENTE" -d arcade \
  --format=custom --clean --if-exists --no-password > "$USCITA"

echo "Fatto: $USCITA ($(du -h "$USCITA" | cut -f1))"
echo "Consegnalo al collega insieme alle istruzioni in docs/avvio-su-altra-macchina.md"
