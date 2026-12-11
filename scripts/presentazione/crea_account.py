"""Crea o aggiorna gli account di prova, uno per ruolo.

Le password non stanno nella repository. Lo script le prende, in ordine, da:

1. un file di password condiviso dal team, con --password-file o ARCADE_PASSWORD_FILE:
   righe `ruolo=password`, cosi tutti ottengono gli stessi account sul proprio database;
2. la variabile PRESENTAZIONE_PASSWORD, uguale per tutti i ruoli;
3. generazione casuale, una password diversa per ruolo.

Il file va passato al team per vie private e tenuto fuori da Git: un esempio dei nomi
delle righe e in scripts/presentazione/password.env.esempio.

Uso:
    python scripts/presentazione/crea_account.py --dsn postgresql://arcade_admin:PASSWORD@localhost:5432/arcade
    python scripts/presentazione/crea_account.py --dsn ... --password-file password.env
"""

import argparse
import base64
import hashlib
import os
import pathlib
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


def leggi_password(percorso):
    """Legge un file `ruolo=password`, una riga per ruolo. Righe vuote e # sono ignorate."""
    if not percorso:
        return {}
    scelte = {}
    for riga in pathlib.Path(percorso).read_text(encoding="utf-8").splitlines():
        riga = riga.strip()
        if not riga or riga.startswith("#") or "=" not in riga:
            continue
        ruolo, password = riga.split("=", 1)
        scelte[ruolo.strip().upper()] = password.strip()
    return scelte


def nuova_password(ruolo, condivise):
    return condivise.get(ruolo) or os.environ.get("PRESENTAZIONE_PASSWORD") or secrets.token_urlsafe(12)


def main():
    argomenti = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    argomenti.add_argument("--dsn", default=os.environ.get("DATABASE_URL"), required=not os.environ.get("DATABASE_URL"))
    argomenti.add_argument("--password-file", default=os.environ.get("ARCADE_PASSWORD_FILE"),
                           help="file `ruolo=password` condiviso dal team, fuori da Git")
    opzioni = argomenti.parse_args()
    condivise = leggi_password(opzioni.password_file)
    if condivise:
        print(f"Password dal file {opzioni.password_file}: {', '.join(sorted(condivise))}")

    credenziali = []
    with psycopg.connect(opzioni.dsn) as conn, conn.cursor() as cur:
        cur.execute("SET search_path TO arcade")
        for email, ruolo in ACCOUNT_INTERNI:
            password = nuova_password(ruolo, condivise)
            cur.execute(
                """INSERT INTO account_interno (email, password_hash, ruolo, attivo) VALUES (%s, %s, %s, true)
                   ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, ruolo = EXCLUDED.ruolo, attivo = true""",
                (email, impronta(password), ruolo),
            )
            credenziali.append((ruolo, email, password))

        email, nome, cognome = DIREZIONE
        password = nuova_password("DIREZIONE", condivise)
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
