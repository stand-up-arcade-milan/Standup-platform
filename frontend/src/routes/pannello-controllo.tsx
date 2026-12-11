import { readableLabel } from '../services/display-labels'
import { createFileRoute } from '@tanstack/react-router'
import { useState, useEffect, useCallback } from 'react'
import { KpiCard, FilterBar, ChartContainer } from '../components'
import { RequireRole } from '../components/RequireRole'
import { fetchEdizioneIniziale, fetchEdizioni, fetchKpi, fetchAffluenza, fetchKpiItems, totaliEdizione } from '../services/dashboard'
import type { KpiData, KpiObservation, ChartData } from '../types/dashboard'
import {
  FaUsers,
  FaTicket,
  FaChartLine,
  FaPercent,
  FaMoneyBill,
  FaRotate,
  FaFileCsv,
  FaFilePdf,
  FaRotateLeft,
  FaGear,
} from 'react-icons/fa6'

const allowedRoles = ['DIREZIONE', 'AMMINISTRATORE']

export const Route = createFileRoute('/pannello-controllo')({
  component: () => (
    <RequireRole roles={allowedRoles}>
      <PannelloControlloPage />
    </RequireRole>
  ),
  loader: async () => {
    const [edizioni, edizioneIniziale] = await Promise.all([fetchEdizioni(), fetchEdizioneIniziale()])
    return { edizioni, edizioneIniziale }
  },
})

/** Formatta il valore di un indicatore insieme alla sua unità di misura. */
/** Le unità arrivano come codici: qui diventano leggibili. */
const unitaLeggibili: Record<string, string> = {
  percentuale: '%',
  euro: '€',
  euro_per_mq: '€/m²',
  persone_per_mq: 'persone/m²',
}

function formatKpi(observation: KpiObservation | null): string {
  if (!observation) return '—'
  const value = observation.valore.toLocaleString('it-IT', { maximumFractionDigits: 2 })
  if (!observation.unita) return value
  const singular: Record<string, string> = { persone: 'persona', ingressi: 'ingresso', biglietti: 'biglietto', contatti: 'contatto', scansioni: 'scansione' }
  const unita = (observation.valore === 1 ? singular[observation.unita] : undefined)
    ?? unitaLeggibili[observation.unita] ?? observation.unita
  return unita === '%' || unita === '€' ? `${value}${unita}` : `${value} ${unita}`
}

/**
 * All'apertura nessun intervallo: si guarda tutta l'edizione scelta. Un intervallo
 * di default sugli ultimi giorni escluderebbe le edizioni passate, che hanno il
 * periodo della loro fiera.
 */
function defaultRange() {
  return { from: '', to: '' }
}

function PannelloControlloPage() {
  const { edizioni, edizioneIniziale } = Route.useLoaderData()
  const [selectedEdizione, setSelectedEdizione] = useState<number>(edizioneIniziale ?? edizioni[0] ?? 2026)
  const [dateRange, setDateRange] = useState(defaultRange)
  const [kpi, setKpi] = useState<KpiData | null>(null)
  const [affluenza, setAffluenza] = useState<ChartData | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [showSettings, setShowSettings] = useState<boolean>(false)

  const loadData = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const [kpiData, affluenzaData] = await Promise.all([
        fetchKpi(selectedEdizione, dateRange.from, dateRange.to),
        fetchAffluenza(selectedEdizione, dateRange.from, dateRange.to),
      ])
      setKpi(kpiData)
      setAffluenza(affluenzaData)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore nel caricamento dei dati')
    } finally {
      setLoading(false)
    }
  }, [selectedEdizione, dateRange.from, dateRange.to])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Card degli indicatori direzionali, allineate ai codici KPI del contratto API.
  const cards = [
    // Tre quantità diverse, tenute separate di proposito: le persone coperte dai
    // biglietti venduti, le letture valide ai varchi e i biglietti che le hanno generate.
    { title: 'Persone dai biglietti venduti', observation: kpi?.visitatoriVenduti ?? null, icon: <FaUsers />, color: 'lime' as const },
    { title: 'Ingressi ai varchi', observation: kpi?.ingressiEffettivi ?? null, icon: <FaTicket />, color: 'teal' as const },
    { title: 'Biglietti utilizzati', observation: kpi?.bigliettiUtilizzati ?? null, icon: <FaTicket />, color: 'teal' as const },
    { title: 'Persone dai biglietti usati', observation: kpi?.personeDaBigliettiUsati ?? null, icon: <FaUsers />, color: 'lime' as const },
    { title: 'Picco di presenza', observation: kpi?.piccoPresenza ?? null, icon: <FaChartLine />, color: 'brick' as const },
    { title: 'Saturazione', observation: kpi?.saturazionePct ?? null, icon: <FaPercent />, color: 'teal' as const },
    { title: 'Ricavo per m²', observation: kpi?.ricavoPerMq ?? null, icon: <FaMoneyBill />, color: 'lime' as const },
  ]

  const handleResetFiltri = () => {
    setSelectedEdizione(edizioneIniziale ?? edizioni[0] ?? 2026)
    setDateRange(defaultRange())
  }

  const handleExportCSV = () => {
    if (!kpi) return
    const rows = [
      ['Metrica', 'Valore', 'Unità'],
      ['Edizione', String(selectedEdizione), ''],
      ['Periodo', `${dateRange.from} - ${dateRange.to}`, ''],
      ['', '', ''],
      ...cards.map((card) => [
        card.title,
        card.observation ? String(card.observation.valore) : '',
        card.observation?.unita ?? '',
      ]),
    ]
    const csvContent = rows.map((row) => row.join(',')).join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `kpi-arcade-${selectedEdizione}-${dateRange.from}-${dateRange.to}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  // Soluzione semplice: delega la stampa al browser (nessuna libreria aggiuntiva).
  const handleExportPDF = () => {
    window.print()
  }

  if (loading) {
    return (
      <div className="pannello-controllo">
        <h1>Pannello di Controllo</h1>
        <p className="quiet-state" role="status">Caricamento dati…</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="pannello-controllo">
        <h1>Pannello di Controllo</h1>
        <div className="alert alert--error">{error}</div>
        <button onClick={loadData} className="button button--lime">Riprova</button>
      </div>
    )
  }

  if (!kpi || !affluenza) {
    return (
      <div className="pannello-controllo">
        <h1>Pannello di Controllo</h1>
        <p className="quiet-state">Nessun dato disponibile</p>
      </div>
    )
  }

  return (
    <div className="pannello-controllo">
      <div className="page-heading">
        <div>
          <p className="eyebrow">DIREZIONE · ARCADE {selectedEdizione}</p>
          <h2>Pannello di Controllo</h2>
        </div>
        <div className="action-row">
          <button onClick={loadData} className="button button--lime" disabled={loading} title="Ricarica i dati">
            <FaRotate /> Aggiorna
          </button>
          <button onClick={handleExportCSV} className="button button--dark" title="Esporta in CSV">
            <FaFileCsv /> CSV
          </button>
          <button onClick={handleExportPDF} className="button button--dark" title="Esporta in PDF">
            <FaFilePdf /> PDF
          </button>
          <button onClick={handleResetFiltri} className="button button--dark" title="Resetta filtri">
            <FaRotateLeft /> Reset
          </button>
          <button onClick={() => setShowSettings(!showSettings)} className="button button--dark" title="Impostazioni">
            <FaGear /> Impostazioni
          </button>
        </div>
      </div>

      {/* Modal Impostazioni */}
      {showSettings && (
        <div className="modal-overlay" onClick={() => setShowSettings(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Impostazioni Visualizzazione</h2>
            <div className="modal-body">
              <p>Personalizza la visualizzazione del pannello di controllo.</p>
              <div className="form-group">
                <label>
                  <input type="checkbox" defaultChecked /> Mostra KPI
                </label>
              </div>
              <div className="form-group">
                <label>
                  <input type="checkbox" defaultChecked /> Mostra Grafici
                </label>
              </div>
            </div>
            <div className="modal-footer">
              <button className="button" onClick={() => setShowSettings(false)}>
                Chiudi
              </button>
              <button className="button button--lime" onClick={() => setShowSettings(false)}>
                Salva
              </button>
            </div>
          </div>
        </div>
      )}

      <FilterBar
        edizioni={edizioni}
        selectedEdizione={selectedEdizione}
        from={dateRange.from}
        to={dateRange.to}
        onEdizioneChange={setSelectedEdizione}
        onDateRangeChange={(from, to) => setDateRange({ from, to })}
      />

      <div className="metric-grid" aria-label="Indicatori direzionali">
        {cards.map((card) => (
          <KpiCard
            key={card.title}
            title={card.title}
            value={formatKpi(card.observation)}
            icon={card.icon}
            color={card.color}
          />
        ))}
      </div>

      <div className="charts-grid">
        <ChartContainer type="line" data={affluenza} title="Andamento affluenza" height={350} />
      </div>

      <ConfrontoEdizioni edizioni={edizioni} edizioneCorrente={selectedEdizione} />
      <QualitaDati edizione={selectedEdizione} />
    </div>
  )
}

/** Etichette leggibili per i codici KPI del contratto API. */
const etichetteKpi: Record<string, string> = {
  visitatori_venduti: 'Persone dai biglietti venduti',
  ingressi_effettivi: 'Ingressi ai varchi',
  ingressi_totale: 'Ingressi ai varchi',
  biglietti_venduti: 'Biglietti venduti',
  biglietti_utilizzati: 'Biglietti utilizzati',
  persone_da_biglietti_usati: 'Persone dai biglietti usati',
  picco_presenza: 'Picco di presenza',
  saturazione_pct: 'Saturazione',
  visitatori_per_m2: 'Visitatori per m²',
  ricavi_per_m2: 'Ricavi per m²',
  ricavo_per_mq: 'Ricavi per m²',
  ricavi_biglietteria: 'Ricavi biglietteria',
  ricavo_medio_biglietto: 'Ricavo medio per biglietto',
  no_show_pct: 'Biglietti non utilizzati',
  stand_venduti_pct: 'Stand venduti',
  mq_venduti_pct: 'm² venduti',
  sconto_medio_pct: 'Sconto medio',
  visite_stand: 'Scansioni agli stand',
  contatti_stand: 'Contatti agli stand',
  contatti_per_100_visite: 'Contatti per 100 scansioni',
  mql: 'Contatti raccolti (MQL)',
  contatti: 'Contatti raccolti',
  contatti_per_100_scansioni: 'Contatti per 100 scansioni',
  costo_per_contatto: 'Costo per contatto',
  costo_per_mql: 'Costo per contatto',
  resa_lead_magnet: 'Resa lead magnet',
  interesse_pubblico: 'Interesse pubblico',
}

function etichettaKpi(codice: string): string {
  return etichetteKpi[codice] ?? readableLabel(codice)
}

function formatValore(item: KpiObservation): string {
  const value = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 }).format(item.valore)
  if (item.unita === '%' || item.codice.endsWith('_pct')) return `${value}%`
  if (item.unita === 'EUR' || item.unita === '€') return `€ ${value}`
  return value
}

function qualityTag(item?: KpiObservation): string {
  if (!item) return '-'
  if (item.simulato) return 'Simulato'
  if (item.stimato) return 'Stimato'
  return readableLabel(item.qualita)
}

/** Stesso indicatore affiancato tra le edizioni: assenza = vuoto, mai zero. */
function ConfrontoEdizioni({ edizioni, edizioneCorrente }: { edizioni: number[]; edizioneCorrente: number }) {
  const [batches, setBatches] = useState<Record<number, KpiObservation[]>>({})
  const [message, setMessage] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.allSettled(edizioni.map((anno) => fetchKpiItems(anno)))
      .then((results) => {
        if (cancelled) return
        const next: Record<number, KpiObservation[]> = {}
        results.forEach((result, index) => {
          next[edizioni[index]] = result.status === 'fulfilled' ? result.value : []
        })
        setBatches(next)
        setMessage('')
      })
    return () => { cancelled = true }
  }, [edizioni])

  const totalsByYear = new Map(edizioni.map((anno) => [anno, totaliEdizione(batches[anno] ?? [])]))
  const codes = Array.from(new Set(Array.from(totalsByYear.values()).flatMap((totals) => Array.from(totals.keys())))).sort()
  return (
    <section className="panel">
      <div className="panel-heading">
        <div><p className="eyebrow">CONFRONTO TRA EDIZIONI</p><h3>Stesso indicatore, edizioni a fianco</h3></div>
      </div>
      {codes.length === 0
        ? <p className="quiet-state">Nessun lotto di indicatori disponibile per il confronto tra edizioni.</p>
        : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Indicatore</th>
                  {edizioni.map((anno) => <th key={anno}>{anno}{anno === edizioneCorrente ? ' · corrente' : ''}</th>)}
                  <th>Qualità</th>
                </tr>
              </thead>
              <tbody>
                {codes.map((code) => (
                  <tr key={code}>
                    <td>{etichettaKpi(code)}</td>
                    {edizioni.map((anno) => {
                      const item = totalsByYear.get(anno)?.get(code)
                      return <td key={anno}>{item ? formatValore(item) : <span className="muted">Non disponibile</span>}</td>
                    })}
                    <td><span className="quality-tag">{qualityTag(totalsByYear.get(edizioneCorrente)?.get(code))}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      <p className="form-note">Le percentuali si confrontano in punti percentuali, i valori in variazione relativa. Un'edizione senza lotto resta vuota, non a zero.</p>
      {message && <p className="alert alert--error" role="alert">{message}</p>}
    </section>
  )
}

/** Come leggere i numeri: qualità, stime, simulazioni e ultimo aggiornamento. */
function QualitaDati({ edizione }: { edizione: number }) {
  const [items, setItems] = useState<KpiObservation[]>([])
  const [message, setMessage] = useState('')

  useEffect(() => {
    let cancelled = false
    fetchKpiItems(edizione)
      .then((value) => { if (!cancelled) { setItems(value); setMessage('') } })
      .catch((error: unknown) => { if (!cancelled) setMessage(error instanceof Error ? error.message : 'Qualità non disponibile.') })
    return () => { cancelled = true }
  }, [edizione])

  const segnalate = items.filter((item) => item.stimato || item.simulato || (item.flagQualita?.length ?? 0) > 0 || item.nota)
  const lastUpdate = items.map((item) => item.calcolatoIl).filter(Boolean).sort().at(-1)
  return (
    <section className="panel">
      <div className="panel-heading">
        <div><p className="eyebrow">QUALITÀ DEI DATI</p><h3>Come leggere i numeri</h3></div>
        {lastUpdate && <span className="count-pill">Ultimo aggiornamento {new Date(lastUpdate).toLocaleDateString('it-IT', { dateStyle: 'medium' })}</span>}
      </div>
      {message
        ? <p className="quiet-state">{message}</p>
        : segnalate.length === 0
          ? <p className="quiet-state">Nessuna segnalazione di qualità per questa edizione.</p>
          : (
            <div className="kpi-list">
              {segnalate.map((item, index) => (
                <article className="kpi-row" key={`${item.codice}-${index}`}>
                  <div>
                    <strong>{etichettaKpi(item.codice)}{item.codice === 'saturazione_pct'
                      ? ` · ${item.dimensioni?.padiglione ? `Padiglione ${item.dimensioni.padiglione}` : item.dimensioni?.area ?? 'Edizione'}`
                      : ''}</strong>
                    {item.codice === 'saturazione_pct' && item.valore > 100 && (
                      <small>Stima oltre la capienza · verificare ingressi, uscite e capienza configurata</small>
                    )}
                    <small>{item.nota ?? item.formulaVersione ?? item.qualita}{item.flagQualita?.length ? ` · ${item.flagQualita.map(readableLabel).join(', ')}` : ''}</small>
                  </div>
                  <span className="kpi-value">{formatValore(item)}</span>
                  <span className="quality-tag">{qualityTag(item)}</span>
                </article>
              ))}
            </div>
          )}
    </section>
  )
}
