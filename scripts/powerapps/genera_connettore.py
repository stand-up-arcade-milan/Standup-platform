"""Genera il connettore personalizzato Power Apps da docs/openapi.yaml.

Power Apps importa solo OpenAPI 2.0 (Swagger): lo script converte il contratto 3.0
in un file 2.0 da importare con "Nuovo connettore personalizzato > Importa un file OpenAPI".

Il token non si configura nella connessione: le azioni protette hanno il parametro
di intestazione X-Arcade-Token, a cui l'app passa "Bearer " & token ottenuto da Login.
Così il connettore funziona anche tramite gateway dati locale, che non supporta la
chiave API.

Uso:
    python scripts/powerapps/genera_connettore.py --host localhost:8080 --scheme http
"""

import argparse
import copy
import json
from pathlib import Path

import yaml

RADICE = Path(__file__).resolve().parents[2]
SORGENTE = RADICE / "docs" / "openapi.yaml"
DESTINAZIONE = RADICE / "docs" / "power-apps" / "arcade-milano.swagger.json"

METODI = ("get", "post", "put", "patch", "delete")
# Parole chiave OpenAPI 3 senza equivalente in Swagger 2.0.
SOLO_V3 = {"nullable", "writeOnly", "oneOf", "anyOf", "not", "const", "deprecated"}
CAMPI_PARAMETRO = ("type", "format", "enum", "default", "items", "minimum", "maximum",
                   "minLength", "maxLength", "pattern", "uniqueItems", "minItems", "maxItems")


def risolvi(documento, riferimento):
    nodo = documento
    for parte in riferimento.lstrip("#/").split("/"):
        nodo = nodo[parte]
    return copy.deepcopy(nodo)


def schema_v2(schema):
    """Converte uno schema 3.0 in 2.0, ricorsivamente."""
    if isinstance(schema, list):
        return [schema_v2(item) for item in schema]
    if not isinstance(schema, dict):
        return schema
    if "$ref" in schema:
        return {"$ref": schema["$ref"].replace("#/components/schemas/", "#/definitions/")}
    risultato = {}
    for chiave, valore in schema.items():
        if chiave == "nullable":
            if valore:
                risultato["x-nullable"] = True
        elif chiave in ("oneOf", "anyOf"):
            # Power Apps non gestisce le alternative: si tiene la prima.
            risultato.update(schema_v2(valore[0]))
        elif chiave in SOLO_V3:
            continue
        elif chiave == "properties":
            risultato[chiave] = {nome: schema_v2(prop) for nome, prop in valore.items()}
        elif chiave in ("items", "additionalProperties", "allOf"):
            risultato[chiave] = schema_v2(valore)
        else:
            risultato[chiave] = valore
    if risultato.get("format") == "binary":
        return {"type": "file"}
    return risultato


def parametro_v2(documento, parametro):
    if "$ref" in parametro:
        parametro = risolvi(documento, parametro["$ref"])
    schema = schema_v2(parametro.get("schema", {"type": "string"}))
    if "$ref" in schema:
        schema = schema_v2(risolvi(documento, schema["$ref"].replace("#/definitions/", "#/components/schemas/")))
    nuovo = {"name": parametro["name"], "in": parametro["in"], "required": parametro.get("required", parametro["in"] == "path")}
    if parametro.get("description"):
        nuovo["description"] = parametro["description"].strip()
    for campo in CAMPI_PARAMETRO:
        if campo in schema:
            nuovo[campo] = schema[campo]
    nuovo.setdefault("type", "string")
    if nuovo["in"] == "query" and nuovo["name"] == "categorie" and nuovo["type"] == "array":
        for campo in ("items", "uniqueItems", "minItems", "maxItems"):
            nuovo.pop(campo, None)
        nuovo["type"] = "string"
        nuovo["description"] = "Codici categoria separati da virgole."
    if nuovo["type"] == "array":
        nuovo["collectionFormat"] = "csv"
        nuovo["items"] = {k: v for k, v in nuovo.get("items", {"type": "string"}).items() if k in CAMPI_PARAMETRO}
    if nuovo["type"] == "object":
        nuovo["type"] = "string"
    return nuovo


def risposte_v2(documento, risposte):
    convertite = {}
    for codice, risposta in risposte.items():
        if "$ref" in risposta:
            risposta = risolvi(documento, risposta["$ref"])
        nuova = {"description": (risposta.get("description") or codice).strip()}
        contenuto = risposta.get("content") or {}
        for tipo, corpo in contenuto.items():
            if "schema" in corpo:
                nuova["schema"] = schema_v2(corpo["schema"])
                if tipo == "application/pdf":
                    nuova["schema"] = {"type": "file"}
                break
        convertite[str(codice)] = nuova
    return convertite


# Nomi più chiari in Power Fx dove l'operationId storico confonde.
RINOMINA = {"loginEspositore": "Login"}


def nome_azione(operation_id):
    return RINOMINA.get(operation_id, operation_id[0].upper() + operation_id[1:])


def converti(host, scheme):
    documento = yaml.safe_load(SORGENTE.read_text(encoding="utf-8"))
    swagger = {
        "swagger": "2.0",
        "info": {
            "title": "ARCADE Milano",
            "description": "Connettore della piattaforma Stand Up per ARCADE Milano: commerciale, scansioni, varchi, turni e KPI.",
            "version": documento["info"]["version"],
        },
        "host": host,
        "basePath": "/api/v1",
        "schemes": [scheme],
        "consumes": ["application/json"],
        "produces": ["application/json"],
        "paths": {},
        "definitions": {nome: schema_v2(schema) for nome, schema in documento["components"]["schemas"].items()},
        "securityDefinitions": {},
        "security": [],
        "tags": documento.get("tags", []),
    }

    for percorso, voce in documento["paths"].items():
        comuni = voce.get("parameters", [])
        swagger["paths"][percorso] = {}
        for metodo in METODI:
            if metodo not in voce:
                continue
            operazione = voce[metodo]
            parametri = [parametro_v2(documento, p) for p in comuni + operazione.get("parameters", [])]

            sicurezza = operazione.get("security")
            protetta = bool(sicurezza) and {} not in sicurezza
            facoltativa = bool(sicurezza) and {} in sicurezza
            if protetta or facoltativa:
                parametri.insert(0, {
                    "name": "X-Arcade-Token",
                    "in": "header",
                    "required": protetta,
                    "type": "string",
                    "description": "Bearer seguito dal token restituito da Login",
                    "x-ms-summary": "Token",
                })

            corpo = operazione.get("requestBody")
            if corpo:
                if "$ref" in corpo:
                    corpo = risolvi(documento, corpo["$ref"])
                contenuto = next(iter(corpo["content"].values()))
                parametri.append({
                    "name": "body",
                    "in": "body",
                    "required": corpo.get("required", False),
                    "schema": schema_v2(contenuto.get("schema", {"type": "object"})),
                })

            nuova = {
                "operationId": nome_azione(operazione["operationId"]),
                "summary": (operazione.get("summary") or operazione["operationId"]).strip()[:80],
                "description": (operazione.get("description") or operazione.get("summary") or "").strip(),
                "tags": operazione.get("tags", []),
                "parameters": parametri,
                "responses": risposte_v2(documento, operazione["responses"]),
            }
            if any("application/pdf" in (r.get("content") or {}) for r in operazione["responses"].values() if isinstance(r, dict)):
                nuova["produces"] = ["application/pdf", "application/json"]
            swagger["paths"][percorso][metodo] = nuova
    return swagger


def main():
    argomenti = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    argomenti.add_argument("--host", default="localhost:8080", help="Host e porta dell'API come li vede il gateway (predefinito localhost:8080)")
    argomenti.add_argument("--scheme", default="http", choices=("http", "https"))
    argomenti.add_argument("--output", type=Path, default=DESTINAZIONE)
    opzioni = argomenti.parse_args()

    swagger = converti(opzioni.host, opzioni.scheme)
    opzioni.output.parent.mkdir(parents=True, exist_ok=True)
    testo = json.dumps(swagger, ensure_ascii=False, indent=2) + "\n"
    opzioni.output.write_text(testo, encoding="utf-8")
    operazioni = sum(len(voce) for voce in swagger["paths"].values())
    print(f"{opzioni.output.relative_to(RADICE)}: {operazioni} azioni, {len(testo.encode('utf-8')) // 1024} KB")


if __name__ == "__main__":
    main()
