/// <reference types="vite/client" />

// Vite provides browser-side module declarations for CSS and static assets.

interface ImportMetaEnv {
  /** Pagina di acquisto della biglietteria ufficiale; se assente il pulsante resta disattivato. */
  readonly VITE_BIGLIETTERIA_URL?: string
}
