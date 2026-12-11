const SOURCE_LABELS: Record<string, string> = {
  BIGLIETTERIA: 'Biglietteria',
  CONTRATTI: 'Contratti',
  CONTATTI_STAND: 'Contatti agli stand',
  LEAD_MAGNET: 'Lead magnet',
  SCANSIONI_STAND: 'Scansioni agli stand',
  TORNELLI: 'Letture ai varchi',
}

export const DIMENSION_LABELS: Record<string, string> = {
  area: 'Area',
  codiceStand: 'Stand',
  codice_stand: 'Stand',
  giornata: 'Giornata',
  idEspositore: 'Espositore',
  idLeadMagnet: 'Lead magnet',
  interesse: 'Interesse',
  padiglione: 'Padiglione',
  tipo: 'Tipo',
  titolo: 'Titolo',
  varco: 'Varco',
}

export function readableLabel(code: string) {
  const label = code.replaceAll('_', ' ').toLocaleLowerCase('it-IT')
  return label.charAt(0).toLocaleUpperCase('it-IT') + label.slice(1)
}

export function sourceLabel(code: string) {
  return SOURCE_LABELS[code] ?? readableLabel(code)
}
