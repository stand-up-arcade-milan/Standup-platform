import { createFileRoute, Link } from '@tanstack/react-router'
import { giorniFiera, useEdizionePubblica } from '../services/edizione'

export const Route = createFileRoute('/calendario')({ component: CalendarioPage })

const FORMATO = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

function CalendarioPage() {
  const { edizione } = useEdizionePubblica()
  const giorni = giorniFiera(edizione)

  return (
    <section className="home-section">
      <p className="eyebrow">CALENDARIO</p>
      <h2>Le giornate di ARCADE {edizione?.anno ?? ''}</h2>
      <div className="panel ticket-panel">
        {giorni.length ? (
          <ol className="sede-list">
            {giorni.map((giorno, indice) => <li key={giorno.toISOString()}><strong>Giorno {indice + 1}</strong> · {FORMATO.format(giorno)}</li>)}
          </ol>
        ) : (
          <p className="home-hero__lead">Le date dell'edizione sono pubblicate dall'organizzazione in questa pagina.</p>
        )}
        <p className="footnote">Gli avvisi su orari e accessi sono nella <Link to="/">home</Link>, nella sezione avvisi pubblici.</p>
      </div>
    </section>
  )
}
