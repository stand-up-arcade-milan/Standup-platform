import { createRootRoute, Link, Outlet, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { AuthProvider, useAuth } from '../components/AuthProvider'

/** Shared page frame; future screens can be nested under this layout. */
export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: () => <p className="notice">Schermata non trovata.</p>,
})

const RUOLI_LABEL: Record<string, string> = {
  DIREZIONE: 'Direzione',
  COMMERCIALE: 'Commerciale',
  STAFF: 'Staff',
  ESPOSITORE: 'Espositore',
  AMMINISTRATORE: 'Amministratore',
}

type NavItem = { to: string; label: string; roles: string[] }

const NAV: NavItem[] = [
  { to: '/pannello-controllo', label: 'Cruscotto', roles: ['DIREZIONE', 'AMMINISTRATORE'] },
  { to: '/operativita', label: 'Operatività evento', roles: ['STAFF', 'DIREZIONE', 'AMMINISTRATORE'] },
  { to: '/commerciale', label: 'Commerciale', roles: ['COMMERCIALE', 'AMMINISTRATORE'] },
  { to: '/espositore', label: 'Area espositore', roles: ['ESPOSITORE', 'AMMINISTRATORE'] },
  { to: '/scansione', label: 'Scansione stand', roles: ['STAFF', 'ESPOSITORE'] },
  { to: '/accessi', label: 'Varchi', roles: ['STAFF', 'DIREZIONE', 'AMMINISTRATORE'] },
  { to: '/report', label: 'Report', roles: ['DIREZIONE', 'AMMINISTRATORE', 'COMMERCIALE'] },
]

function RootLayout() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  )
}

/** Voci pubbliche raccolte in due tendine, come nei siti dei festival. */
const MENU_PUBBLICO = [
  {
    etichetta: 'Il festival',
    voci: [
      { to: '/calendario', label: 'Calendario', nota: 'Le giornate dell’edizione' },
      { to: '/sede', label: 'Sede', nota: 'Dove si tiene e come arrivare' },
      { to: '/espositori', label: 'Espositori', nota: 'Chi trovi in fiera' },
    ],
  },
  {
    etichetta: 'Partecipa',
    voci: [
      { to: '/biglietteria', label: 'Biglietteria', nota: 'Acquista il biglietto' },
      { to: '/registrazione', label: 'Registrati', nota: 'Per i visitatori' },
      { to: '/richiesta-stand', label: 'Richiedi uno stand', nota: 'Per gli espositori' },
    ],
  },
] as const

/** Tendina del menu: si apre al clic, si chiude con Esc o cliccando fuori. */
function Tendina({ etichetta, voci }: { etichetta: string; voci: readonly { to: string; label: string; nota: string }[] }) {
  const [aperta, setAperta] = useState(false)
  const contenitore = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!aperta) return
    function fuori(evento: MouseEvent) {
      if (!contenitore.current?.contains(evento.target as Node)) setAperta(false)
    }
    function esc(evento: KeyboardEvent) {
      if (evento.key === 'Escape') setAperta(false)
    }
    document.addEventListener('mousedown', fuori)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fuori)
      document.removeEventListener('keydown', esc)
    }
  }, [aperta])

  return (
    <div className="tendina" ref={contenitore}>
      <button type="button" className="tendina__bottone" aria-expanded={aperta} onClick={() => setAperta((stato) => !stato)}>
        {etichetta}<span aria-hidden="true" className="tendina__freccia">▾</span>
      </button>
      {aperta && (
        <div className="tendina__pannello">
          {voci.map((voce) => (
            <Link key={voce.to} to={voce.to} onClick={() => setAperta(false)}>
              <strong>{voce.label}</strong>
              <small>{voce.nota}</small>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

function Shell() {
  const { session, logout, successMessage } = useAuth()
  const navigate = useNavigate()
  const role = session?.role ?? null
  const visible = NAV.filter((item) => role && item.roles.includes(role))

  return (
    <div className="shell">
      <a className="skip-link" href="#main-content">Vai al contenuto</a>
      <header className="topbar">
        <div>
          {/* Il titolo riporta alla home senza ricaricare la pagina, quindi la sessione resta aperta. */}
          <h1><Link to="/" className="brand-link">ARCADE MILANO</Link></h1>
          <p className="slogan">Entra, scegli, gioca</p>
        </div>
        <nav aria-label="Navigazione principale">
          {MENU_PUBBLICO.map((gruppo) => (
            <Tendina key={gruppo.etichetta} etichetta={gruppo.etichetta} voci={gruppo.voci} />
          ))}
          {/* La mappa resta diretta: in fiera si apre di continuo, e un clic in piu si sente. */}
          <Link to="/mappa" activeProps={{ className: 'active' }}>Mappa</Link>
          {visible.map((item) => (
            <Link key={item.to} to={item.to} activeProps={{ className: 'active' }}>
              {item.label}
            </Link>
          ))}
          {session ? (
            <span className="session-chip">
              <span className="session-role">{RUOLI_LABEL[session.role] ?? session.role}</span>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  logout()
                  void navigate({ to: '/accesso' })
                }}
              >
                Esci
              </button>
            </span>
          ) : (
            <Link to="/accesso" activeProps={{ className: 'active' }}>Accedi</Link>
          )}
        </nav>
      </header>
      {successMessage && <p className="alert alert--success" role="status">{successMessage}</p>}
      <main id="main-content">
        <Outlet />
      </main>
      <footer className="site-footer">
        <span>ARCADE MILANO 2026</span>
        <span className="footer-organized"><span className="brand-mark">S</span>Powered by Stand Up</span>
        <span>Un'unica piattaforma, dati condivisi.</span>
        <Link to="/" className="footer-link">Home</Link>
      </footer>
    </div>
  )
}
