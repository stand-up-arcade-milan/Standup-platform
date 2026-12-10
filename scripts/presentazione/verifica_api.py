#!/usr/bin/env python3
"""Verifica che il backend acceso risponda come promette il contratto, senza scrivere nulla.

Chiama in sola lettura le operazioni di ogni ruolo e controlla due cose: che un ruolo
autorizzato riceva 200, e che un ruolo non autorizzato riceva 403. Nessuna richiesta
modifica il database, quindi si puo lanciare anche sul portatile della presentazione.

Esempio:
    python scripts/presentazione/verifica_api.py --edizione 2025
"""

import argparse
import base64
import hashlib
import hmac
import json
import os
import time
import urllib.error
import urllib.request

RUOLI = ["STAFF", "COMMERCIALE", "DIREZIONE", "AMMINISTRATORE", "ESPOSITORE", "BAD", "DEVICE"]

# percorso, chi deve passare; None al posto dell'elenco significa aperto a tutti
PROVE = [
    ("/health", None),
    ("/edizioni", None),
    ("/padiglioni", None),
    ("/espositori", None),
    ("/espositori/categorie", None),
    ("/lead-magnet", None),
    ("/avvisi?pubblico=VISITATORI", None),
    ("/kpi/pubblico?edizione={anno}", None),
    ("/mappa?edizione={anno}", None),
    ("/mappa?edizione={anno}&includiAffollamento=true", ["DIREZIONE", "AMMINISTRATORE"]),
    ("/stand?edizione={anno}", ["COMMERCIALE", "STAFF", "AMMINISTRATORE", "ESPOSITORE"]),
    ("/listino?edizione={anno}", ["COMMERCIALE", "AMMINISTRATORE"]),
    ("/richieste?edizione={anno}", ["COMMERCIALE", "AMMINISTRATORE"]),
    ("/pratiche?edizione={anno}", ["COMMERCIALE", "AMMINISTRATORE"]),
    ("/avvisi?pubblico=STAFF", ["STAFF", "AMMINISTRATORE"]),
    ("/avvisi?pubblico=ESPOSITORI", ["ESPOSITORE"]),
    ("/turni?edizione={anno}", ["STAFF", "DIREZIONE", "AMMINISTRATORE"]),
    ("/kpi/direzione?edizione={anno}", ["DIREZIONE", "COMMERCIALE", "AMMINISTRATORE"]),
    ("/kpi/affluenza?edizione={anno}", ["DIREZIONE", "COMMERCIALE", "STAFF", "AMMINISTRATORE"]),
    ("/kpi/lead-magnet?edizione={anno}", ["DIREZIONE", "COMMERCIALE", "AMMINISTRATORE"]),
    ("/bi/dati/accessi?edizione={anno}", ["BAD"]),
    ("/bi/dati/vendite?edizione={anno}", ["BAD"]),
    ("/bi/dati/qualita?edizione={anno}", ["BAD"]),
    ("/admin/audit?edizione={anno}", ["AMMINISTRATORE"]),
]


def token(segreto, ruolo):
    def pezzo(valore):
        return base64.urlsafe_b64encode(json.dumps(valore, separators=(",", ":")).encode()).decode().rstrip("=")
    adesso = int(time.time())
    testa = pezzo({"alg": "HS256", "typ": "JWT"})
    dati = {"sub": f"verifica-{ruolo}", "role": ruolo, "iat": adesso, "exp": adesso + 600}
    # un token espositore senza identificativo viene rifiutato, ed e giusto cosi
    if ruolo == "ESPOSITORE":
        dati["idEspositore"] = os.environ.get("ARCADE_ID_ESPOSITORE", "EXP-VERIFICA")
    corpo = pezzo(dati)
    firma = hmac.new(segreto.encode(), f"{testa}.{corpo}".encode(), hashlib.sha256).digest()
    return f"{testa}.{corpo}.{base64.urlsafe_b64encode(firma).decode().rstrip('=')}"


def chiama(api, percorso, bearer):
    richiesta = urllib.request.Request(api + percorso, method="GET")
    if bearer:
        richiesta.add_header("Authorization", f"Bearer {bearer}")
    try:
        with urllib.request.urlopen(richiesta, timeout=20) as risposta:
            return risposta.status, json.load(risposta)
    except urllib.error.HTTPError as errore:
        return errore.code, None
    except Exception as errore:                                   # rete, server spento
        return 0, str(errore)


def main():
    argomenti = argparse.ArgumentParser(description=__doc__,
                                        formatter_class=argparse.RawDescriptionHelpFormatter)
    argomenti.add_argument("--api", default=os.environ.get("ARCADE_API_URL", "http://localhost:8080/api/v1"))
    argomenti.add_argument("--segreto", default=os.environ.get(
        "ARCADE_JWT_SECRET", "local-development-secret-change-me-32-bytes"))
    argomenti.add_argument("--edizione", type=int, default=2025)
    scelte = argomenti.parse_args()

    gettoni = {ruolo: token(scelte.segreto, ruolo) for ruolo in RUOLI}
    errori, vuoti = [], []

    print(f"Backend: {scelte.api} · edizione {scelte.edizione}\n")
    for modello, ammessi in PROVE:
        percorso = modello.format(anno=scelte.edizione)
        esiti = []
        for ruolo in RUOLI:
            atteso = 200 if ammessi is None or ruolo in ammessi else 403
            stato, corpo = chiama(scelte.api, percorso, gettoni[ruolo])
            if stato != atteso:
                errori.append(f"{percorso} · {ruolo}: atteso {atteso}, ricevuto {stato}")
                esiti.append(f"{ruolo}:{stato}!")
            else:
                esiti.append(f"{ruolo}:{stato}")
            # un elenco vuoto non e un errore, ma va saputo prima della presentazione
            if stato == 200 and isinstance(corpo, dict) and corpo.get("items") == []:
                vuoti.append(f"{percorso} ({ruolo})")
        # anche senza token: deve passare solo cio che il contratto dichiara pubblico
        stato, _ = chiama(scelte.api, percorso, None)
        if ammessi is None and stato != 200:
            errori.append(f"{percorso} senza token: atteso 200, ricevuto {stato}")
        if ammessi is not None and stato not in (401, 403):
            errori.append(f"{percorso} senza token: doveva essere rifiutato, ricevuto {stato}")
        print(f"  {'OK ' if not any('!' in e for e in esiti) else 'KO '} {percorso}")

    print()
    if vuoti:
        print(f"Risposte vuote ({len(set(vuoti))} percorsi): nessun dato per questa edizione")
        for voce in sorted(set(v.split(' (')[0] for v in vuoti)):
            print("   ", voce)
        print()
    if errori:
        print(f"PROBLEMI ({len(errori)}):")
        for voce in errori:
            print("   ", voce)
        return 1
    print("Nessun problema: autorizzazioni e risposte come da contratto.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
