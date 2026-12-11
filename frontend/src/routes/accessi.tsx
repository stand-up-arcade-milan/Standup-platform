import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { api, ApiError } from '../services/api'
import { RequireRole } from '../components/RequireRole'

export const Route = createFileRoute('/accessi')({ component: () => <RequireRole roles={['STAFF', 'DIREZIONE', 'AMMINISTRATORE']}><AccessiPage /></RequireRole> })

type Edition = { anno: number }
type Pavilion = { codice: string; varchi?: string[] }
type GateResult = { eventId: string; esito: 'INGRESSO' | 'INGRESSO_RIFIUTATO'; motivoRifiuto?: 'BIGLIETTO_NON_VALIDO' | 'GIA_USATO' | 'GIORNO_NON_VALIDO' | null; persone: number; lettoIl: string }
type Detector = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> }
type DetectorWindow = Window & { BarcodeDetector?: new (options?: { formats?: string[] }) => Detector }

const MOTIVI: Record<string, string> = {
  BIGLIETTO_NON_VALIDO: 'Biglietto non valido o non riconosciuto.',
  GIA_USATO: 'Questo biglietto risulta già utilizzato.',
  GIORNO_NON_VALIDO: 'Il biglietto non è valido per la giornata corrente.',
}

function AccessiPage() {
  const [editions, setEditions] = useState<Edition[]>([])
  const [edition, setEdition] = useState('')
  const [pavilions, setPavilions] = useState<Pavilion[]>([])
  const [gate, setGate] = useState('')
  const [ticket, setTicket] = useState('')
  const [result, setResult] = useState<GateResult | null>(null)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [cameraOn, setCameraOn] = useState(false)
  const [cameraMessage, setCameraMessage] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const frame = useRef<number | null>(null)
  const detector = useRef<Detector | null>(null)
  const eventId = useRef<string | null>(null)
  const readAt = useRef<string | null>(null)

  useEffect(() => {
    let alive = true
    api<{ items: Edition[] }>('/edizioni').then(({ items }) => {
      if (!alive) return
      setEditions(items ?? [])
      setEdition(String(items?.[0]?.anno ?? new Date().getFullYear()))
    }).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Edizioni non disponibili.'))
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!edition) return
    let alive = true
    api<{ items: Pavilion[] }>(`/padiglioni?edizione=${encodeURIComponent(edition)}`).then(({ items }) => {
      if (!alive) return
      const list = items ?? []
      setPavilions(list)
      const gates = list.flatMap((p) => p.varchi ?? [])
      setGate((current) => gates.includes(current) ? current : gates[0] ?? '')
    }).catch((e: unknown) => { if (alive) setError(e instanceof Error ? e.message : 'Varchi non disponibili.') })
    return () => { alive = false }
  }, [edition])

  const gates = useMemo(() => pavilions.flatMap((p) => p.varchi ?? []).filter((v, i, all) => all.indexOf(v) === i).sort(), [pavilions])

  useEffect(() => () => {
    if (frame.current != null) cancelAnimationFrame(frame.current)
    stream.current?.getTracks().forEach((track) => track.stop())
  }, [])

  async function stopCamera() {
    if (frame.current != null) cancelAnimationFrame(frame.current)
    frame.current = null
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    setCameraOn(false)
  }

  async function startCamera() {
    setCameraMessage('')
    const DetectorClass = (window as DetectorWindow).BarcodeDetector
    if (!DetectorClass) { setCameraMessage('Lettura QR automatica non supportata da questo browser. Inserisci il codice manualmente.'); return }
    try {
      detector.current = new DetectorClass({ formats: ['qr_code'] })
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      if (!video.current) return
      video.current.srcObject = stream.current
      await video.current.play()
      setCameraOn(true)
      const scan = async () => {
        if (!video.current || !detector.current) return
        try {
          const codes = await detector.current.detect(video.current)
          if (codes[0]?.rawValue) { setTicket(codes[0].rawValue); eventId.current = null; readAt.current = null; setCameraMessage('QR letto. Verifica il varco e registra l’ingresso.'); await stopCamera(); return }
        } catch { /* Il frame successivo può essere letto normalmente. */ }
        frame.current = requestAnimationFrame(() => void scan())
      }
      frame.current = requestAnimationFrame(() => void scan())
    } catch {
      setCameraMessage('Fotocamera non disponibile o permesso negato. Inserisci il codice manualmente.')
      await stopCamera()
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!ticket.trim() || !gate || !edition) return
    setSending(true); setError(''); setResult(null)
    eventId.current ??= crypto.randomUUID()
    readAt.current ??= new Date().toISOString()
    try {
      const response = await api<GateResult>('/accessi', { method: 'POST', body: JSON.stringify({ eventId: eventId.current, edizione: Number(edition), varco: gate, lettoIl: readAt.current, codiceBiglietto: ticket.trim() }) }, 'exhibitor')
      setResult(response)
      eventId.current = null
      readAt.current = null
      setTicket('')
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setError('Sessione non valida o scaduta. Accedi nuovamente con un account staff o direzione.')
      else setError(e instanceof Error ? e.message : 'Lettura non registrata. Controlla la connessione e riprova.')
    } finally { setSending(false) }
  }

  return <section className="access-page">
    <div className="page-heading"><div><p className="eyebrow">OPERATIVITÀ · 07</p><h2>Verifica biglietti e accessi</h2><p className="intro">Leggi il QR al varco: l’API verifica il ticket e registra anche gli ingressi rifiutati, senza conservare il codice in chiaro.</p></div><span className="live-indicator"><i /> CONTROLLO VARCO</span></div>
    {error && <p className="alert alert--error" role="alert">{error}</p>}
    <div className="access-grid">
      <form className="panel stack-form" onSubmit={(e) => void submit(e)}>
        <div className="panel-heading"><div><p className="eyebrow">NUOVA LETTURA</p><h3>Dettagli del controllo</h3></div></div>
        <label>Edizione<select value={edition} onChange={(e) => { setEdition(e.target.value); eventId.current = null; readAt.current = null }} required>{editions.map((item) => <option key={item.anno} value={item.anno}>{item.anno}</option>)}</select></label>
        <label>Varco<select value={gate} onChange={(e) => { setGate(e.target.value); eventId.current = null; readAt.current = null }} required><option value="">Seleziona un varco</option>{gates.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label>Codice biglietto / QR<input value={ticket} onChange={(e) => { setTicket(e.target.value); eventId.current = null; readAt.current = null }} required autoComplete="off" maxLength={240} placeholder="Scansiona o inserisci il codice" /></label>
        <button className="button button--outline button--wide" type="button" onClick={() => cameraOn ? void stopCamera() : void startCamera()}>{cameraOn ? 'Spegni fotocamera' : 'Attiva lettore QR'}</button>
        <div className={`camera-window access-camera ${cameraOn ? 'camera-window--active' : ''}`}><video ref={video} muted playsInline aria-label="Anteprima lettore QR" />{!cameraOn && <p>Anteprima fotocamera QR</p>}</div>
        {cameraMessage && <p className="form-note" role="status">{cameraMessage}</p>}
        <button className="button button--lime button--wide" type="submit" disabled={sending || !ticket.trim() || !gate}>{sending ? 'Verifica in corso…' : 'Verifica e registra accesso'}</button>
        <p className="form-note">Il sistema decide l’esito: non è possibile forzare l’ingresso dal browser.</p>
      </form>
      <section className="panel access-outcome" aria-live="polite">
        <p className="eyebrow">ESITO DEL VARCO</p>
        {!result ? <><div className="result-placeholder">—</div><h3>In attesa di una lettura</h3><p className="muted">L’esito, il motivo di rifiuto e il numero di persone appariranno qui dopo la verifica.</p></> : <>
          <span className={`access-verdict ${result.esito === 'INGRESSO' ? 'access-verdict--ok' : 'access-verdict--no'}`}>{result.esito === 'INGRESSO' ? 'INGRESSO CONSENTITO' : 'INGRESSO RIFIUTATO'}</span>
          <h3>{result.esito === 'INGRESSO' ? 'Biglietto valido' : MOTIVI[result.motivoRifiuto ?? ''] ?? 'Accesso non consentito'}</h3>
          <p>{result.esito === 'INGRESSO' ? `${result.persone} ${result.persone === 1 ? 'persona autorizzata' : 'persone autorizzate'}` : 'Nessuna persona ammessa con questa lettura.'}</p>
          <dl className="access-details"><div><dt>Varco</dt><dd>{gate}</dd></div><div><dt>Ora</dt><dd>{new Date(result.lettoIl).toLocaleString('it-IT')}</dd></div><div><dt>Riferimento evento</dt><dd>{result.eventId}</dd></div></dl>
        </>}
      </section>
    </div>
    <div className="panel exception-panel">
      <h3>Cosa fare se l’accesso non viene confermato</h3>
      <ul>
        <li><strong>Biglietto non valido per l’edizione.</strong> Controlla il codice QR e l’edizione selezionata. Se il problema persiste, indirizza il visitatore all’assistenza.</li>
        <li><strong>Biglietto già utilizzato.</strong> L’accesso è stato rifiutato. Se il visitatore contesta l’esito, chiedi una verifica al responsabile del varco.</li>
        <li><strong>Biglietto valido per un’altra giornata.</strong> Controlla la data riportata sul biglietto.</li>
        <li><strong>Connessione interrotta o sessione scaduta.</strong> Ripristina la connessione o accedi di nuovo, quindi ripeti la verifica. Attendi la conferma prima di far entrare il visitatore.</li>
      </ul>
    </div>
  </section>
}
