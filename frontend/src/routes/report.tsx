import { DIMENSION_LABELS, readableLabel, sourceLabel } from '../services/display-labels'
import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, query } from '../services/api'
import { RequireRole } from '../components/RequireRole'

export const Route = createFileRoute('/report')({ component: () => <RequireRole roles={['DIREZIONE', 'AMMINISTRATORE', 'COMMERCIALE']}><ReportPage /></RequireRole> })

type Edition = { anno: number }
type Pavilion = { codice: string; nome?: string }
type Kpi = { codice: string; valore: number; unita?: string; edizione: number; periodoDal?: string | null; periodoAl?: string | null; dimensioni?: Record<string, string>; calcolatoIl?: string; formulaVersione?: string; fonte?: string[]; qualita?: string; flagQualita?: string[]; stimato?: boolean; simulato?: boolean; nota?: string }

const DEFINITIONS: Array<{ code: string; name: string; meaning: string; formula: string; reference: string }> = [
  { code: 'ingressi_effettivi', name: 'Ingressi ai varchi', meaning: 'Letture valide registrate ai varchi. Una lettura vale un ingresso, qualunque sia il numero di persone che il biglietto copre: le letture rifiutate non contano.', formula: 'Conteggio delle letture con esito INGRESSO.', reference: 'KPI_Confronto · v_ingresso / Formule_Metabase · v_s09_report_ingressi' },
  { code: 'biglietti_utilizzati', name: 'Biglietti utilizzati', meaning: 'Biglietti distinti che hanno aperto un varco. Diverso dagli ingressi quando lo stesso biglietto vale per più giornate, e dai biglietti venduti quando qualcuno non si presenta.', formula: 'Conteggio dei codici biglietto distinti con esito INGRESSO.', reference: 'KPI_Confronto · v_ingresso' },
  { code: 'persone_da_biglietti_usati', name: 'Persone dai biglietti usati', meaning: 'Persone coperte dai biglietti che sono entrati, secondo la categoria del biglietto. Non è il numero di letture: un biglietto famiglia copre quattro persone con una lettura sola.', formula: 'Somma del campo Persone sulle letture con esito INGRESSO.', reference: 'KPI_Confronto · v_ingresso / v_biglietto' },
  { code: 'picco_presenza', name: 'Ingressi nell’ora di picco', meaning: 'Massimo numero di ingressi registrati in una singola ora; non equivale alle persone contemporaneamente presenti.', formula: 'Max([Ingressi]) nell’ora; evidenziare l’ora con Is Picco Edizione = true.', reference: 'KPI_Confronto · v_s02_picchi / Formule_Metabase' },
  { code: 'saturazione_pct', name: 'Saturazione massima', meaning: 'Rapporto tra ingressi cumulati del giorno e capienza. I varchi registrano entrate, non uscite: è un limite superiore, non una misura certa delle presenze simultanee.', formula: 'Ingressi cumulati del giorno / capienza × 100. Vuota se manca param_capienza.', reference: 'KPI_Confronto · Parametri / Formule_Metabase · v_s02_picchi' },
  { code: 'visitatori_venduti', name: 'Persone dai biglietti venduti', meaning: 'Persone coperte da tutti i biglietti venduti, presentati o no. Il confronto con le persone dai biglietti usati dice quanti non si sono presentati.', formula: 'Somma del campo Persone sui biglietti venduti (Family = 4).', reference: 'KPI_Confronto · v_biglietto' },
  { code: 'biglietti_venduti', name: 'Biglietti venduti', meaning: 'Numero di righe/titoli di biglietteria venduti, distinto dal numero di persone coperte.', formula: 'Conteggio dei biglietti venduti.', reference: 'KPI_Confronto · v_biglietto' },
  { code: 'ricavi_biglietteria', name: 'Ricavi biglietteria', meaning: 'Somma degli importi dei biglietti; gli omaggi valgono zero.', formula: 'Somma dei prezzi dei biglietti.', reference: 'KPI_Confronto · v_biglietto' },
  { code: 'ricavo_medio_biglietto', name: 'Ricavo medio per biglietto', meaning: 'Ricavi biglietteria divisi per biglietti venduti.', formula: 'Ricavi / biglietti venduti; per Metabase: Sum([Ricavi]) / Sum([Biglietti]).', reference: 'KPI_Confronto · v_s02_kpi_edizione / Formule_Metabase · v_s07_vendite' },
  { code: 'no_show_pct', name: 'Biglietti mai scansionati', meaning: 'Quota dei biglietti senza alcun ingresso registrato.', formula: 'Biglietti senza ingresso / biglietti venduti; Share([No Show] = true).', reference: 'KPI_Confronto · v_s07_biglietto_stato / Formule_Metabase' },
  { code: 'contratti_stand', name: 'Contratti stand', meaning: 'Numero di contratti per stand; la fonte verifica che uno stand non sia venduto due volte nella stessa edizione.', formula: 'Conteggio dei contratti.', reference: 'KPI_Confronto · v_contratto' },
  { code: 'stand_disponibili', name: 'Stand disponibili', meaning: 'Stand presenti in planimetria e attivi entro l’edizione considerata.', formula: 'Conteggio degli stand con attivo_dal ≤ edizione.', reference: 'KPI_Confronto · planimetria' },
  { code: 'stand_venduti_pct', name: 'Stand venduti', meaning: 'Percentuale degli stand disponibili coperti da un contratto.', formula: 'Contratti / stand disponibili × 100.', reference: 'KPI_Confronto · v_s02_kpi_edizione' },
  { code: 'mq_disponibili', name: 'Metri quadrati disponibili', meaning: 'Somma delle superfici degli stand disponibili nell’edizione.', formula: 'Somma dei m² degli stand con attivo_dal ≤ edizione.', reference: 'KPI_Confronto · planimetria' },
  { code: 'mq_venduti_pct', name: 'Metri quadrati venduti', meaning: 'Quota della superficie disponibile coperta da contratti.', formula: 'm² venduti / m² disponibili × 100.', reference: 'KPI_Confronto · v_s02_kpi_edizione' },
  { code: 'imponibile_stand', name: 'Imponibile stand', meaning: 'Imponibile totale dopo gli sconti, includendo area, extra e sponsor.', formula: 'Somma degli imponibili dopo sconti.', reference: 'KPI_Confronto · v_contratto' },
  { code: 'sconto_medio_pct', name: 'Sconto medio ponderato', meaning: 'Sconto complessivo ponderato sugli imponibili, non media semplice delle percentuali per contratto.', formula: '1 − imponibile / imponibile a listino.', reference: 'KPI_Confronto · v_s02_kpi_edizione / Formule_Metabase · v_s04_scheda_contratto' },
  { code: 'ricavo_per_mq', name: 'Ricavi per m²', meaning: 'Imponibile totale diviso per i metri quadrati venduti.', formula: 'Sum([Imponibile Eur]) / Sum([Mq]); i rapporti si calcolano sulle somme.', reference: 'KPI_Confronto · v_s02_kpi_edizione / Formule_Metabase · v_s04_scheda_contratto' },
  { code: 'ricavi_area_per_mq', name: 'Ricavi per m² di sola area', meaning: 'Area e maggiorazioni a listino divise per i m² venduti.', formula: 'Sum([Area Listino Eur]) / Sum([Mq]).', reference: 'KPI_Confronto · v_s04_scheda_contratto / Formule_Metabase' },
  { code: 'tasso_rinnovo', name: 'Tasso di rinnovo espositori', meaning: 'Quota degli espositori rinnovati tra quelli con esito rinnovato o non rinnovato; il dato 2024 non è disponibile nel foglio storico.', formula: 'Rinnovati / (rinnovati + non rinnovati).', reference: 'KPI_Confronto · v_s04_rinnovi' },
  { code: 'visite_stand', name: 'Scansioni agli stand', meaning: 'Somma delle scansioni agli stand; le righe fuori orario sono escluse.', formula: 'Somma scansioni per stand e ora.', reference: 'KPI_Confronto · v_visita_stand / Formule_Metabase · v_s06_visite_ora' },
  { code: 'contatti_stand', name: 'Contatti raccolti', meaning: 'Lead raccolti agli stand; il report aggregato non espone email o nominativi.', formula: 'Conteggio dei lead raccolti dagli stand.', reference: 'KPI_Confronto · v_contatto_stand' },
  { code: 'mql', name: 'Contatti utilizzabili per marketing (MQL)', meaning: 'Contatti con consenso, fascia adulta e condizioni di idoneità; per il 2026 è richiesto anche un lead magnet valido.', formula: 'Conteggio dei contatti che soddisfano i criteri di consenso e idoneità del progetto.', reference: 'KPI_Confronto · contatti utilizzabili / docs/struttura-report.md' },
  { code: 'contatti_per_100_visite', name: 'Contatti per 100 scansioni', meaning: 'Rapporto tra contatti raccolti e scansioni agli stand, normalizzato a 100 scansioni.', formula: '100 × Sum([Contatti]) / Sum([Scansioni]); non mediare rapporti già calcolati.', reference: 'KPI_Confronto · v_s06_stand_performance / Formule_Metabase · v_s05_espositore' },
  { code: 'costo_per_contatto', name: 'Costo per contatto', meaning: 'Costo totale dell’edizione diviso per i contatti raccolti. Resta non disponibile finché non vengono inseriti i costi.', formula: 'Sum([Costo Totale]) / Sum([Contatti]).', reference: 'KPI_Confronto · Parametri / Formule_Metabase · v_s02_kpi_edizione' },
  { code: 'resa_lead_magnet', name: 'Resa lead magnet', meaning: 'Indicatore di resa dei lead magnet, ricevuto già calcolato.', formula: 'Versione della formula e metadati restituiti dall’API.', reference: 'docs/struttura-report.md' },
  { code: 'interesse_pubblico', name: 'Interesse del pubblico', meaning: 'Conteggi aggregati per interesse, mai dati individuali.', formula: 'Aggregazione per categoria di interesse.', reference: 'docs/struttura-report.md' },
]

const LABELS: Record<string, string> = Object.fromEntries(DEFINITIONS.map((item) => [item.code, item.name]))

function formatValue(item: Kpi) {
  const number = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 }).format(item.valore)
  if (item.unita === '%' || item.unita === 'percentuale' || item.codice.endsWith('_pct')) return `${number}%`
  if (['EUR', '€', 'euro'].includes(item.unita ?? '')) return `€ ${number}`
  if (item.unita === 'euro_per_mq') return `${number} €/m²`
  if (item.unita === 'persone_per_mq') return `${number} persone/m²`
  const singular: Record<string, string> = { biglietti: 'biglietto', contatti: 'contatto', ingressi: 'ingresso', persone: 'persona', scansioni: 'scansione' }
  const unit = item.valore === 1 ? singular[item.unita ?? ''] ?? item.unita : item.unita
  return unit ? `${number} ${unit}` : number
}

function ReportPage() {
  const [editions, setEditions] = useState<Edition[]>([])
  const [pavilions, setPavilions] = useState<Pavilion[]>([])
  const [edition, setEdition] = useState('')
  const [day, setDay] = useState('')
  const [area, setArea] = useState('')
  const [source, setSource] = useState('')
  const [items, setItems] = useState<Kpi[]>([])
  const [availableSources, setAvailableSources] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [loadedAt, setLoadedAt] = useState('')

  useEffect(() => {
    Promise.all([api<{ items: Edition[] }>('/edizioni'), api<{ items: Pavilion[] }>('/padiglioni')]).then(([e, p]) => {
      setEditions(e.items ?? [])
      setEdition(String(e.items?.[0]?.anno ?? new Date().getFullYear()))
      setPavilions(p.items ?? [])
    }).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Filtri non disponibili.'))
  }, [])

  const load = useCallback(async () => {
    if (!edition) return
    setLoading(true); setError('')
    try {
      const params = query({ edizione: Number(edition), dal: day || undefined, al: day || undefined, padiglione: area || undefined, fonte: source || undefined })
      const response = await api<{ items: Kpi[] }>(`/kpi/direzione${params}`, {}, 'exhibitor')
      setItems(response.items ?? [])
      setAvailableSources((current) => Array.from(new Set([...current, ...(response.items ?? []).flatMap((item) => item.fonte ?? [])])).sort())
      setLoadedAt(new Date().toISOString())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Report non disponibile.')
      setItems([])
    } finally { setLoading(false) }
  }, [edition, day, area, source])

  useEffect(() => { if (edition) void load() }, [load, edition])

  const grouped = useMemo(() => {
    const groups = new Map<string, Kpi[]>()
    for (const item of items) groups.set(item.codice, [...(groups.get(item.codice) ?? []), item])
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b))
  }, [items])

  function reset() { setDay(''); setArea(''); setSource('') }
  function exportCsv() {
    const rows = [['KPI', 'Codice', 'Valore', 'Unità', 'Edizione', 'Periodo dal', 'Periodo al', 'Area', 'Fonte', 'Qualità', 'Formula', 'Calcolato il', 'Flag', 'Nota']]
    for (const item of items) rows.push([LABELS[item.codice] ?? item.codice, item.codice, String(item.valore), item.unita ?? '', String(item.edizione), item.periodoDal ?? '', item.periodoAl ?? '', item.dimensioni?.padiglione ?? item.dimensioni?.area ?? '', (item.fonte ?? []).join('|'), item.qualita ?? '', item.formulaVersione ?? '', item.calcolatoIl ?? '', (item.flagQualita ?? []).join('|'), item.nota ?? ''])
    const csv = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(';')).join('\r\n')
    const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `report-${edition}${day ? `-${day}` : ''}.csv`; link.click(); URL.revokeObjectURL(url)
  }

  return <section className="report-page">
    <div className="page-heading"><div><p className="eyebrow">DIREZIONE · 09</p><h2>Report e indicatori</h2><p className="intro">Indicatori ufficiali dell’edizione. I filtri agiscono sui valori ricevuti, le formule non vengono ricalcolate qui.</p></div><div className="action-row"><button className="button button--outline" onClick={() => void load()} disabled={loading}>Aggiorna</button><button className="button button--lime" onClick={exportCsv} disabled={!items.length}>Esporta CSV</button></div></div>
    <section className="panel report-filters"><div className="panel-heading"><div><p className="eyebrow">FILTRI</p><h3>Ambito del report</h3></div></div>
      <div className="report-filter-grid">
        <label>Edizione<select value={edition} onChange={(e) => { setEdition(e.target.value); setAvailableSources([]); setSource('') }}>{editions.map((item) => <option key={item.anno} value={item.anno}>{item.anno}</option>)}</select></label>
        <label>Giornata<input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
        <label>Area / padiglione<select value={area} onChange={(e) => setArea(e.target.value)}><option value="">Tutte le aree</option>{pavilions.map((item) => <option key={item.codice} value={item.codice}>{item.nome ?? item.codice}</option>)}</select></label>
        <label>Fonte dei dati<select value={source} onChange={(e) => setSource(e.target.value)}><option value="">Tutte le fonti</option>{availableSources.map((item) => <option key={item} value={item}>{sourceLabel(item)}</option>)}</select></label>
      </div>
      <div className="report-filter-actions"><button className="button button--dark" type="button" onClick={reset}>Azzera filtri</button><span className="form-note">I filtri vengono applicati dal server alle osservazioni KPI.</span></div>
    </section>
    {error && <p className="alert alert--error" role="alert">{error}</p>}
    <div className="report-summary"><strong>{items.length}</strong><span>osservazioni KPI</span><span>{loading ? 'Caricamento…' : loadedAt ? `Dati letti il ${new Date(loadedAt).toLocaleString('it-IT')}` : 'In attesa dei dati'}</span></div>
    {loading ? <div className="panel quiet-state">Caricamento report…</div> : !items.length ? <div className="panel quiet-state">Nessuna osservazione per i filtri selezionati. Un dato assente resta vuoto, non viene trasformato in zero.</div> : <div className="report-results">{grouped.map(([code, rows]) => <section className="panel report-kpi" key={code}><div className="report-kpi-heading"><div><h3>{LABELS[code] ?? readableLabel(code)}</h3></div><strong>{rows.length === 1 ? formatValue(rows[0]) : `${rows.length} osservazioni`}</strong></div>
      <div className="report-observations">{rows.map((item, index) => <article key={`${item.codice}-${item.periodoDal ?? ''}-${index}`}><div><strong>{formatValue(item)}</strong><span>{item.periodoDal ? new Date(item.periodoDal).toLocaleString('it-IT') : 'Periodo non specificato'}{item.periodoAl ? ` – ${new Date(item.periodoAl).toLocaleString('it-IT')}` : ''}</span></div><div className="report-meta"><span>Fonte: {(item.fonte ?? []).map(sourceLabel).join(', ') || 'Non dichiarata'}</span><span>Qualità: {item.qualita ? readableLabel(item.qualita) : 'Non dichiarata'}{item.stimato ? ' · STIMATO' : ''}{item.simulato ? ' · SIMULATO' : ''}</span><span>Formula: {item.formulaVersione ?? '—'}</span>{item.dimensioni && Object.keys(item.dimensioni).length > 0 && <span>Ambito: {Object.entries(item.dimensioni).map(([k, v]) => `${DIMENSION_LABELS[k] ?? readableLabel(k)}: ${v}`).join(' · ')}</span>}{item.flagQualita?.length ? <span>Segnalazioni: {item.flagQualita.map(readableLabel).join(', ')}</span> : null}{item.nota && <span>Nota: {item.nota}</span>}</div></article>)}</div></section>)}</div>}
    <section className="panel report-definitions"><div className="panel-heading"><div><p className="eyebrow">DIZIONARIO KPI</p><h3>Definizioni e responsabilità di calcolo</h3></div></div><p className="form-note">Le definizioni sono riferimenti funzionali. Per il dato operativo fanno fede la versione della formula e i metadati dell’osservazione ricevuta.</p>
      <div className="definition-list">{DEFINITIONS.map((item) => <article key={item.code}><div><strong>{item.name}</strong></div><p>{item.meaning}<br /><strong>Formula:</strong> {item.formula}</p><span>{item.reference}</span></article>)}</div>
      <p className="form-note">Regole di lettura: null significa dato non disponibile, non zero. Le letture rifiutate non sono ingressi. I confronti tra edizioni richiedono copertura e definizioni compatibili. I report aggregati non espongono email, QR o identificativi individuali.</p>
      <p className="form-note">Il picco è il massimo degli ingressi in un’ora, come nel foglio KPI_Confronto approvato; la saturazione dei padiglioni resta una stima legata alla capienza. Il filtro “Fonte KPI” indica da dove arriva la misura, non il canale di vendita dei biglietti.</p>
    </section>
  </section>
}
