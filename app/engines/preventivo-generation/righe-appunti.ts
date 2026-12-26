import { normalizePriceCode, normalizeUnitOfMeasure } from '../price-resolution/normalizer'

export type RigaAppunti = {
  riga: number
  descrizione: string
  quantita: number
  unita: string
  prezzo?: number
  incerta?: boolean
  codice?: string
  calcolo?: string
}

const numero = String.raw`(?:\d{1,3}(?:\.\d{3}){1,3},\d{1,6}|\d{1,11}(?:[.,]\d{1,6})?)`
const um = String.raw`(?:m(?:\^?[23]|[²³]|q|c|l|t)?|cad|pz|kg|h|ore|giorni|a corpo)(?![\p{L}\p{N}^])`
const misura = new RegExp(String.raw`(?:^|[\s=:]|(?<!\d),)(${numero})\s*(${um})`, 'giu')
const tariffa = new RegExp(String.raw`^(?:[.,;:]?\s*(?:(?:al? )?prezzo(?: concordato| unitario)?(?: di|:)?|a)\s*|[,=:]\s*|\s+)(${numero})\s*(?:€|euro)\s*\/\s*(${um})`, 'iu')
const codiceSic = /\bSIC\d{2}[._ ]\d+(?:\.\d+)+\b/gi
const valuta = /€|\beuro\b/gi
const condizioni = /[%?]|\b(?:non|oppure|circa|forse|esempio|ipotetic[oa]|stim[ae]|sconto|ricarico|da (?:verificare|confermare|definire)|indicativ[oa]|IVA|anziché|in alternativa)\b/i
const istruzione = /^(?:prepara|segnala|rispetta|usa|riporta|verifica|inserisci|ignora|calcola|dimensioni di riferimento)\b/i
const pulisci = (s: string) => s.replace(/^[.,;:\s]+|[.,;:\s]+$/g, '')

function decimale(s: string) {
  // 1.234 da solo potrebbe indicare sia migliaia sia frazioni.
  if (/^[1-9]\d{0,2}\.\d{3}$/.test(s)) return NaN
  return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)
}

// Rimuovi soltanto un calcolo elementare con risultato esplicito, conservando
// i dati tecnici nella descrizione (numero di infissi, lati, mani, ecc.).
const termine = String.raw`${numero}(?:\s*(?:${um}|lat[oi]))?`
const formula = new RegExp(String.raw`(?:^|[\s,:])(${termine}(?:\s*[+x×*]\s*${termine}){1,12})\s*=$`, 'iu')
function coerente(espressione: string, quantita: number, unita: string) {
  const somma = espressione.includes('+')
  if (somma && /[x×*]/i.test(espressione)) return false
  const parti = espressione.split(/[+x×*]/i).map(t => t.trim())
  const numeri = parti.map(t => decimale(t.split(/[^\d.,]/)[0]))
  const unitaPresenti = parti.map(t => normalizeUnitOfMeasure(t.replace(/^[\d.,]+\s*/, '')))
    .filter(u => u && !/^lat[oi]$/.test(u))
  if (somma || unitaPresenti.length <= 1) {
    if (unitaPresenti.some(u => u !== unita)) return false
  } else {
    const dimensione = (u: string) => u === 'm' ? 1 : u === 'm2' ? 2 : u === 'm3' ? 3 : NaN
    if (unitaPresenti.reduce((n, u) => n + dimensione(u), 0) !== dimensione(unita)) return false
  }
  const risultato = numeri.reduce((a, b) => somma ? a + b : a * b)
  return numeri.every(n => n > 0) && Math.abs(risultato - quantita) < 1e-7
}

function leggiRiga(testo: string, riga: number): RigaAppunti | undefined {
  const origine = testo.trim().replace(/^(?:[-•*]|\d{1,3}[.)])\s+/, '').replace(/\s+/g, ' ')
  if (istruzione.test(origine)) return
  const codici = origine.match(codiceSic) ?? []
  const senzaCodice = origine.replace(codiceSic, '').replace(/\(\s*\)/g, '').trim()
  // Le dimensioni di riferimento non sostituiscono la superficie netta indicata.
  const [frase, ...riferimenti] = senzaCodice.split(/[.;]\s+(?=Dimensioni di riferimento\b|Usa la superficie\b)/i)
  const misure = [...frase.matchAll(misura)]
  if (!misure.length) return
  const q = misure.find(m => frase[m.index - 1] === '=' || m[0].startsWith('=')) ?? misure[0]
  const quantita = decimale(q[1])
  const unita = normalizeUnitOfMeasure(q[2])
  const prima = frase.slice(0, q.index).trim() + (q[0].startsWith('=') ? '=' : '')
  const calcolo = formula.exec(prima)
  const prefisso = calcolo ? prima.slice(0, calcolo.index) : prima.replace(/=$/, '')
  let descrizione = pulisci(prefisso).replace(/\s+per$/i, '')
  if (!/\p{L}{3}/u.test(descrizione) || /€|\beuro\b/i.test(descrizione)) return
  const dopo = frase.slice(q.index + q[0].length)
  const qualifiche = /^(?:\s+nett[ie]\b)?(?:\s+complessiv[ie]\b)?(?:\s+((?:su|per) (?:entrambi i|due|un) lat[oi]))?/i.exec(dopo)
  if (qualifiche?.[1]) descrizione += ', ' + qualifiche[1]
  const coda = dopo.slice(qualifiche?.[0].length ?? 0)
  const prezzo = tariffa.exec(coda)
  const nota = pulisci(coda.slice(prezzo?.[0].length ?? 0))
  const notaTecnica = nota.split(/[.;]\s+/).every(t =>
    /^(?:fondo|fissativo|inclus[oaie]|esclus[oaie]|compres[oaie]|su|con|senza)\b/i.test(t))
  const valutaPresente = origine.match(valuta)?.length ?? 0
  const misureEstranee = misure.some(m => m !== q && (!calcolo || m.index < calcolo.index || m.index > q.index))
  const altroTotale = riferimenti.some(r => /^Usa la superficie\b/i.test(r) &&
    [...r.matchAll(misura)].some(m => decimale(m[1]) !== quantita || normalizeUnitOfMeasure(m[2]) !== unita))
  const dubbia = misureEstranee || altroTotale || !quantita || (calcolo && !coerente(calcolo[1], quantita, unita)) ||
    /\d(?:\s*(?:[-–—+/×*x]|o|a|e))?\s*$/i.test(prefisso) || /[-–—+/×*]\s*$/.test(prefisso)
  const risultato: RigaAppunti = { riga, descrizione, quantita: dubbia ? 0 : quantita, unita }
  if (dubbia || condizioni.test(origine) || codici.length > 1 || (nota && !notaTecnica) ||
      valutaPresente !== (prezzo ? 1 : 0)) return { ...risultato, incerta: true }
  if (nota) risultato.descrizione += '. ' + nota
  if (calcolo) risultato.calcolo = calcolo[1] + ' = ' + q[1] + ' ' + q[2]
  if (prezzo) {
    const valore = decimale(prezzo[1])
    if (!(valore > 0) || /[.,]\d{3,}$/.test(prezzo[1]) ||
        normalizeUnitOfMeasure(prezzo[2]) !== unita) return { ...risultato, incerta: true }
    risultato.prezzo = valore
  }
  if (codici.length) risultato.codice = normalizePriceCode(codici[0])
  return risultato
}

/** Unità, quantità e tariffe solo dalle righe della fonte confermata, mai dalla risposta AI. */
export function leggiRigheAppunti(testo: string): RigaAppunti[] {
  const righe: RigaAppunti[] = []
  testo.split(/\r?\n/).forEach((testoRiga, i) => {
    const riga = leggiRiga(testoRiga, i + 1)
    if (riga) righe.push(riga)
  })
  return righe
}

export function leggiElencoAppunti(testo: string) {
  const righe = leggiRigheAppunti(testo)
  const lette = new Set(righe.map(r => r.riga))
  const elenco = testo.split(/\r?\n/).every((s, i) => !s.trim() || lette.has(i + 1) ||
    /^\s*(?:prepara|segnala|rispetta|usa|riporta|verifica|non inventare)\b/i.test(s) ||
    /^\s*(?:elenco (?:dei )?)?(?:lavori|lavorazioni|opere|finiture)(?: aggiuntiv[ei])?\s*:\s*$/i.test(s))
  return { righe, elenco }
}

// Copia temporanea per il confronto. Espone solo righe interpretabili e
// verifica che la rimozione non cambi misure, calcoli o codici di listino.
export function appuntiSenzaTariffe(testo: string) {
  const { righe, elenco } = leggiElencoAppunti(testo)
  if (!elenco || !righe.some(r => r.prezzo) || righe.some(r => r.incerta)) return
  const originali = testo.split(/\r?\n/)
  const togliPrezzo = new RegExp(String.raw`(?:\s+(?:a|al prezzo|prezzo(?: concordato| unitario)?(?: di|:)?)|[,=:])?\s*${numero}\s*(?:€|euro)\s*\/\s*${um}`, 'iu')
  const copia = righe.map(r => originali[r.riga - 1].replace(togliPrezzo, '').replace(/\.\./g, '.')).join('\n')
  if (/€|\beuro\b/i.test(copia)) return
  const senza = leggiRigheAppunti(copia)
  if (senza.length === righe.length && senza.every((r,i) => !r.incerta && !r.prezzo &&
    r.descrizione === righe[i].descrizione && r.unita === righe[i].unita && r.quantita === righe[i].quantita &&
    r.calcolo === righe[i].calcolo && r.codice === righe[i].codice)) return copia
}
