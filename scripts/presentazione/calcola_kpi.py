#!/usr/bin/env python3
"""Calcola gli indicatori dalle viste del database e li invia all'API come farebbe BAD.

Il cruscotto direzionale e i report non leggono le tabelle: leggono i lotti di KPI
che BAD pubblica con PUT /integrazioni/bad/kpi/{batchId}. Finché nessuno li invia,
quelle schermate restano vuote anche con il database pieno.

Questo script legge le viste già presenti nello schema, costruisce un lotto con i
codici previsti dal contratto API e lo invia. I valori vengono dai dati importati,
non sono inventati.

Esempio:
    python scripts/presentazione/calcola_kpi.py --edizione 2025
    python scripts/presentazione/calcola_kpi.py --edizione 2024 --edizione 2025
    python scripts/presentazione/calcola_kpi.py --edizione 2026 --intervallo 5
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
import uuid
from datetime import datetime, time as orario, timedelta, timezone

import psycopg

FORMULA = "1.0"
ROMA = timezone(timedelta(hours=1))

# La fonte dice da quali dati nasce il numero, non chi lo ha calcolato: il report
# permette di filtrare gli indicatori proprio su questo campo.
TORNELLI = ["TORNELLI"]
BIGLIETTERIA = ["BIGLIETTERIA"]
CONTRATTI = ["CONTRATTI"]
SCANSIONI = ["SCANSIONI_STAND"]
CONTATTI = ["SCANSIONI_STAND", "CONTATTI_STAND"]
LEAD = ["LEAD_MAGNET"]


def token_bad(segreto):
    """Token di servizio con ruolo BAD, lo stesso formato di scripts/test/make-token.mjs."""
    def pezzo(valore):
        grezzo = json.dumps(valore, separators=(",", ":")).encode()
        return base64.urlsafe_b64encode(grezzo).decode().rstrip("=")

    adesso = int(time.time())
    testa = pezzo({"alg": "HS256", "typ": "JWT"})
    corpo = pezzo({"sub": "kpi-presentazione", "role": "BAD", "iat": adesso, "exp": adesso + 3600})
    firma = hmac.new(segreto.encode(), f"{testa}.{corpo}".encode(), hashlib.sha256).digest()
    return f"{testa}.{corpo}.{base64.urlsafe_b64encode(firma).decode().rstrip('=')}"


def numero(valore):
    return None if valore is None else float(valore)


def osservazione(codice, valore, unita, fonte, dimensioni=None, nota=None, qualita="OK"):
    return {
        "codice": codice,
        "valore": round(float(valore), 4),
        "unita": unita,
        "dimensioni": dimensioni or {},
        "fonte": fonte,
        "qualita": qualita,
        "flagQualita": [],
        "stimato": False,
        "simulato": False,
        "nota": nota,
    }


def periodo(db, anno):
    """Inizio e fine della fiera, da allegare a ogni osservazione dell'edizione."""
    riga = db.execute("SELECT inizio_fiera, fine_fiera FROM arcade.edizione WHERE anno=%s", (anno,)).fetchone()
    if not riga or not riga[0] or not riga[1]:
        return None, None
    dal = datetime.combine(riga[0], orario(0, 0), ROMA)
    al = datetime.combine(riga[1], orario(23, 59, 59), ROMA)
    return dal.isoformat(), al.isoformat()


def indicatori(db, anno):
    """Costruisce le osservazioni di un'edizione leggendo le viste dello schema."""
    voci = []

    riepilogo = db.execute(
        "SELECT biglietti_venduti_persone FROM arcade.v_visitatori_riepilogo WHERE anno=%s",
        (anno,)).fetchone()
    # Il totale conta le letture valide ai varchi, la definizione di «ingressi»
    # decisa dal team (2025: 54.597): non la somma delle persone pesate per categoria.
    ingressi = numero(db.execute(
        "SELECT count(*) FROM arcade.accesso WHERE anno=%s AND esito='INGRESSO'",
        (anno,)).fetchone()[0])
    if riepilogo:
        voci.append(osservazione("visitatori_venduti", riepilogo[0], "persone", BIGLIETTERIA))
    if ingressi is not None and ingressi > 0:
        voci.append(osservazione("ingressi_effettivi", ingressi, "ingressi", TORNELLI,
                                 nota="Letture valide ai varchi dell'edizione"))

    # Tre quantità diverse, spesso confuse tra loro: i biglietti distinti che hanno
    # aperto un varco, e le persone che quei biglietti coprono (un Family ne copre
    # quattro). Il confronto con i biglietti venduti dice quanti non si sono presentati.
    usati = db.execute(
        "SELECT count(DISTINCT codice_biglietto), coalesce(sum(persone), 0) "
        "FROM arcade.accesso WHERE anno=%s AND esito='INGRESSO'", (anno,)).fetchone()
    if usati and usati[0]:
        voci.append(osservazione("biglietti_utilizzati", usati[0], "biglietti", TORNELLI,
                                 nota="Biglietti distinti che hanno generato un ingresso valido"))
        voci.append(osservazione("persone_da_biglietti_usati", usati[1], "persone", TORNELLI + BIGLIETTERIA,
                                 nota="Persone coperte dai biglietti utilizzati, secondo la categoria del biglietto"))

    capienza = numero(db.execute("SELECT sum(capienza) FROM arcade.padiglione").fetchone()[0]) or 0
    picchi = db.execute(
        "SELECT giorno, ora_picco, picco FROM arcade.v_picco_presenza_giorno WHERE anno=%s ORDER BY giorno",
        (anno,)).fetchall()
    if picchi:
        massimo = max(riga[2] for riga in picchi)
        voci.append(osservazione("picco_presenza", massimo, "persone", TORNELLI,
                                 nota="Massimo tra le giornate dell'edizione"))
        if capienza:
            voci.append(osservazione("saturazione_pct", 100 * float(massimo) / capienza, "percentuale", TORNELLI,
                                     nota=f"Su una capienza complessiva di {int(capienza)} persone"))
        for giorno, ora, picco in picchi:
            del ora
            giornata = osservazione("picco_presenza", picco, "persone", TORNELLI, {"giornata": str(giorno)})
            giornata["periodoDal"] = datetime.combine(giorno, orario(0, 0), ROMA).isoformat()
            giornata["periodoAl"] = datetime.combine(giorno, orario(23, 59, 59), ROMA).isoformat()
            voci.append(giornata)

    # Picco, saturazione e ingressi per padiglione: i tornelli dicono da quale varco
    # entra la gente e la tabella varco dice a quale padiglione appartiene il varco.
    # Gli ingressi del padiglione contano le letture valide, come il totale dell'edizione,
    # così la somma dei padiglioni torna. Il picco invece conta le persone coperte dai
    # biglietti, perché è quello che riempie il padiglione e si confronta con la capienza.
    per_padiglione = db.execute("""
        SELECT padiglione, ora_locale, persone, letture FROM (
          SELECT va.padiglione,
                 date_trunc('hour', a.letto_il AT TIME ZONE 'Europe/Rome') AS ora_locale,
                 sum(a.persone) AS persone,
                 sum(count(*)) OVER (PARTITION BY va.padiglione) AS letture,
                 row_number() OVER (PARTITION BY va.padiglione ORDER BY sum(a.persone) DESC) AS posizione
          FROM arcade.accesso a
          JOIN arcade.varco va ON va.codice = a.varco
          WHERE a.anno = %s AND a.esito = 'INGRESSO'
          GROUP BY va.padiglione, 2
        ) t WHERE posizione = 1 ORDER BY padiglione
    """, (anno,)).fetchall()
    capienze = dict(db.execute("SELECT codice, capienza FROM arcade.padiglione").fetchall())
    for padiglione, ora, picco, letture in per_padiglione:
        voci.append(osservazione("ingressi_effettivi", letture, "persone", TORNELLI,
                                 {"padiglione": padiglione},
                                 nota="Letture valide ai varchi del padiglione"))
        voci.append(osservazione("picco_presenza", picco, "persone", TORNELLI,
                                 {"padiglione": padiglione},
                                 nota=f"Ora di punta: {ora}, persone coperte dai biglietti"))
        capienza_padiglione = capienze.get(padiglione)
        if capienza_padiglione:
            voci.append(osservazione("saturazione_pct", 100 * float(picco) / float(capienza_padiglione),
                                     "percentuale", TORNELLI, {"padiglione": padiglione},
                                     nota=f"Su una capienza di {int(capienza_padiglione)} persone"))

    mq_totali = 0.0
    for padiglione, ricavo, mq, ricavo_mq in db.execute(
            "SELECT padiglione, ricavo_eur, mq_venduti, ricavo_per_mq FROM arcade.v_ricavo_per_mq "
            "WHERE anno=%s ORDER BY padiglione", (anno,)).fetchall():
        mq_totali += numero(mq) or 0
        if ricavo_mq is not None:
            voci.append(osservazione("ricavo_per_mq", ricavo_mq, "euro_per_mq", CONTRATTI, {"padiglione": padiglione}))
    totale_ricavo = db.execute(
        "SELECT sum(ricavo_eur), sum(mq_venduti) FROM arcade.v_ricavo_per_mq WHERE anno=%s", (anno,)).fetchone()
    if totale_ricavo and totale_ricavo[1]:
        voci.append(osservazione("ricavo_per_mq", float(totale_ricavo[0]) / float(totale_ricavo[1]),
                                 "euro_per_mq", CONTRATTI, nota="Tutti i padiglioni"))
        if ingressi:
            voci.append(osservazione("visitatori_per_mq", ingressi / float(totale_ricavo[1]),
                                     "persone_per_mq", TORNELLI + CONTRATTI))

    stand = db.execute(
        "SELECT codice_stand, scansioni, contatti FROM arcade.v_stand_riepilogo WHERE anno=%s "
        "ORDER BY codice_stand", (anno,)).fetchall()
    if stand:
        voci.append(osservazione("visite_stand", sum(r[1] or 0 for r in stand), "scansioni", SCANSIONI,
                                 nota="Somma di tutti gli stand"))
        voci.append(osservazione("contatti_stand", sum(r[2] or 0 for r in stand), "contatti", CONTATTI,
                                 nota="Somma di tutti gli stand"))
        for codice, scansioni, contatti in stand:
            voci.append(osservazione("visite_stand", scansioni or 0, "scansioni", SCANSIONI, {"codiceStand": codice}))
            voci.append(osservazione("contatti_stand", contatti or 0, "contatti", CONTATTI, {"codiceStand": codice}))

    for codice, cento, ferme in db.execute(
            "SELECT codice_stand, contatti_ogni_100_visite, contatti_su_persone_ferme_pct "
            "FROM arcade.v_stand_conversione WHERE anno=%s ORDER BY codice_stand", (anno,)).fetchall():
        if cento is not None:
            voci.append(osservazione("contatti_per_100_visite", cento, "contatti", CONTATTI, {"codiceStand": codice}))
        if ferme is not None:
            voci.append(osservazione("contatti_su_persone_ferme_pct", ferme, "percentuale", CONTATTI,
                                     {"codiceStand": codice}))

    mql = db.execute("SELECT codice_stand, id_espositore, mql FROM arcade.v_mql_stand WHERE anno=%s "
                     "ORDER BY codice_stand", (anno,)).fetchall()
    if mql:
        voci.append(osservazione("mql", sum(r[2] or 0 for r in mql), "contatti", CONTATTI,
                                 nota="Contatti qualificati di tutta l'edizione"))
        for codice, espositore, valore in mql:
            dimensioni = {"codiceStand": codice}
            if espositore:
                dimensioni["idEspositore"] = espositore
            voci.append(osservazione("mql", valore or 0, "contatti", CONTATTI, dimensioni))

    costo = db.execute("SELECT costo_per_mql FROM arcade.v_costo_per_mql WHERE anno=%s", (anno,)).fetchone()
    if costo and costo[0] is not None:
        voci.append(osservazione("costo_per_contatto", costo[0], "euro", CONTATTI,
                                 nota="Costi dell'edizione divisi per i contatti qualificati"))

    for interesse, persone in db.execute(
            "SELECT interesse, persone FROM arcade.v_interessi_pubblico WHERE anno=%s ORDER BY interesse",
            (anno,)).fetchall():
        voci.append(osservazione("interesse_pubblico", persone or 0, "persone", CONTATTI, {"interesse": interesse}))

    for id_lead, espositore, tipo, titolo, resa in db.execute(
            "SELECT id_lead_magnet, id_espositore, tipo, titolo, mql FROM arcade.v_lead_magnet_resa "
            "WHERE anno=%s ORDER BY id_lead_magnet", (anno,)).fetchall():
        dimensioni = {"idLeadMagnet": str(id_lead), "tipo": tipo, "titolo": titolo}
        if espositore:
            dimensioni["idEspositore"] = espositore
        voci.append(osservazione("resa_lead_magnet", resa or 0, "contatti", LEAD, dimensioni))

    dal, al = periodo(db, anno)
    if dal:
        for voce in voci:
            voce.setdefault("periodoDal", dal)
            voce.setdefault("periodoAl", al)
    return voci


def invia(api, token, anno, voci, calcolato_il):
    lotto = uuid.uuid4()
    corpo = {
        "edizione": anno,
        "calcolatoIl": calcolato_il,
        "formulaVersione": FORMULA,
        "items": [dict(voce, edizione=anno, calcolatoIl=calcolato_il, formulaVersione=FORMULA)
                  for voce in voci],
    }
    richiesta = urllib.request.Request(
        f"{api}/integrazioni/bad/kpi/{lotto}", method="PUT",
        data=json.dumps(corpo).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"})
    try:
        with urllib.request.urlopen(richiesta, timeout=60) as risposta:
            return json.load(risposta)
    except urllib.error.HTTPError as errore:
        dettaglio = errore.read().decode(errors="replace")
        raise SystemExit(f"L'API ha rifiutato il lotto ({errore.code}): {dettaglio}")


def main():
    argomenti = argparse.ArgumentParser(description=__doc__,
                                        formatter_class=argparse.RawDescriptionHelpFormatter)
    argomenti.add_argument("--dsn", default=os.environ.get(
        "DATABASE_URL", "postgresql://arcade_admin:arcade_dev_only@localhost:5432/arcade"))
    argomenti.add_argument("--api", default=os.environ.get("ARCADE_API_URL", "http://localhost:8080/api/v1"))
    argomenti.add_argument("--segreto", default=os.environ.get(
        "ARCADE_JWT_SECRET", "local-development-secret-change-me-32-bytes"))
    argomenti.add_argument("--edizione", type=int, action="append", dest="edizioni",
                           help="si può ripetere; senza, tutte le edizioni concluse")
    argomenti.add_argument("--intervallo", type=int, metavar="SECONDI",
                           help="ricalcola periodicamente e pubblica solo se cambiano gli indicatori")
    scelte = argomenti.parse_args()

    if scelte.intervallo is not None and (scelte.intervallo < 1 or not scelte.edizioni):
        argomenti.error("--intervallo richiede almeno 1 secondo e una --edizione esplicita")

    pubblicati = {}
    try:
        while True:
            with psycopg.connect(scelte.dsn) as db:
                db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
                anni = scelte.edizioni or [riga[0] for riga in db.execute(
                    "SELECT anno FROM arcade.edizione WHERE stato='CONCLUSA' ORDER BY anno").fetchall()]
                lotti = {anno: indicatori(db, anno) for anno in anni}
                calcolato_il = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

            for anno, voci in lotti.items():
                if not voci:
                    print(f"{anno}: nessun dato nelle viste, lotto non inviato", flush=True)
                    continue
                if pubblicati.get(anno) == voci:
                    continue
                esito = invia(scelte.api, token_bad(scelte.segreto), anno, voci, calcolato_il)
                print(f"{anno}: {esito['stato']}, {esito['elementiAccettati']} indicatori su {len(voci)} inviati",
                      flush=True)
                pubblicati[anno] = voci

            if scelte.intervallo is None:
                return
            time.sleep(scelte.intervallo)
    except KeyboardInterrupt:
        print("\nAggiornamento KPI terminato.")


if __name__ == "__main__":
    raise SystemExit(main())
