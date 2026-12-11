#!/usr/bin/env python3
"""Crea i contenuti dell'edizione in preparazione passando dalle API, non dal database.

Avvisi, lead magnet e richieste di stand sono contenuti che l'organizzazione scrive
davvero: senza, la home non ha comunicazioni, l'operativita non ha avvisi e il back
office commerciale non ha una pipeline da mostrare. Lo script li crea con le stesse
rotte che usano le schermate, quindi passano dalle validazioni del contratto.

E ripetibile: prima di creare controlla cosa c'e gia e non duplica.

    python3 scripts/presentazione/contenuti.py --prova
    python3 scripts/presentazione/contenuti.py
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

AVVISI = [
    ("Orari di apertura", "I padiglioni 1 e 2 aprono alle 9:00, il padiglione 3 alle 10:00. "
     "La chiusura è alle 20:00, con ultimo ingresso alle 19:00.", "VISITATORI"),
    ("Come arrivare e dove parcheggiare", "La fermata della metropolitana è a cinque minuti a piedi dall'ingresso nord. "
     "I parcheggi dell'area est aprono alle 8:00 e si pagano all'uscita.", "VISITATORI"),
    ("Biglietti e code", "Il biglietto si acquista online e si mostra al varco dal telefono. "
     "Nelle prime due ore del sabato l'attesa è più lunga: chi arriva dopo le 12:00 entra più in fretta.", "VISITATORI"),
    ("Apertura dei varchi e rinforzi", "P1-NORD e P2-OVEST aprono alle 9:00, P3-EST alle 10:00. "
     "Tra le 14:00 e le 16:00 è previsto il picco in Padiglione 1: due persone in più all'accoglienza.", "STAFF"),
    ("Lettura dei biglietti al varco", "Un biglietto rifiutato è un esito da registrare, non un errore: "
     "si rilegge una volta, poi si manda la persona al banco informazioni senza farla rientrare in coda.", "STAFF"),
    ("Carico e scarico dei materiali", "Il carico è consentito fino alle 8:30 dal varco di servizio. "
     "Dopo quell'ora i mezzi vanno spostati nel parcheggio espositori.", "ESPOSITORI"),
    ("Scansioni e consenso", "Prima di registrare un contatto allo stand va chiesto il consenso alla persona. "
     "Senza consenso la scansione non va fatta: il contatto non sarebbe utilizzabile.", "ESPOSITORI"),
]

LEAD_MAGNET = [
    ("TORNEO", "Iscrizione al torneo dello stand", "EVENTO"),
    ("CODICE_SCONTO", "Codice sconto sul preordine", "PRODOTTO"),
    ("ACCESSO_BETA", "Accesso alla beta privata", "BETA_TEST"),
    ("CONTENUTO_ESCLUSIVO", "Artbook digitale in anteprima", "NEWSLETTER"),
    ("DEMO_PRIVATA", "Prova guidata con il team di sviluppo", "PRODOTTO"),
]

RICHIESTE = [
    ("Pixel Forge Studio", "Elena Rossi", "elena.rossi@example.invalid", "VIDEOGIOCHI", 24,
     "Due postazioni giocabili e uno schermo grande per il trailer."),
    ("Neon Cabinet", "Marco Bianchi", "marco.bianchi@example.invalid", "RETROGAMING", 36,
     "Sei cabinati originali, serve l'allaccio elettrico potenziato."),
    ("Sprite Edizioni", "Giulia Conti", "giulia.conti@example.invalid", "EDITORIA", 18,
     "Spazio per presentazioni con una decina di sedute."),
    ("Lega Arcade Lombardia", "Davide Neri", "davide.neri@example.invalid", "ESPORT", 48,
     "Area tornei con palco e postazioni per il pubblico."),
]


def token(segreto, ruolo):
    def pezzo(valore):
        return base64.urlsafe_b64encode(json.dumps(valore, separators=(",", ":")).encode()).decode().rstrip("=")
    adesso = int(time.time())
    testa = pezzo({"alg": "HS256", "typ": "JWT"})
    corpo = pezzo({"sub": f"contenuti-{ruolo}", "role": ruolo, "iat": adesso, "exp": adesso + 900})
    firma = hmac.new(segreto.encode(), f"{testa}.{corpo}".encode(), hashlib.sha256).digest()
    return f"{testa}.{corpo}.{base64.urlsafe_b64encode(firma).decode().rstrip('=')}"


def chiama(api, percorso, metodo="GET", corpo=None, bearer=None):
    dati = json.dumps(corpo).encode() if corpo is not None else None
    richiesta = urllib.request.Request(api + percorso, method=metodo, data=dati)
    if dati:
        richiesta.add_header("Content-Type", "application/json")
    if bearer:
        richiesta.add_header("Authorization", f"Bearer {bearer}")
    try:
        with urllib.request.urlopen(richiesta, timeout=30) as risposta:
            testo = risposta.read().decode()
            return risposta.status, (json.loads(testo) if testo else None)
    except urllib.error.HTTPError as errore:
        return errore.code, errore.read().decode(errors="replace")[:200]


def main():
    scelte = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    scelte.add_argument("--api", default=os.environ.get("ARCADE_API_URL", "http://localhost:8080/api/v1"))
    scelte.add_argument("--segreto", default=os.environ.get(
        "ARCADE_JWT_SECRET", "local-development-secret-change-me-32-bytes"))
    scelte.add_argument("--edizione", type=int, default=2026)
    scelte.add_argument("--prova", action="store_true", help="mostra senza creare")
    opzioni = scelte.parse_args()
    etichetta = "[prova] " if opzioni.prova else ""

    admin = token(opzioni.segreto, "AMMINISTRATORE")
    commerciale = token(opzioni.segreto, "COMMERCIALE")

    print("== Avvisi ==")
    for titolo, testo, pubblico in AVVISI:
        stato, esistenti = chiama(opzioni.api, f"/avvisi?pubblico={pubblico}", bearer=admin)
        gia = stato == 200 and any(v.get("titolo") == titolo for v in (esistenti or {}).get("items", []))
        if gia:
            print(f"   gia presente: {titolo}")
            continue
        print(f"{etichetta}{pubblico}: {titolo}")
        if opzioni.prova:
            continue
        stato, risposta = chiama(opzioni.api, "/avvisi", "POST", bearer=admin, corpo={
            "titolo": titolo, "testo": testo, "pubblico": pubblico, "attivo": True})
        if stato not in (200, 201):
            print(f"      errore {stato}: {risposta}")

    print("\n== Lead magnet ==")
    stato, espositori = chiama(opzioni.api, f"/espositori?edizione={opzioni.edizione}")
    elenco = [e["id"] for e in (espositori or {}).get("items", [])][:len(LEAD_MAGNET)]
    if not elenco:
        print("   nessun espositore per questa edizione, salto")
    for indice, (tipo, titolo, interesse) in enumerate(LEAD_MAGNET):
        if indice >= len(elenco):
            break
        print(f"{etichetta}{titolo} · {elenco[indice]}")
        if opzioni.prova:
            continue
        stato, risposta = chiama(opzioni.api, "/lead-magnet", "POST", bearer=admin, corpo={
            "edizione": opzioni.edizione, "idEspositore": elenco[indice],
            "tipo": tipo, "titolo": titolo, "interesse": interesse, "attivo": True})
        if stato not in (200, 201):
            print(f"      errore {stato}: {risposta}")

    print("\n== Richieste di stand ==")
    stato, presenti = chiama(opzioni.api, f"/richieste?edizione={opzioni.edizione}", bearer=commerciale)
    aziende = {v.get("azienda") for v in (presenti or {}).get("items", [])} if stato == 200 else set()
    for azienda, referente, email, categoria, metri, note in RICHIESTE:
        if azienda in aziende:
            print(f"   gia presente: {azienda}")
            continue
        print(f"{etichetta}{azienda} · {metri} m²")
        if opzioni.prova:
            continue
        stato, risposta = chiama(opzioni.api, "/richieste/espositore", "POST", corpo={
            "azienda": azienda, "referente": referente, "email": email, "categoria": categoria,
            "metriQuadriDesiderati": metri, "note": note, "consensoPrivacy": True})
        if stato not in (200, 201):
            print(f"      errore {stato}: {risposta}")

    print("\nFatto." if not opzioni.prova else "\nNessun contenuto creato.")


if __name__ == "__main__":
    main()
