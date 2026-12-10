import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { api, query } from '../services/api'
import { useEdizionePubblica } from '../services/edizione'

export const Route = createFileRoute('/espositori')({ component: EspositoriPage })

type CategoriaEspositore = { codice: string; nome: string }

type Espositore = {
  id: string
  nomePubblico: string
  descrizione?: string | null
  categorie: CategoriaEspositore[]
  stand?: { codice?: string | null; padiglione?: string | null } | null
  sitoWeb?: string | null
  inEvidenza?: boolean
}

type Categoria = { codice: string; nome: string; espositori?: number | null }

/** Iniziali del nome, al posto di un logo che non abbiamo. */
function iniziali(nome: string) {
  return nome.split(/\s+/).filter(Boolean).slice(0, 2).map((parola) => parola[0]).join('').toUpperCase()
}

function EspositoriPage() {
  const { edizione } = useEdizionePubblica()
  const [espositori, setEspositori] = useState<Espositore[]>([])
  const [categorie, setCategorie] = useState<Categoria[]>([])
  const [ricerca, setRicerca] = useState('')
  const [scelte, setScelte] = useState<string[]>([])
  const [caricamento, setCaricamento] = useState(true)
  const [errore, setErrore] = useState(false)

  const anno = edizione?.anno

  useEffect(() => {
    if (!anno) return
    api<{ items: Categoria[] }>(`/espositori/categorie${query({ edizione: anno })}`)
      .then((data) => setCategorie(data.items ?? []))
      .catch(() => setCategorie([]))
  }, [anno])

  useEffect(() => {
    if (!anno) return
    setCaricamento(true)
    const parametri = new URLSearchParams()
    parametri.set('edizione', String(anno))
    if (ricerca.trim()) parametri.set('q', ricerca.trim())
    for (const categoria of scelte) parametri.append('categorie', categoria)
    const attesa = setTimeout(() => {
      api<{ items: Espositore[] }>(`/espositori?${parametri}`)
        .then((data) => { setEspositori(data.items ?? []); setErrore(false) })
        .catch(() => setErrore(true))
        .finally(() => setCaricamento(false))
    }, 250)
    return () => clearTimeout(attesa)
  }, [anno, ricerca, scelte])

  const inEvidenza = useMemo(() => espositori.filter((item) => item.inEvidenza), [espositori])

  function alterna(codice: string) {
    setScelte((attuali) => attuali.includes(codice) ? attuali.filter((item) => item !== codice) : [...attuali, codice])
  }

  return (
    <section className="home-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">ESPOSITORI</p>
          <h2>Chi trovi ad ARCADE {anno ?? ''}</h2>
          <p className="intro">
            Studi, editori, negozi e associazioni presenti in fiera. Cerca per nome o filtra per categoria,
            poi trova lo stand sulla <Link to="/mappa">mappa</Link>.
          </p>
        </div>
      </div>

      <div className="map-toolbar panel">
        <label className="map-search">
          Cerca espositore
          <input value={ricerca} onChange={(event) => setRicerca(event.target.value)} placeholder="Nome dell’espositore…" maxLength={120} />
        </label>
        <span className="form-note">{caricamento ? 'Aggiornamento…' : `${espositori.length} espositori`}</span>
      </div>

      {categorie.length > 0 && (
        <div className="chip-row" role="group" aria-label="Filtra per categoria">
          {categorie.map((categoria) => (
            <button
              key={categoria.codice}
              type="button"
              className={scelte.includes(categoria.codice) ? 'chip chip--attiva' : 'chip'}
              aria-pressed={scelte.includes(categoria.codice)}
              onClick={() => alterna(categoria.codice)}
            >
              {categoria.nome}
              {categoria.espositori != null && <span className="chip__conteggio">{categoria.espositori}</span>}
            </button>
          ))}
          {scelte.length > 0 && (
            <button type="button" className="chip chip--pulisci" onClick={() => setScelte([])}>Togli i filtri</button>
          )}
        </div>
      )}

      {inEvidenza.length > 0 && (
        <section className="home-section">
          <p className="eyebrow">IN EVIDENZA</p>
          <h3>Da non perdere</h3>
          <div className="espositori-grid">
            {inEvidenza.map((item) => <SchedaEspositore key={`evidenza-${item.id}`} espositore={item} />)}
          </div>
        </section>
      )}

      <section className="home-section">
        {errore
          ? <p className="quiet-state">L’elenco degli espositori non è disponibile in questo momento.</p>
          : espositori.length === 0 && !caricamento
            ? <p className="quiet-state">Nessun espositore corrisponde alla ricerca.</p>
            : (
              <div className="espositori-grid">
                {espositori.map((item) => <SchedaEspositore key={item.id} espositore={item} />)}
              </div>
            )}
      </section>
    </section>
  )
}

function SchedaEspositore({ espositore }: { espositore: Espositore }) {
  const stand = espositore.stand?.codice
  return (
    <article className="espositore-card">
      <span className="espositore-card__sigla" aria-hidden="true">{iniziali(espositore.nomePubblico)}</span>
      <div>
        <strong>{espositore.nomePubblico}</strong>
        {espositore.categorie.length > 0 && (
          <small>{espositore.categorie.map((categoria) => categoria.nome).join(' · ')}</small>
        )}
        {espositore.descrizione && <p>{espositore.descrizione}</p>}
        {stand && (
          <p className="espositore-card__stand">
            Stand <strong>{stand}</strong>{espositore.stand?.padiglione ? ` · ${espositore.stand.padiglione}` : ''}
          </p>
        )}
      </div>
    </article>
  )
}
