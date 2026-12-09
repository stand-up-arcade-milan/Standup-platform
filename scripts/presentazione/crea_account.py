"""Crea o aggiorna gli account di prova per la presentazione, uno per ruolo.

Le password non stanno nella repository: lo script le genera a caso a ogni esecuzione
(oppure usa PRESENTAZIONE_PASSWORD se impostata) e le stampa una volta sola, da passare al team.

Uso:
    python scripts/presentazione/crea_account.py --dsn postgresql://arcade_admin:PASSWORD@localhost:5432/arcade
"""

import argparse
import base64
import hashlib
import os
import secrets

import psycopg

ITERAZIONI = 210000
ACCOUNT_INTERNI = (
    ("staff@arcade.invalid", "STAFF"),
    ("commerciale@arcade.invalid", "COMMERCIALE"),
    ("admin@arcade.invalid", "AMMINISTRATORE"),
)
DIREZIONE = ("direzione@arcade.invalid", "Account", "Direzione")


def impronta(password):
    """Stesso formato del backend: pbkdf2$iterazioni$sale$hash, PBKDF2-HMAC-SHA256 a 256 bit."""
    sale = secrets.token_bytes(16)
    valore = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), sale, ITERAZIONI, 32)
    return f"pbkdf2${ITERAZIONI}${base64.b64encode(sale).decode()}${base64.b64encode(valore).decode()}"


def nuova_password():
    return os.environ.get("PRESENTAZIONE_PASSWORD") or secrets.token_urlsafe(12)


def main():
    argomenti = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    argomenti.add_argument("--dsn", default=os.environ.get("DATABASE_URL"), required=not os.environ.get("DATABASE_URL"))
    opzioni = argomenti.parse_args()

    credenziali = []
    with psycopg.connect(opzioni.dsn) as conn, conn.cursor() as cur:
        cur.execute("SET search_path TO arcade")
        for email, ruolo in ACCOUNT_INTERNI:
            password = nuova_password()
            cur.execute(
                """INSERT INTO account_interno (email, password_hash, ruolo, attivo) VALUES (%s, %s, %s, true)
                   ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, ruolo = EXCLUDED.ruolo, attivo = true""",
                (email, impronta(password), ruolo),
            )
            credenziali.append((ruolo, email, password))

        email, nome, cognome = DIREZIONE
        password = nuova_password()
        cur.execute("SELECT 1 FROM account_direzione WHERE lower(email) = lower(%s)", (email,))
        if cur.fetchone():
            cur.execute("UPDATE account_direzione SET password_hash = %s, attivo = true, email_verificata = true WHERE lower(email) = lower(%s)", (impronta(password), email))
        else:
            cur.execute(
                "INSERT INTO account_direzione (email, password_hash, nome, cognome, attivo, email_verificata) VALUES (%s, %s, %s, %s, true, true)",
                (email, impronta(password), nome, cognome),
            )
        credenziali.append(("DIREZIONE", email, password))

    print("Account di prova pronti (le password non vengono salvate altrove):")
    for ruolo, email, password in credenziali:
        print(f"  {ruolo:<15} {email:<34} {password}")


if __name__ == "__main__":
    main()
