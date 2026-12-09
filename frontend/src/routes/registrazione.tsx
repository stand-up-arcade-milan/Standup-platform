import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { api } from '../services/api'

export const Route = createFileRoute('/registrazione')({ component: RegistrazionePage })

type RegistrazioneCreata = { id: string; profilabile: boolean; consensiAggiornatiIl: string }

const INTERESSI: { codice: string; label: string }[] = [
  { codice: 'EVENTO', label: 'Programma del festival' },
  { codice: 'NEWSLETTER', label: 'Newsletter' },
  { codice: 'BETA_TEST', label: 'Beta test di giochi' },
  { codice: 'PRODOTTO', label: 'Novità dei prodotti' },
  { codice: 'LAVORO_STAGE', label: 'Lavoro e stage' },
]

function RegistrazionePage() {
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [provincia, setProvincia] = useState('')
  const [fasciaEta, setFasciaEta] = useState('NON_DICHIARATO')
  const [interessi, setInteressi] = useState<string[]>([])
  const [consensoMarketing, setConsensoMarketing] = useState(false)
  const [consensoEspositori, setConsensoEspositori] = useState(false)
  const [invio, setInvio] = useState(false)
  const [esito, setEsito] = useState<RegistrazioneCreata | null>(null)
  const [errore, setErrore] = useState<string | null>(null)

  function toggleInteresse(codice: string) {
    setInteressi((attuali) => attuali.includes(codice) ? attuali.filter((item) => item !== codice) : [...attuali, codice])
  }

  async function invia(event: FormEvent) {
    event.preventDefault()
    setInvio(true)
    setErrore(null)
    try {
      const risposta = await api<RegistrazioneCreata>('/visitatori/registrazioni', {
        method: 'POST',
        body: JSON.stringify({
          nome: nome.trim() || undefined,
          email: email.trim(),
          provincia: provincia.trim() || undefined,
          fasciaEta,
          interessi,
          consensoMarketing,
          consensoEspositori,
        }),
      })
      setEsito(risposta)
    } catch (error) {
      setErrore(error instanceof Error ? error.message : 'Registrazione non riuscita.')
    } finally {
      setInvio(false)
    }
  }

  return (
    <section className="home-section public-form">
      <p className="eyebrow">VISITATORI</p>
      <h2>Registrati come visitatore</h2>
      <p className="home-hero__lead">
        Ricevi le comunicazioni ufficiali del festival. La registrazione non sostituisce il biglietto,
        che si acquista dalla <Link to="/biglietteria">pagina biglietteria</Link>.
      </p>

      {esito ? (
        <div className="panel">
          <p className="alert alert--success" role="status">Registrazione completata. Grazie, ci vediamo ad ARCADE.</p>
          <p className="form-note">
            {esito.profilabile
              ? 'Riceverai anche contenuti in linea con gli interessi indicati.'
              : 'Riceverai solo le comunicazioni di servizio: non hai dato il consenso marketing o non hai indicato una fascia adulta.'}
          </p>
          <p className="footnote"><Link to="/">Torna alla home</Link></p>
        </div>
      ) : (
        <form className="panel stack-form" onSubmit={(event) => void invia(event)}>
          <div className="form-row">
            <label>Nome<input value={nome} onChange={(event) => setNome(event.target.value)} maxLength={160} autoComplete="given-name" /></label>
            <label>Email<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" /></label>
          </div>
          <div className="form-row">
            <label>Provincia<input value={provincia} onChange={(event) => setProvincia(event.target.value)} maxLength={80} placeholder="Es. Milano" /></label>
            <label>Fascia d'età
              <select value={fasciaEta} onChange={(event) => setFasciaEta(event.target.value)}>
                <option value="NON_DICHIARATO">Preferisco non dirlo</option>
                <option value="18-24">18–24</option>
                <option value="25-34">25–34</option>
                <option value="35-44">35–44</option>
                <option value="45+">45+</option>
              </select>
            </label>
          </div>
          <fieldset className="check-group">
            <legend>Cosa ti interessa</legend>
            {INTERESSI.map((item) => (
              <label className="consent-check" key={item.codice}>
                <input type="checkbox" checked={interessi.includes(item.codice)} onChange={() => toggleInteresse(item.codice)} /> {item.label}
              </label>
            ))}
          </fieldset>
          <label className="consent-check">
            <input type="checkbox" checked={consensoMarketing} onChange={(event) => setConsensoMarketing(event.target.checked)} /> Acconsento a ricevere comunicazioni promozionali dall'organizzazione.
          </label>
          <label className="consent-check">
            <input type="checkbox" checked={consensoEspositori} onChange={(event) => setConsensoEspositori(event.target.checked)} /> Acconsento a condividere i miei contatti con gli espositori che visito.
          </label>
          <p className="form-note">I due consensi sono separati e facoltativi: puoi registrarti anche senza.</p>
          {errore && <p className="alert alert--error" role="alert">{errore}</p>}
          <button className="button button--lime" type="submit" disabled={invio || !email.trim()}>
            {invio ? 'Invio in corso…' : 'Registrati'}
          </button>
        </form>
      )}
    </section>
  )
}
