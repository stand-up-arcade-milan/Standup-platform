const base = '/api/v1'
// Una sola sessione per tutte le schermate: il token rilasciato da /accesso vale per ogni ruolo.
// Il parametro kind resta per compatibilità con le chiamate esistenti, ma punta sempre alla stessa chiave.
const sessionTokenKey = 'standup.session.token'
const legacyTokenKeys = ['standup.exhibitor.token', 'standup.internal.token']

export type ApiProblem = {
  code?: string
  detail?: string
  title?: string
  status?: number
}

export class ApiError extends Error {
  status: number
  code?: string

  constructor(status: number, problem?: ApiProblem) {
    super(problem?.detail ?? problem?.title ?? `Richiesta non riuscita (${status})`)
    this.status = status
    this.code = problem?.code
  }
}

export type TokenKind = 'exhibitor' | 'internal'

export function saveToken(_kind: TokenKind, value: string) {
  sessionStorage.setItem(sessionTokenKey, value)
  for (const key of legacyTokenKeys) sessionStorage.removeItem(key)
}

export function readToken(_kind: TokenKind) {
  return sessionStorage.getItem(sessionTokenKey)
}

export function clearToken(_kind: TokenKind) {
  sessionStorage.removeItem(sessionTokenKey)
  for (const key of legacyTokenKeys) sessionStorage.removeItem(key)
}

export async function api<T>(path: string, options: RequestInit = {}, tokenKind?: TokenKind): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const token = tokenKind ? readToken(tokenKind) : null
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(`${base}${path}`, { ...options, headers })
  if (response.status === 204) return undefined as T
  const body = await response.json().catch(() => undefined)
  if (!response.ok) throw new ApiError(response.status, body as ApiProblem | undefined)
  return body as T
}

export async function downloadFile(path: string, filename: string, tokenKind: TokenKind) {
  const headers = new Headers()
  const token = readToken(tokenKind)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(`${base}${path}`, { headers })
  if (!response.ok) {
    const problem = await response.json().catch(() => undefined)
    throw new ApiError(response.status, problem as ApiProblem | undefined)
  }
  const blob = await response.blob()
  const objectUrl = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  link.rel = 'noopener'
  link.click()
  URL.revokeObjectURL(objectUrl)
}

export function query(values: Record<string, string | number | boolean | undefined>) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && String(value).length) params.set(key, String(value))
  }
  return params.size ? `?${params}` : ''
}

export function formatEuro(value?: number | null) {
  if (value == null) return 'Non disponibile'
  return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(value)
}

export function formatDate(value?: string | null) {
  if (!value) return 'Non disponibile'
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? value : new Intl.DateTimeFormat('it-IT', { dateStyle: 'medium' }).format(date)
}
