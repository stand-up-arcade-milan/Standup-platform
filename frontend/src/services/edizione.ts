import { useEffect, useState } from 'react'
import { api } from './api'

export type Edizione = {
  anno: number
  sede?: string | null
  stato?: 'PIANIFICATA' | 'ATTIVA' | 'CONCLUSA'
  inizioFiera?: string | null
  fineFiera?: string | null
}

/** Edizione mostrata al pubblico: quella attiva, altrimenti la più recente. */
export function useEdizionePubblica() {
  const [edizione, setEdizione] = useState<Edizione | null>(null)
  const [errore, setErrore] = useState(false)
  useEffect(() => {
    api<{ items: Edizione[] }>('/edizioni')
      .then((data) => {
        const ordinate = (data.items ?? []).sort((a, b) => b.anno - a.anno)
        setEdizione(ordinate.find((item) => item.stato === 'ATTIVA') ?? ordinate[0] ?? null)
      })
      .catch(() => setErrore(true))
  }, [])
  return { edizione, errore }
}

/** L'API può restituire sia una data sia un istante completo: qui conta solo il giorno. */
function soloGiorno(valore: string) {
  return new Date(`${valore.slice(0, 10)}T12:00:00`)
}

export function giorniFiera(edizione: Edizione | null) {
  if (!edizione?.inizioFiera || !edizione.fineFiera) return []
  const giorni: Date[] = []
  const fine = soloGiorno(edizione.fineFiera)
  for (let giorno = soloGiorno(edizione.inizioFiera); giorno <= fine; giorno.setDate(giorno.getDate() + 1)) {
    giorni.push(new Date(giorno))
  }
  return giorni
}
