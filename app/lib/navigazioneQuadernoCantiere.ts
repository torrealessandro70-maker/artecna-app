type Cantiere = { id?: string; origine_preventivo_id?: string | null; preventivo_contrattuale_id?: string | null }
type Preventivo = { id?: string; cantiere_id?: string | null; sopralluogo_id?: string | null }

// Explicit IDs only: a customer/site name is not an association.
export function sopralluoghiDelCantiere<T extends { id?: string }>(cantiere: Cantiere, sopralluoghi: readonly T[], preventivi: readonly Preventivo[]): T[] {
  if (!cantiere.id) return []
  const riferimenti = new Set([cantiere.origine_preventivo_id, cantiere.preventivo_contrattuale_id].filter(Boolean))
  const ids = new Set(preventivi.filter(p => p.cantiere_id
    ? p.cantiere_id === cantiere.id
    : !!p.id && riferimenti.has(p.id)).map(p => p.sopralluogo_id).filter(Boolean))
  return sopralluoghi.filter(s => !!s.id && ids.has(s.id))
}

// Lo stato locale dà una preferenza, non limita l’accesso al Quaderno.
type Visita = { id?: string; data_sopralluogo?: string | null; created_at?: string | null }
export function sopralluogoDiretto<T extends Visita>(collegati: readonly T[], attivi: unknown): T | null {
  const validi = collegati.filter(s => s.id)
  if (validi.length <= 1) return validi[0] ?? null
  const attuali = new Set(Array.isArray(attivi) ? attivi : [])
  const data = (s: Visita) => s.data_sopralluogo || s.created_at?.slice(0, 10) || ''
  return validi.sort((a, b) => Number(attuali.has(b.id)) - Number(attuali.has(a.id)) ||
    data(b).localeCompare(data(a)) || (b.created_at || '').localeCompare(a.created_at || '') ||
    a.id!.localeCompare(b.id!))[0]
}
