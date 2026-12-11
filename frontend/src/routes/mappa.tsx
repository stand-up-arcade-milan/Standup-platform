import { readableLabel, sourceLabel } from '../services/display-labels'
import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { api } from '../services/api'
import { useAuth } from '../components/AuthProvider'

export const Route = createFileRoute('/mappa')({ component: MappaPage })

type Edition = { anno: number }
type Stand = { codice: string; padiglione: string; superficieMq?: number | null; stato: string; posizioneMappa?: string | null }
type Pavilion = { codice: string; nome?: string; superficieMq?: number; varchi?: string[] }
type MapArea = { padiglione: Pavilion; stands: Stand[]; varchi: string[] }
type StandHeat = { codiceStand: string; padiglione: string; superficieMq: number | null; scansioni: number | null; scansioniPerMq: number | null; aggiornatoIl?: string | null; fonti?: string[]; flagQualita?: string[] }
type PavilionHeat = { scansioni: number; superficieMq: number; scansioniPerMq: number; standConDati: number; aggiornatoIl?: string; fonti: string[]; flagQualita: string[] }
type MapResponse = { edizione: number; padiglioni: MapArea[]; caloreStand?: StandHeat[]; affollamento?: unknown[] }
type Exhibitor = { id: string; nomePubblico: string; descrizione?: string; codiceStand?: string | null; categorie?: Array<{ codice: string; nome: string }> }

function MappaPage() {
  const { session } = useAuth()
  const canHeat = session?.role === 'DIREZIONE' || session?.role === 'AMMINISTRATORE'
  const [editions, setEditions] = useState<Edition[]>([])
  const [edition, setEdition] = useState('')
  const [areas, setAreas] = useState<MapArea[]>([])
  const [standHeat, setStandHeat] = useState<StandHeat[]>([])
  const [heat, setHeat] = useState(false)
  const [query, setQuery] = useState('')
  const [standQuery, setStandQuery] = useState('')
  const [matches, setMatches] = useState<Exhibitor[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [updatedAt, setUpdatedAt] = useState('')

  useEffect(() => {
    api<{ items: Edition[] }>('/edizioni').then(({ items }) => {
      setEditions(items ?? [])
      setEdition(String(items?.[0]?.anno ?? new Date().getFullYear()))
    }).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Edizioni non disponibili.'))
  }, [])

  useEffect(() => {
    if (!edition) return
    let alive = true
    setLoading(true); setError('')
    api<MapResponse>(`/mappa?edizione=${encodeURIComponent(edition)}&includiAffollamento=${heat && canHeat}`, {}, heat && canHeat ? 'exhibitor' : undefined).then((data) => {
      if (!alive) return
      setAreas(data.padiglioni ?? [])
      setStandHeat(data.caloreStand ?? [])
      setUpdatedAt(new Date().toISOString())
    }).catch((e: unknown) => { if (alive) setError(e instanceof Error ? e.message : 'Mappa non disponibile.') }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [edition, heat, canHeat])

  useEffect(() => {
    if (!query.trim()) { setMatches([]); return }
    let alive = true
    const handle = window.setTimeout(() => {
      api<{ items: Exhibitor[] }>(`/espositori?edizione=${encodeURIComponent(edition)}&q=${encodeURIComponent(query.trim())}&limit=12`).then(({ items }) => { if (alive) setMatches(items ?? []) }).catch(() => { if (alive) setMatches([]) })
    }, 250)
    return () => { alive = false; window.clearTimeout(handle) }
  }, [query, edition])

  const selectedExhibitor = matches.find((item) => item.id === selected)
  const heatByPavilion = useMemo<Map<string, PavilionHeat>>(() => {
    const values = new Map<string, PavilionHeat>()
    for (const item of standHeat) {
      if (item.scansioni == null || item.superficieMq == null || item.superficieMq <= 0) continue
      const current = values.get(item.padiglione) ?? { scansioni: 0, superficieMq: 0, scansioniPerMq: 0, standConDati: 0, fonti: [], flagQualita: [] }
      current.scansioni += item.scansioni
      current.superficieMq += item.superficieMq
      current.standConDati += 1
      current.fonti = Array.from(new Set([...current.fonti, ...(item.fonti ?? [])])).sort()
      current.flagQualita = Array.from(new Set([...current.flagQualita, ...(item.flagQualita ?? [])])).sort()
      if (item.aggiornatoIl && (!current.aggiornatoIl || item.aggiornatoIl > current.aggiornatoIl)) current.aggiornatoIl = item.aggiornatoIl
      current.scansioniPerMq = current.scansioni / current.superficieMq
      values.set(item.padiglione, current)
    }
    return values
  }, [standHeat])
  const heatByStand = useMemo<Map<string, StandHeat>>(() => new Map(standHeat.map((item) => [item.codiceStand, item])), [standHeat])
  const heatMax = Math.max(1, ...standHeat.map((item) => item.scansioniPerMq ?? 0))

  function chooseExhibitor(item: Exhibitor) {
    setSelected(item.id)
    if (item.codiceStand) {
      const target = document.getElementById(`stand-${item.codiceStand}`)
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  return <section className="map-page">
    <div className="page-heading"><div><p className="eyebrow">ESPERIENZA FIERA · 08</p><h2>Mappa interattiva</h2><p className="intro">Cerca un espositore, individua il suo stand e consulta i varchi associati ai padiglioni.</p></div><label className="edition-picker">Edizione<select value={edition} onChange={(e) => setEdition(e.target.value)}>{editions.map((item) => <option key={item.anno} value={item.anno}>{item.anno}</option>)}</select></label></div>
    <div className="map-toolbar panel"><label className="map-search">Cerca espositore<input value={query} onChange={(e) => { setQuery(e.target.value); setSelected(null) }} placeholder="Nome dell’espositore…" /></label><label className="map-search">Cerca stand<input value={standQuery} onChange={(e) => setStandQuery(e.target.value)} placeholder="Codice stand, es. A-014…" /></label>{canHeat && <label className="map-heat-toggle"><input type="checkbox" checked={heat} onChange={(e) => setHeat(e.target.checked)} /> Mostra mappa di calore direzionale (scansioni/m²)</label>}<span className="form-note">{loading ? 'Aggiornamento…' : `${areas.length} padiglioni`}</span></div>
    {error && <p className="alert alert--error" role="alert">{error}</p>}
    {query.trim() && <div className="map-search-results panel"><strong>Risultati della ricerca</strong>{matches.length ? matches.map((item) => <button key={item.id} type="button" className={`map-result ${selected === item.id ? 'map-result--selected' : ''}`} onClick={() => chooseExhibitor(item)}><span>{item.nomePubblico}</span><small>{item.codiceStand ? `Stand ${item.codiceStand}` : 'Stand non assegnato'}</small></button>) : <p className="muted">Nessun espositore trovato.</p>}</div>}
    {selectedExhibitor && <div className="panel selected-exhibitor"><div><p className="eyebrow">ESPOSITORE SELEZIONATO</p><h3>{selectedExhibitor.nomePubblico}</h3><p>{selectedExhibitor.descrizione ?? 'Scheda espositore'}</p></div><strong>{selectedExhibitor.codiceStand ? `Stand ${selectedExhibitor.codiceStand}` : 'Stand non assegnato'}</strong></div>}
    <div className="map-legend"><span><i className="legend-dot legend-dot--assigned" /> Stand assegnato</span><span><i className="legend-dot legend-dot--free" /> Stand libero</span><span><i className="legend-dot legend-dot--unavailable" /> Non disponibile</span>{heat && <span><i className="legend-dot legend-dot--heat" /> Scansioni per m² (non live)</span>}</div>
    {areas.length === 0 && !loading ? <div className="panel quiet-state">Nessuna planimetria disponibile per questa edizione.</div> : <div className="pavilion-grid">{areas.map((area) => {
      const visibleStands = area.stands.filter((stand) => !standQuery.trim() || stand.codice.toLowerCase().includes(standQuery.trim().toLowerCase()))
      if (standQuery.trim() && visibleStands.length === 0) return null
      const code = area.padiglione.codice
      const observation = heatByPavilion.get(code)
      const densityValue = observation?.scansioniPerMq ?? null
      const intensity = densityValue == null ? 0 : Math.min(1, densityValue / heatMax)
      return <section className="panel pavilion-card" key={code}>
        <div className="pavilion-heading"><div><p className="eyebrow">PLANIMETRIA</p><h3>{area.padiglione.nome ?? `Padiglione ${code}`}</h3></div><span className="count-pill">{visibleStands.length} stand</span></div>
        {heat && <div className="pavilion-heat"><span>Scansioni per m² (stand con dati)</span><strong>{densityValue == null ? 'Dato non disponibile' : densityValue.toLocaleString('it-IT', { maximumFractionDigits: 2 })}</strong><div className="heat-track"><i style={{ width: `${intensity * 100}%` }} /></div>{observation && <small>{`Fonte: ${observation.fonti.map(sourceLabel).join(', ') || 'non dichiarata'} · aggiornato: ${observation.aggiornatoIl ? new Date(observation.aggiornatoIl).toLocaleString('it-IT') : 'non dichiarato'} · ${observation.standConDati} stand con misurazioni${observation.flagQualita.length ? ` · segnalazioni: ${observation.flagQualita.map(readableLabel).join(', ')}` : ''}`}. Dato dell’ultimo aggiornamento.</small>}</div>}
        <div className="stand-grid">{visibleStands.map((stand) => {
          const isSelected = selectedExhibitor?.codiceStand === stand.codice
          const className = stand.stato === 'ASSEGNATO' ? 'assigned' : stand.stato === 'LIBERO' ? 'free' : 'unavailable'
          const standObservation = heatByStand.get(stand.codice)
          const standDensity = standObservation?.scansioniPerMq ?? null
          const heatStyle = heat && standDensity != null ? { backgroundColor: `rgba(192, 50, 33, ${Math.max(0.12, Math.min(0.72, standDensity / heatMax))})`, borderColor: '#c03221' } : undefined
          return <div id={`stand-${stand.codice}`} key={stand.codice} className={`stand-tile stand-tile--${className} ${isSelected ? 'stand-tile--selected' : ''}`} style={heatStyle} title={`${stand.codice} · ${stand.stato}${standDensity == null ? '' : ` · ${standDensity} scansioni/m²`}`}><strong>{stand.codice}</strong><small>{stand.stato === 'ASSEGNATO' ? 'Assegnato' : stand.stato === 'LIBERO' ? 'Libero' : 'Non disponibile'}</small>{heat && <span>{standDensity == null ? 'n.d.' : `${standDensity.toLocaleString('it-IT', { maximumFractionDigits: 2 })}/m²`}</span>}{stand.posizioneMappa && <span>{stand.posizioneMappa}</span>}</div>
        })}</div>
        <div className="pavilion-gates"><strong>Varchi:</strong> {(area.varchi ?? []).length ? (area.varchi ?? []).join(' · ') : 'Non indicati'}</div>
      </section>
    })}</div>}
    {standQuery.trim() && !areas.some((area) => area.stands.some((stand) => stand.codice.toLowerCase().includes(standQuery.trim().toLowerCase()))) && <p className="panel quiet-state">Nessuno stand corrisponde al codice inserito.</p>}
    {heat && <p className="form-note map-footnote">{standHeat.some((item) => item.scansioniPerMq != null) ? `Mappa consultata ${new Date(updatedAt).toLocaleString('it-IT')}. Intensità = scansioni riconciliate / m²; ogni stand conserva fonte, ultimo intervallo e flag di qualità.` : 'Nessuna misurazione stand/superficie disponibile: assenza di dato non significa valore zero.'}</p>}
    <p className="form-note map-footnote">La disposizione è una vista indicativa dell’inventario stand: la posizione testuale proviene dalla planimetria importata. Non sostituisce una planimetria tecnica in scala.</p>
  </section>
}
