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

export function giorniFiera(edizione: Edizione | null) {
  if (!edizione?.inizioFiera || !edizione.fineFiera) return []
  const giorni: Date[] = []
  const fine = new Date(`${edizione.fineFiera}T12:00:00`)
  for (let giorno = new Date(`${edizione.inizioFiera}T12:00:00`); giorno <= fine; giorno.setDate(giorno.getDate() + 1)) {
    giorni.push(new Date(giorno))
  }
  return giorni
}
