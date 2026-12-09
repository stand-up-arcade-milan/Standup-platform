import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../services/api'

export const Route = createFileRoute('/richiesta-stand')({ component: RichiestaStandPage })

type Categoria = { codice: string; nome: string; conteggio: number }

function RichiestaStandPage() {
  const [categorie, setCategorie] = useState<Categoria[]>([])
  const [azienda, setAzienda] = useState('')
  const [referente, setReferente] = useState('')
  const [email, setEmail] = useState('')
  const [categoria, setCategoria] = useState('')
  const [metri, setMetri] = useState('16')
  const [note, setNote] = useState('')
  const [privacy, setPrivacy] = useState(false)
  const [invio, setInvio] = useState(false)
  const [inviata, setInviata] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)

  useEffect(() => {
    api<{ items: Categoria[] }>('/espositori/categorie')
      .then((data) => setCategorie(data.items ?? []))
      .catch(() => setCategorie([]))
  }, [])

  async function invia(event: FormEvent) {
    event.preventDefault()
    setInvio(true)
    setErrore(null)
    try {
      await api('/richieste/espositore', {
        method: 'POST',
        body: JSON.stringify({
          azienda: azienda.trim(),
          referente: referente.trim(),
          email: email.trim(),
          categoria,
          metriQuadriDesiderati: Number(metri),
          note: note.trim() || undefined,
          consensoPrivacy: privacy,
        }),
      })
      setInviata(true)
    } catch (error) {
      setErrore(error instanceof Error ? error.message : 'Invio non riuscito.')
    } finally {
      setInvio(false)
    }
  }

  return (
    <section className="home-section public-form">
      <p className="eyebrow">ESPOSITORI</p>
      <h2>Richiedi uno stand</h2>
      <p className="home-hero__lead">
        Raccontaci chi sei e quanto spazio ti serve: il team commerciale prepara l'offerta e ti ricontatta.
        Se hai già un account espositore, <Link to="/accesso">accedi alla tua area</Link>.
      </p>

      {inviata ? (
        <div className="panel">
          <p className="alert alert--success" role="status">Richiesta inviata. Il team commerciale ti scriverà all'indirizzo indicato.</p>
          <p className="footnote"><Link to="/">Torna alla home</Link></p>
        </div>
      ) : (
        <form className="panel stack-form" onSubmit={(event) => void invia(event)}>
          <div className="form-row">
            <label>Azienda<input required value={azienda} onChange={(event) => setAzienda(event.target.value)} maxLength={200} autoComplete="organization" /></label>
            <label>Referente<input required value={referente} onChange={(event) => setReferente(event.target.value)} maxLength={160} autoComplete="name" /></label>
          </div>
          <div className="form-row">
            <label>Email<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" /></label>
            <label>Categoria
              <select required value={categoria} onChange={(event) => setCategoria(event.target.value)}>
                <option value="">Seleziona</option>
                {categorie.map((item) => <option key={item.codice} value={item.codice}>{item.nome}</option>)}
              </select>
            </label>
          </div>
          <label>Metri quadri desiderati<input type="number" required min={1} step={1} value={metri} onChange={(event) => setMetri(event.target.value)} /></label>
          <label>Note<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} rows={4} placeholder="Attività previste allo stand, esigenze tecniche, posizione preferita" /></label>
          <label className="consent-check">
            <input type="checkbox" checked={privacy} onChange={(event) => setPrivacy(event.target.checked)} required /> Ho letto l'informativa e acconsento al trattamento dei dati per gestire la richiesta.
          </label>
          {errore && <p className="alert alert--error" role="alert">{errore}</p>}
          <button className="button button--lime" type="submit" disabled={invio || !privacy || !categoria}>
            {invio ? 'Invio in corso…' : 'Invia la richiesta'}
          </button>
        </form>
      )}
    </section>
  )
}
