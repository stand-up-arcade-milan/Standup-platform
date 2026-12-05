import { createFileRoute, Link } from '@tanstack/react-router'

export const Route = createFileRoute('/biglietteria')({ component: BigliettiPage })

function BigliettiPage() {
  return (
    <section className="home-section">
      <p className="eyebrow">BIGLIETTERIA</p>
      <h2>Biglietti e informazioni di accesso</h2>
      <div className="panel ticket-panel">
        <p className="home-hero__lead">
          La vendita e l’emissione dei biglietti sono gestite dal sistema di biglietteria esterno. Questa piattaforma non raccoglie pagamenti e non emette titoli di accesso.
        </p>
        <p className="footnote">
          Il collegamento al fornitore di biglietteria sarà pubblicato quando verrà confermato dall’organizzazione. Non inserire qui dati di pagamento o codici QR.
        </p>
      </div>
      <p className="footnote"><Link to="/">Torna alla home</Link></p>
    </section>
  )
}
