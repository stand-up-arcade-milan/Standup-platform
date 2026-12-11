import { createFileRoute, Link } from '@tanstack/react-router'

export const Route = createFileRoute('/biglietteria')({ component: BigliettiPage })

// Indirizzo del sistema di vendita ufficiale, impostato all'avvio del frontend (VITE_BIGLIETTERIA_URL).
const URL_BIGLIETTERIA = import.meta.env.VITE_BIGLIETTERIA_URL?.trim() || null

function BigliettiPage() {
  return (
    <section className="home-section">
      <p className="eyebrow">BIGLIETTERIA</p>
      <h2>Biglietti e informazioni di accesso</h2>
      <div className="panel ticket-panel">
        <p className="home-hero__lead">
          La vendita e l’emissione dei biglietti sono gestite dal sistema di biglietteria ufficiale del festival:
          da qui ti portiamo direttamente alla pagina di acquisto. Il QR del biglietto è quello che mostri ai varchi.
        </p>
        {URL_BIGLIETTERIA ? (
          <a className="button button--lime" href={URL_BIGLIETTERIA} target="_blank" rel="noopener noreferrer">
            Acquista il biglietto
          </a>
        ) : (
          <button type="button" className="button button--dark" disabled>
            Vendite aperte da venerdì 11 dicembre alle 14:00
          </button>
        )}
        <p className="footnote">Questa piattaforma non raccoglie pagamenti: non inserire qui dati di carta o codici QR.</p>
      </div>
      <p className="footnote"><Link to="/">Torna alla home</Link></p>
    </section>
  )
}
