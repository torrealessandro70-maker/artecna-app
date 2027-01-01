export const colonneFatture = [
  ['data_fattura', 'Data'],
  ['numero_fattura', 'Numero'],
  ['fornitore', 'Fornitore'],
  ['importo_totale', 'Totale'],
  ['stato', 'Stato'],
  ['nome_file', 'File'],
] as const

export type CampoFatture = typeof colonneFatture[number][0]
export type OrdineFatture = { campo: CampoFatture; direzione: 'asc' | 'desc' }

const iniziale: OrdineFatture = { campo: 'data_fattura', direzione: 'desc' }
const chiave = (utenteId: string) => 'artecna:fatture-fornitori:ordine:v1:' + utenteId

export function leggiOrdineFatture(utenteId: string): OrdineFatture {
  if (!utenteId || typeof window === 'undefined') return iniziale
  try {
    const testo = window.localStorage.getItem(chiave(utenteId))
    if (!testo) return iniziale
    const { campo, direzione } = JSON.parse(testo)
    const colonna = colonneFatture.find(([nome]) => nome === campo)
    if (colonna && (direzione === 'asc' || direzione === 'desc')) {
      return { campo: colonna[0], direzione }
    }
  } catch {
    // Preferenza illeggibile o memoria del browser disabilitata.
  }
  return iniziale
}

// Scrivi solo al clic, mai all'apertura o alla rilettura delle fatture.
export function cambiaOrdineFatture(utenteId: string, attuale: OrdineFatture, campo: CampoFatture): OrdineFatture {
  const direzione = attuale.campo === campo && attuale.direzione === 'asc' ? 'desc' : 'asc'
  const nuovo: OrdineFatture = { campo, direzione }
  if (utenteId && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(chiave(utenteId), JSON.stringify(nuovo))
    } catch {
      // L'ordinamento in memoria funziona anche se la scrittura è bloccata.
    }
  }
  return nuovo
}
