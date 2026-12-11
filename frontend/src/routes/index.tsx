import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { api, formatDate } from '../services/api'

export const Route = createFileRoute('/')({ component: HomePage })

type Edizione = {
  anno: number
  sede?: string | null
  stato?: 'PIANIFICATA' | 'ATTIVA' | 'CONCLUSA'
  inizioFiera?: string | null
  fineFiera?: string | null
}

type Avviso = { id: string; titolo: string; testo: string; pubblicatoIl: string; attivo: boolean }
type KpiPubblico = { edizione: number; ingressi: number; espositori?: number | null; stand?: number | null }

const formatNumero = new Intl.NumberFormat('it-IT')

function HomePage() {
  const [edizioni, setEdizioni] = useState<Edizione[]>([])
  const [avvisi, setAvvisi] = useState<Avviso[]>([])
  const [errore, setErrore] = useState<string | null>(null)
  const [ingressi, setIngressi] = useState<KpiPubblico | null>(null)

  useEffect(() => {
    api<{ items: Edizione[] }>('/edizioni')
      .then((data) => setEdizioni((data.items ?? []).sort((a, b) => b.anno - a.anno)))
      .catch(() => setErrore('Edizioni non disponibili: controlla che i servizi siano avviati.'))
    api<{ items: Avviso[] }>('/avvisi?pubblico=VISITATORI')
      .then((data) => setAvvisi((data.items ?? []).filter((item) => item.attivo)))
      .catch(() => setAvvisi([]))
  }, [])

  const attiva = edizioni.find((item) => item.stato === 'ATTIVA') ?? edizioni[0] ?? null

  useEffect(() => {
    if (!attiva?.anno) return
    const edizionePrecedente = attiva.anno - 1
    api<{ edizione: number; ingressi: number | null; espositori?: number | null; stand?: number | null }>(`/kpi/pubblico?edizione=${edizionePrecedente}`)
      .then((data) => setIngressi(data.ingressi == null ? null : {
        edizione: data.edizione, ingressi: data.ingressi, espositori: data.espositori, stand: data.stand,
      }))
      .catch(() => setIngressi(null))
  }, [attiva?.anno])
  const dateFiera = attiva?.inizioFiera
    ? `${formatDate(attiva.inizioFiera)}${attiva.fineFiera ? ` – ${formatDate(attiva.fineFiera)}` : ''}`
    : null
  const statoLabel = attiva?.stato === 'ATTIVA' ? 'in corso' : attiva?.stato === 'CONCLUSA' ? 'conclusa' : attiva ? 'in preparazione' : null

  const faq: { domanda: string; risposta: ReactNode }[] = [
    {
      domanda: 'Come accedo al portale?',
      risposta: <>Con <strong>email e password</strong> dalla <Link to="/accesso">schermata di accesso</Link>: ogni ruolo — direzione, espositore, staff, commerciale, amministrazione — passa dallo stesso accesso e vede solo la propria area.</>,
    },
    {
      domanda: 'Dove acquisto i biglietti?',
      risposta: <>Dalla pagina <Link to="/biglietteria">biglietteria</Link>, che porta al sistema di vendita ufficiale del festival.</>,
    },
    {
      domanda: 'Come mi registro come visitatore?',
      risposta: <>Dalla pagina <Link to="/registrazione">registrazione visitatori</Link>: bastano l'email e, se vuoi, i tuoi interessi. I consensi sono separati e facoltativi.</>,
    },
    {
      domanda: 'Come richiedo uno stand?',
      risposta: <>Compila la <Link to="/richiesta-stand">richiesta stand</Link>: il team commerciale prepara l'offerta. Chi ha già un account espositore trova contratti, documenti e stato della richiesta nella propria area.</>,
    },
    {
      domanda: 'Quanti visitatori ha fatto l\u2019ultima edizione?',
      risposta: ingressi ? <>L’edizione {ingressi.edizione} ha registrato <strong>{formatNumero.format(ingressi.ingressi)} ingressi</strong> ai varchi nei tre giorni di fiera. I contatori vengono aggiornati dopo ogni edizione.</> : <>I contatori delle edizioni precedenti <strong>non sono ancora pubblici</strong>: i dati di affluenza e ricavi sono riservati all’organizzazione.</>,
    },
  ]

  return (
    <section className="home-page">
      <TitoloStrati testo="ARCADE Milano" />

      <div className="home-hero">
        <div className="home-hero__testo">
          <p className="home-hero__pill">Festival &middot; 3 giorni &middot; {attiva?.anno ?? 2026}</p>
          <h2>Benvenuto al festival del gaming e della cultura pop</h2>
          <p className="home-hero__where">
            Milano{dateFiera ? `, ${dateFiera}` : ' \u00b7 date in definizione'}
          </p>
          <p className="home-hero__lead">
            Tre giorni di fiera, community e gioco: un unico portale per visitatori, espositori e staff,
            con le informazioni ufficiali dell'organizzazione sempre aggiornate.
          </p>
          {/* Le due azioni del pubblico. L'accesso al portale sta in alto a destra,
              dove si cerca, e qui non va ripetuto. */}
          <div className="cta-row">
            <Link className="button button--lime" to="/registrazione">Registrati come visitatore</Link>
            <Link className="button button--dark" to="/richiesta-stand">Richiedi uno stand</Link>
          </div>
          <p className="home-hero__nota">I biglietti si acquistano dalla <Link to="/biglietteria">pagina biglietteria</Link>.</p>
        </div>
      </div>

      {errore && <p className="alert alert--error" role="alert">{errore}</p>}

      <section className="home-section miller-tribute" aria-labelledby="frank-miller-title">
        <header className="miller-tribute__header">
          <p>Tributo a Frank Miller</p>
          <h3 id="frank-miller-title">Dal nero di <em>Sin City</em> allo schermo</h3>
          <p>Il noir di <em>Sin City</em>, la Sparta di <em>300</em> e il Batman di <em>Il ritorno del Cavaliere Oscuro</em>. ARCADE Milano 2026 propone uno stand dedicato a Frank Miller, tra fumetti, cinema e videogiochi.</p>
        </header>
        <div className="miller-tribute__program">
          <article>
            <h4>Tra fumetti e videogiochi</h4>
            <ul>
              <li><em>300: March to Glory</em> (PSP, 2007), il gioco del film tratto dal fumetto <em>300</em>.</li>
              <li><em>Batman: Arkham City</em> (2011), con un costume ispirato a <em>Il ritorno del Cavaliere Oscuro</em>.</li>
              <li><em>Sin City</em>, <em>300</em> e <em>Il ritorno del Cavaliere Oscuro</em>, tre fumetti da sfogliare per ritrovare le origini di queste immagini.</li>
            </ul>
            <p>Per conoscere l’autore, <a href="https://www.simonandschuster.net/books/Push-the-Wall/Frank-Miller/9781668065297"><em>Push the Wall</em></a> è la sua autobiografia pubblicata nel 2026.</p>
          </article>
          <article className="miller-tribute__prize">
            <h4>Premio eSport proposto</h4>
            <p><strong><em>Sin City: A Dame to Kill For</em> n. 1</strong><br />Frank Miller · Dark Horse Comics · Novembre 1993</p>
            <p>Un esemplare dell’albo originale proposto per chi vince il torneo. Torneo e disponibilità del premio da confermare.</p>
            <a href="https://www.comics.org/series/4815/details/timeline/">Scheda della serie</a>
          </article>
        </div>
      </section>

      <section className="home-section home-manifesto">
        {/* Sopra ogni colonna l'identita del festival, sotto chi la regge. */}
        <div className="colonnato">
          {[
            { identita: 'Convention', nome: 'Associazioni', testo: 'Tornei, dimostrazioni e community che animano i padiglioni per tre giorni.' },
            { identita: 'Cultura', nome: 'Case editrici', testo: 'Anteprime, presentazioni e novità che arrivano prima qui che altrove.' },
            { identita: 'Fiera', nome: 'Pubblico', testo: 'Chi arriva per provare, scegliere e portarsi a casa qualcosa di nuovo.' },
          ].map((colonna) => (
            <figure className="colonna" key={colonna.nome}>
              <p className="colonna__identita">{colonna.identita}</p>
              <span className="colonna__capitello" aria-hidden="true" />
              <span className="colonna__fusto" aria-hidden="true">
                <span /><span /><span /><span /><span />
              </span>
              <span className="colonna__base" aria-hidden="true" />
              <figcaption>
                <strong>{colonna.nome}</strong>
                <span>{colonna.testo}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="home-section">
        <p className="eyebrow">IN PRATICA</p>
        <h3>Dove, quando e come partecipare</h3>
        <div className="home-brief">
          <Link to="/sede" className="brief-item brief-item--link brief-item--sede">
            <IconaSede />
            <span>DOVE</span>
            <strong>{attiva?.sede ?? 'Sede in definizione'}</strong>
            <small>Milano &middot; sede e padiglioni &rarr;</small>
          </Link>
          <Link to="/calendario" className="brief-item brief-item--link brief-item--calendario">
            <IconaCalendario />
            <span>QUANDO</span>
            <strong>{dateFiera ?? 'Date in definizione'}</strong>
            <small>{statoLabel ? `edizione ${attiva?.anno} \u00b7 ${statoLabel}` : 'edizione in definizione'} &middot; date e orari &rarr;</small>
          </Link>
          <Link to="/biglietteria" className="brief-item brief-item--link brief-item--biglietti">
            <IconaBiglietto />
            <span>BIGLIETTI</span>
            <strong>Vendita online</strong>
            <small>Vai alla pagina biglietteria &rarr;</small>
          </Link>
          {ingressi && (
            <div className="brief-item brief-item--numeri">
              <IconaNumeri />
              <span>EDIZIONE {ingressi.edizione}</span>
              <strong>{formatNumero.format(ingressi.ingressi)} ingressi</strong>
              <small>
                {[
                  ingressi.espositori != null ? `${formatNumero.format(ingressi.espositori)} espositori` : null,
                  ingressi.stand != null ? `${formatNumero.format(ingressi.stand)} stand` : null,
                ].filter(Boolean).join(' \u00b7 ') || 'contatori dell’edizione passata'}
              </small>
            </div>
          )}
        </div>
      </section>

      <section className="home-section">
        <p className="eyebrow">AVVISI PUBBLICI</p>
        <h3>Comunicazioni per i visitatori <span className="count-pill">{avvisi.length}</span></h3>
        {avvisi.length === 0
          ? <p className="quiet-state">Nessun avviso pubblico al momento.</p>
          : (
            <div className="news-grid">
              {avvisi.map((item) => (
                <article className="news-card" key={item.id}>
                  <small>{formatDate(item.pubblicatoIl)}</small>
                  <strong>{item.titolo}</strong>
                  <p>{item.testo}</p>
                </article>
              ))}
            </div>
          )}
      </section>

      <section className="home-section">
        <p className="eyebrow">CONTATTI</p>
        <h3>Scrivici</h3>
        <div className="contatti-grid">
          <article>
            <strong>Diventa espositore</strong>
            <p>Porta la tua azienda ad ARCADE Milano: raccontaci cosa presenti e di quanto spazio hai bisogno.</p>
            <Link to="/richiesta-stand">Richiedi uno stand</Link>
            <a href="mailto:espositori@arcademilano.invalid">espositori@arcademilano.invalid</a>
          </article>
          <article>
            <strong>Visitatori</strong>
            <p>Registrati per ricevere il programma e segnalare gli argomenti che ti interessano.</p>
            <Link to="/registrazione">Registrati</Link>
            <a href="mailto:info@arcademilano.invalid">info@arcademilano.invalid</a>
          </article>
          <article>
            <strong>Stampa e partner</strong>
            <p>Accrediti stampa, collaborazioni e proposte di sponsorizzazione per l’edizione in preparazione.</p>
            <a href="mailto:stampa@arcademilano.invalid">stampa@arcademilano.invalid</a>
          </article>
        </div>
        <p className="form-note">Gli indirizzi sono segnaposto di prova, da sostituire con quelli dell’organizzazione.</p>
      </section>

      <section className="home-section">
        <p className="eyebrow">FAQ</p>
        <h3>Domande frequenti</h3>
        <div className="faq-list">
          {faq.map((item) => (
            <details key={item.domanda}>
              <summary>{item.domanda}</summary>
              <p>{item.risposta}</p>
            </details>
          ))}
        </div>
      </section>
    </section>
  )
}

const STRATI = 26
const PASSO = 7
const BASE = 330
// larghezza fissa: il titolo occupa la stessa riga con qualunque font disponibile sul dispositivo
const LARGHEZZA = 1255

/**
 * Titolo a contorno con gli strati che salgono dietro, come nella bozza delle schermate.
 * In SVG: la sfumatura della palette colora solo i contorni e la scritta si adatta alla larghezza.
 */
function IconaNumeri() {
  return (
    <svg className="brief-item__icona" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M10 40h28M16 40V26m8 14V16m8 24V22" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

function IconaSede() {
  return (
    <svg className="brief-item__icona" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M24 44s14-12.2 14-22a14 14 0 0 0-28 0c0 9.8 14 22 14 22Z" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx="24" cy="22" r="5.5" stroke="currentColor" strokeWidth="2.4" />
    </svg>
  )
}

function IconaCalendario() {
  return (
    <svg className="brief-item__icona" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="6" y="10" width="36" height="32" rx="4" stroke="currentColor" strokeWidth="2.4" />
      <path d="M6 19h36M15 5v9M33 5v9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M15 27h4M23 27h4M31 27h4M15 34h4M23 34h4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

function IconaBiglietto() {
  return (
    <svg className="brief-item__icona brief-item__icona--biglietto" viewBox="0 0 48 32" fill="none" aria-hidden="true">
      <path
        d="M4 10a3 3 0 0 0 0 6v6a2 2 0 0 0 2 2h36a2 2 0 0 0 2-2v-6a3 3 0 0 1 0-6V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v6Z"
        stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"
      />
      <path d="M30 2v28" stroke="currentColor" strokeWidth="2.2" strokeDasharray="2.6 2.6" strokeLinecap="round" />
    </svg>
  )
}

function TitoloStrati({ testo }: { testo: string }) {
  const livelli = Array.from({ length: STRATI }, (_, i) => STRATI - i)
  return (
    <svg className="titolo-strati" viewBox="0 0 1270 340" preserveAspectRatio="xMinYMax meet" role="img" aria-label={testo}>
      <defs>
        <linearGradient id="strati-tinta" x1="0" x2="1270" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#cbff8c" />
          <stop offset=".5" stopColor="#3f826d" />
          <stop offset="1" stopColor="#c03221" />
        </linearGradient>
        <linearGradient id="strati-sfuma" x1="0" x2="0" y1="0" y2="340" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".45" stopColor="#fff" />
          <stop offset=".9" stopColor="#fff" stopOpacity=".15" />
        </linearGradient>
        <mask id="strati-maschera" maskUnits="userSpaceOnUse" x="0" y="0" width="1270" height="340">
          <rect width="1270" height="340" fill="url(#strati-sfuma)" />
        </mask>
      </defs>
      <g mask="url(#strati-maschera)" aria-hidden="true">
        {livelli.map((livello) => (
          <text key={livello} x="0" y={BASE - livello * PASSO} className="titolo-strati__eco" textLength={LARGHEZZA} lengthAdjust="spacingAndGlyphs">{testo}</text>
        ))}
      </g>
      <text x="0" y={BASE} className="titolo-strati__fronte" textLength={LARGHEZZA} lengthAdjust="spacingAndGlyphs" aria-hidden="true">{testo}</text>
    </svg>
  )
}
