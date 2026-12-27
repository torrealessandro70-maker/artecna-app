// Le coordinate di modelli, aperture, computi e scene sono sempre in metri.
// La preferenza riguarda solo scrittura e lettura delle quote lineari.
const key = 'artecna.quaderno3d.unita.v1'
const factors = { m: 1, cm: 100, mm: 1000 }
const valid = value => typeof value === 'string' && Object.hasOwn(factors, value)
let current = 'cm'
try {
  const saved = globalThis.localStorage?.getItem(key)
  if (valid(saved)) current = saved
} catch { /* Il disegno funziona anche quando il browser blocca le preferenze. */ }

export const unit = () => current
export function setUnit(value) {
  if (!valid(value)) throw Error('Scegli m, cm oppure mm.')
  current = value
  try {
    if (!globalThis.localStorage) return false
    globalThis.localStorage.setItem(key, value)
    return true
  } catch { return false }
}

// Un suffisso esplicito vale per la singola coordinata. Nessun separatore
// delle migliaia nei campi modificabili: virgola e punto sono decimali.
export function parseLength(text, defaultUnit = current) {
  const parts = /^([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+))\s*(mm|cm|m)?$/i.exec(String(text).trim())
  if (!parts) return NaN
  const u = parts[2]?.toLowerCase() || defaultUnit
  const value = Number(parts[1].replace(',', '.'))
  return valid(u) && Number.isFinite(value) ? value / factors[u] : NaN
}

const formats = {
  m: new Intl.NumberFormat('it-IT', { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 5 }),
  cm: new Intl.NumberFormat('it-IT', { useGrouping: false, maximumFractionDigits: 3 }),
  mm: new Intl.NumberFormat('it-IT', { useGrouping: false, maximumFractionDigits: 2 }),
}
export const formatLength = metres => formats[current].format(metres * factors[current])
export const lengthText = metres => formatLength(metres) + ' ' + current
export const areaText = area => area.toLocaleString('it-IT', {minimumFractionDigits: 2, maximumFractionDigits: 3}) + ' m²'
