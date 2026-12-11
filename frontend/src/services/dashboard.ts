import { api, query } from './api'
import type { ChartData, KpiData, KpiObservation, KpiResponse } from '../types/dashboard'

/** Edizione come restituita da GET /edizioni. */
export type Edizione = {
  anno: number
  sede?: string | null
  stato?: 'PIANIFICATA' | 'ATTIVA' | 'CONCLUSA'
}

/** Anni delle edizioni disponibili, dalla più recente. Endpoint pubblico. */
export async function fetchEdizioni(): Promise<number[]> {
  const data = await api<{ items: Edizione[] }>('/edizioni')
  return (data.items ?? []).map((edizione) => edizione.anno).sort((a, b) => b - a)
}

/**
 * Edizione da mostrare all'apertura: la più recente già conclusa, perché quella in
 * preparazione non ha ancora indicatori. Senza edizioni concluse resta la più recente.
 */
export async function fetchEdizioneIniziale(): Promise<number | null> {
  const data = await api<{ items: Edizione[] }>('/edizioni')
  const ordinate = (data.items ?? []).sort((a, b) => b.anno - a.anno)
  return (ordinate.find((edizione) => edizione.stato === 'CONCLUSA') ?? ordinate[0])?.anno ?? null
}

/** Indicatori del cruscotto direzionale (GET /kpi/direzione). */
export function totaliEdizione(items: KpiObservation[]): Map<string, KpiObservation> {
  const totals = new Map<string, KpiObservation>()
  for (const item of items) {
    if (Object.keys(item.dimensioni ?? {}).length > 0) continue
    const previous = totals.get(item.codice)
    if (!previous || (item.periodoAl ?? item.periodoDal ?? '') >= (previous.periodoAl ?? previous.periodoDal ?? '')) {
      totals.set(item.codice, item)
    }
  }
  return totals
}

export async function fetchKpi(edizione: number, dal?: string, al?: string): Promise<KpiData> {
  const data = await api<KpiResponse>(
    `/kpi/direzione${query({ edizione, dal, al })}`,
    {},
    'exhibitor',
  )
  const byCode = totaliEdizione(data.items ?? [])
  return {
    visitatoriVenduti: byCode.get('visitatori_venduti') ?? null,
    ingressiEffettivi: byCode.get('ingressi_effettivi') ?? null,
    bigliettiUtilizzati: byCode.get('biglietti_utilizzati') ?? null,
    personeDaBigliettiUsati: byCode.get('persone_da_biglietti_usati') ?? null,
    piccoPresenza: byCode.get('picco_presenza') ?? null,
    saturazionePct: byCode.get('saturazione_pct') ?? null,
    ricavoPerMq: byCode.get('ricavo_per_mq') ?? null,
  }
}

/** Tutte le osservazioni del lotto più recente (GET /kpi/direzione), senza rimappature. */
export async function fetchKpiItems(edizione: number): Promise<KpiObservation[]> {
  const data = await api<KpiResponse>(`/kpi/direzione${query({ edizione })}`, {}, 'exhibitor')
  return data.items ?? []
}

/** Etichette leggibili per i codici di affluenza. */
const etichetteAffluenza: Record<string, string> = {
  ingressi_effettivi: 'Ingressi effettivi',
  picco_presenza: 'Picco di presenza',
  saturazione_pct: 'Saturazione (%)',
}

/** Serie di affluenza per il grafico (GET /kpi/affluenza). */
export async function fetchAffluenza(edizione: number, dal?: string, al?: string): Promise<ChartData> {
  const data = await api<KpiResponse>(
    `/kpi/affluenza${query({ edizione, dal, al })}`,
    {},
    'exhibitor',
  )
  const items: KpiObservation[] = data.items ?? []
  return {
    labels: items.map((item) => etichetteAffluenza[item.codice] ?? item.codice),
    datasets: [
      {
        label: 'Affluenza',
        data: items.map((item) => item.valore),
        borderColor: '#cbff8c',
        backgroundColor: 'rgba(203, 255, 140, 0.2)',
      },
    ],
  }
}
