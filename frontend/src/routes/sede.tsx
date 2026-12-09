import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { api } from '../services/api'
import { useEdizionePubblica } from '../services/edizione'

export const Route = createFileRoute('/sede')({ component: SedePage })

type Padiglione = { codice: string; nome?: string | null; capienza?: number | null }

function SedePage() {
  const { edizione } = useEdizionePubblica()
  const [padiglioni, setPadiglioni] = useState<Padiglione[]>([])

  useEffect(() => {
    api<{ items: Padiglione[] }>('/padiglioni').then((data) => setPadiglioni(data.items ?? [])).catch(() => setPadiglioni([]))
  }, [])

  return (
    <section className="home-section">
      <p className="eyebrow">SEDE</p>
      <h2>{edizione?.sede ?? 'Milano'}</h2>
      <div className="panel ticket-panel">
        <p className="home-hero__lead">
          ARCADE {edizione?.anno ?? ''} si svolge a Milano su {padiglioni.length || 'tre'} padiglioni. Nella mappa trovi
          gli espositori, gli stand e i varchi di ogni padiglione.
        </p>
        {padiglioni.length > 0 && (
          <ul className="sede-list">
            {padiglioni.map((item) => <li key={item.codice}><strong>{item.nome ?? item.codice}</strong></li>)}
          </ul>
        )}
        <Link className="button button--lime" to="/mappa">Apri la mappa</Link>
      </div>
      <p className="footnote"><Link to="/">Torna alla home</Link></p>
    </section>
  )
}
