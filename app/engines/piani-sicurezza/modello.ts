import { estraiCampi } from './estrai'
import type { Campi, DocumentoLetto, TipoPiano } from './piano'

const comuni = ['impresa', 'sede', 'datore', 'rspp', 'rls', 'medico']
const nota = 'Dati aziendali di un piano precedente. Verifica che impresa e incarichi siano ancora attuali.'
const forma = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export function datiAzienda(testo: string): Campi {
  // Nessun dato del vecchio sito e nessun nominativo tratto da una firma.
  const { valori } = estraiCampi('pos', testo, {})
  const out: Campi = {}
  for (const k of comuni) {
    const vv = valori[k] || []
    const candidati = vv.filter(v => v.length <= 280 && !/[\n|<>]/.test(v) &&
      !/\b(?:firma|presa visione|consultazione|in attesa|da verificare|propost[oa]|sospes[oa]|cantiere|committente|approvazione|nomina da)\b/i.test(v))
    if (candidati.length === 1) out[k] = candidati[0]
  }
  return out
}

export function creaModello(righe: Campi[], tipo: TipoPiano, impresa: string): DocumentoLetto {
  const aziende = righe.map(r => r.impresa).filter(Boolean)
  const compatibile = (a: string, b: string) => {
    const marchio = (s: string) => s.split(/\s+(?:di|–|-|·|p\.?iva)\s+/i)[0]
    return forma(marchio(a)) === forma(marchio(b))
  }
  if (!aziende.length || aziende.length !== righe.length)
    throw Error('Impresa non identificata in tutti i piani. Importa un documento con la ragione sociale esplicita.')
  if (aziende.some(v => !compatibile(v, impresa || aziende[0])))
    throw Error('L’impresa del piano precedente non coincide con quella della scheda. Verifica la ragione sociale.')
  const valori: Record<string, string[]> = {}
  const avvisi = [nota]
  for (const k of (tipo === 'pos' ? comuni : comuni.slice(0, 3))) {
    const distinti = new Map<string, string>()
    for (const r of righe) {
      const v = r[k]
      if (typeof v === 'string' && v.trim() && v.length <= 280 && !/[\n|<>]/.test(v)) distinti.set(forma(v), v)
    }
    const elenco = [...distinti.values()]
    if (elenco.length) valori[k] = elenco
    if (elenco.length > 1) avvisi.push('I piani riportano valori diversi. Controlla l’originale e scegli il dato corretto.')
  }
  return { nome: 'Piano precedente · solo impresa', valori, avvisi }
}

// Per l'eventuale riuso sullo stesso dispositivo si conservano solo dati univoci.
export function perDispositivo(modello: DocumentoLetto) {
  const v: Campi = {}
  for (const k of comuni) if (modello.valori[k]?.length === 1) v[k] = modello.valori[k][0]
  if (!v.impresa) throw Error('Verifica l’impresa prima di ricordare il profilo.')
  return JSON.stringify(v)
}

export function profiloLocale(raw: string): Campi {
  const x = JSON.parse(raw)
  if (!x || Array.isArray(x) || !x.impresa || Object.entries(x).some(([k, v]) =>
    !comuni.includes(k) || typeof v !== 'string' || v.length > 280 || /[\n|<>]/.test(v))) throw Error('Profilo non valido.')
  return x
}
