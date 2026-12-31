import { xmlFattura } from '../fatture/documento-fiscale'
import { leggiFilePiano } from '../piani-sicurezza/leggi-file'

type Riga = { riga: number; descrizione: string; quantita: number; unita: string; costo: number }
type Lettura = {
  tipo: 'scontrino' | 'fattura'; riferimento: string; impronta: string
  righe: Riga[]; avviso: string; testo: string
}

const limite = 100
const nonMateriale = /\b(?:sub[\s-]?totale|total[ei]|tot\.?|iva|imponibile|imposta|aliquota|pagat[oa]|pagament[io]|contant[ie]|bancomat|carta(?=\s*(?:$|\d|€|di credito|di debito|credito|debito|elettronica|visa|mastercard))|resto|bonifico|POS|importo|corrispettivo|scont[oi]|abbuon[oi]|arrotondament[oi]|rimborso|reso|storno|acconto|saldo|bollo|ritenuta|scadenza|fattura|documento|scontrino|codice fiscale|telefono|IBAN|netto|lordo|ricevuto|incassato|da pagare|addebitato|cambio|somma|codice lotteria)\b/i
const credito = /\b(?:TD0[48]|nota\s+(?:di\s+)?credito|nota\s+di\s+accredito|credit\s+note)\b/i
const pulisci = (s: string) => s.replace(/[\s|]+/g, ' ').trim()

function verificaValuta(valuta: string) {
  if (valuta && valuta !== 'EUR') throw Error('Per questo intervento scegli un documento in euro.')
}

function verificaTipo(tipo: string) {
  if (credito.test(tipo)) throw Error('Le note di credito si gestiscono nel Registro fatture.')
}

// Il punto delle migliaia italiano non è un separatore decimale.
// L’arrotondamento si esegue sul totale riga, anche per XML con otto decimali.
function importo(testo: string) {
  const valore = /^\d{1,3}(?:\.\d{3})+,\d{2}$/.test(testo) ? testo.replace(/\./g, '') : testo
  const m = /^(\d{1,12})(?:[.,](\d{1,8}))?$/.exec(valore)
  if (!m) return NaN
  const decimali = (m[2] || '').padEnd(3, '0')
  const centesimi = Number(m[1]) * 100 + Number(decimali.slice(0, 2)) + Number(decimali[2] >= '5')
  return centesimi <= 99999999999 ? centesimi / 100 : NaN
}

function proponibile(r: Riga) {
  return r.descrizione.length > 0 && r.descrizione.length <= 350 && !nonMateriale.test(r.descrizione)
    && r.unita.length <= 16 && r.quantita > 0 && r.quantita <= 1e6
    && Number(r.quantita.toFixed(6)) === r.quantita && r.costo > 0
}

function daXml(bytes: ArrayBuffer, nome: string): Omit<Lettura, 'impronta'> {
  const inizio = new Uint8Array(bytes, 0, Math.min(256, bytes.byteLength))
  const codifica = inizio[0] === 255 && inizio[1] === 254 ? 'utf-16le'
    : inizio[0] === 254 && inizio[1] === 255 ? 'utf-16be'
    : /^\s*<\?xml[^>]+encoding\s*=\s*['"](?:iso-8859-1|windows-1252)['"]/i.test(new TextDecoder().decode(inizio))
      ? 'windows-1252' : 'utf-8'
  let fonte: string
  try { fonte = new TextDecoder(codifica, { fatal: true }).decode(bytes) }
  catch { throw Error('Codifica XML non leggibile. Scegli la fattura originale.') }
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|\0/i.test(fonte)) throw Error('Riferimenti XML non ammessi.')
  const xml = xmlFattura(fonte)
  const elementi = (n: Element | Document, campo: string) => n.getElementsByTagNameNS('*', campo)
  const leggi = (n: Element, campo: string) => elementi(n, campo)[0]?.textContent?.trim() || ''
  const testata = elementi(xml, 'DatiGeneraliDocumento')
  const cedente = elementi(xml, 'CedentePrestatore')[0]
  if (xml.documentElement.localName !== 'FatturaElettronica' || testata.length !== 1 || !cedente)
    throw Error('Scegli una fattura elettronica XML completa.')
  const tipo = leggi(testata[0], 'TipoDocumento')
  if (!/^TD\d{2}$/.test(tipo) || elementi(xml, 'TipoDocumento').length !== 1) throw Error('Tipo documento XML non valido.')
  verificaTipo(tipo)
  verificaValuta(leggi(testata[0], 'Divisa'))
  const numero = leggi(testata[0], 'Numero')
  const data = leggi(testata[0], 'Data').split('-').reverse().join('/')
  const fornitore = leggi(cedente, 'Denominazione') || [leggi(cedente, 'Nome'), leggi(cedente, 'Cognome')].join(' ').trim()
  const riferimento = pulisci([numero, data, fornitore].filter(Boolean).join(' · ') || nome).slice(0, 180)
  const righe: Riga[] = [], testo: string[] = []
  const linee = Array.from(elementi(xml, 'DettaglioLinee'))
  const numeri = new Set<number>()
  let limitato = false
  for (const [indice, linea] of linee.entries()) {
    const n = Number(leggi(linea, 'NumeroLinea') || indice + 1)
    if (!Number.isInteger(n) || n < 1 || n > 900000 || numeri.has(n)) throw Error('Numerazione delle righe XML ambigua. Controlla la fattura.')
    numeri.add(n)
    const descrizione = pulisci(leggi(linea, 'Descrizione'))
    const quantita = leggi(linea, 'Quantita') || '1', unita = leggi(linea, 'UnitaMisura') || 'PZ'
    const totale = leggi(linea, 'PrezzoTotale')
    // Non restituire XML, allegati o anagrafiche nella trascrizione di supporto.
    if (testo.length < 500) testo.push([n, descrizione, quantita, unita, totale].join(' · '))
    const r = { riga: n, descrizione, quantita: Number(quantita.replace(',', '.')), unita, costo: importo(totale) }
    if (!/^\d+(?:[.,]\d+)?$/.test(quantita) || !proponibile(r) || leggi(linea, 'PrezzoUnitario').startsWith('-')
      || /^(SC|PR|AB)$/.test(leggi(linea, 'TipoCessionePrestazione'))) continue
    if (righe.length === limite) { limitato = true; break }
    righe.push(r)
  }
  return { tipo: 'fattura', riferimento, righe, testo: testo.join('\n').slice(0, 150000),
    avviso: ['Totali di riga XML al netto dell’IVA. Controlla quantità, unità e costi.',
      limitato ? 'Proposte limitate a 100 righe.' : righe.length !== linee.length ? 'Alcune righe non sono state proposte.' : '',
      !righe.length ? 'Nessun materiale riconosciuto. Puoi inserirlo a mano.' : ''].filter(Boolean).join(' ') }
}

// Foto e PDF presentano spesso l’aliquota tra descrizione e totale.
// L'ultima cifra monetaria è una proposta da controllare, mai un prezzo da moltiplicare nuovamente.
function proposta(linea: string, riga: number): Riga | undefined {
  if (linea.length > 800 || nonMateriale.test(linea) || /[-−–]\s*(?:€\s*)?\d+[.,]\d{2}\b|^\s*[-−–]|\b(?:USD|GBP)\b|[$£]/i.test(linea)) return
  const fine = /(?:\s+|€\s*)(\d{1,3}(?:\.\d{3})+,\d{2}|\d{1,9}[.,]\d{2})(?:\s*(?:€|EUR))?(?:\s+(?:[A-F]|\d{1,2}(?:[.,]\d{1,2})?\s*%))?$/i.exec(linea)
  if (!fine) return
  const costo = importo(fine[1])
  let descrizione = linea.slice(0, fine.index).replace(/(?:\s*(?:€|\bEUR)|\s+\d{1,2}(?:[.,]\d{1,2})?\s*%)+$/i, '').trim()
  let quantita = 1, unita = 'PZ'
  const prodotto = /(?:^|\s)(?:(pz|cad|kg|gr|ml|mq|m2|m3|m|lt|l)\s+)?(\d{1,7}(?:[.,]\d{1,6})?)(?:\s*(pz|cad|kg|gr|ml|mq|m2|m3|m|lt|l))?(?:\s*[x×*]\s*|\s+)(?:€\s*)?(\d{1,9}[.,]\d{2,6})(?:\s*€)?(?=\s|$)/i.exec(descrizione)
  if (prodotto && (prodotto[1] || prodotto[3] || /[x×*]/i.test(prodotto[0]) || prodotto.index + prodotto[0].length === descrizione.length)) {
    quantita = Number(prodotto[2].replace(',', '.'))
    if (Math.abs(quantita * Number(prodotto[4].replace(',', '.')) - costo) > 0.005001) return
    unita = (prodotto[1] || prodotto[3] || 'PZ').toUpperCase()
    descrizione = pulisci(descrizione.replace(prodotto[0], ' '))
  } else {
    const q = /\s+(\d{1,7}(?:[.,]\d{1,6})?)\s*(pz|cad|kg|gr|ml|mq|m2|m3|m|lt|l)$/i.exec(descrizione)
    if (q) {
      quantita = Number(q[1].replace(',', '.'))
      unita = q[2].toUpperCase()
      descrizione = descrizione.slice(0, q.index).trim()
    }
  }
  if (!/\p{L}{2}/u.test(descrizione) || /(?:^|\s)\d+[.,]\d{2,}(?:\s|$)|\d\s*[x×*]$/i.test(descrizione)) return
  const r = { riga, descrizione, quantita, unita, costo }
  return proponibile(r) ? r : undefined
}

export function daTesto(testo: string, nome: string, avvisi: string[] = []): Omit<Lettura, 'impronta'> {
  verificaTipo(testo)
  const tipo = /\bfattura\b/i.test(testo) ? 'fattura' : 'scontrino'
  const data = testo.match(/\b\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2})\b/)?.[0]
  const riferimento = pulisci([data, nome].filter(Boolean).join(' · ')).slice(0, 180)
  const righe: Riga[] = []
  const note = [...avvisi]
  for (const [indice, linea] of testo.split(/\r?\n/).entries()) {
    const r = proposta(pulisci(linea), indice + 1)
    if (!r) continue
    if (righe.length === limite) { note.push('Proposte limitate a 100 righe.'); break }
    righe.push(r)
  }
  note.push(righe.length ? 'Controlla quantità, unità e totale di ogni riga sul documento, inclusa l’eventuale IVA. Quando mancano quantità o unità viene proposto 1 PZ.'
    : 'Nessun materiale riconosciuto. Controlla il documento e inserisci le righe a mano.')
  return { tipo, riferimento, righe, testo, avviso: note.join(' ') }
}

export async function leggiDocumento(file: File, signal: AbortSignal): Promise<Lettura> {
  signal.throwIfAborted()
  if (!file.size || file.size > 12 * 1024 * 1024) throw Error('Scegli un file non vuoto fino a 12 MB.')
  if (!/\.(?:xml|pdf|jpe?g|png|webp)$/i.test(file.name)) throw Error('Scegli una foto JPG, PNG o WebP, un PDF oppure una fattura XML.')
  const bytes = await file.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const impronta = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
  signal.throwIfAborted()
  if (/\.xml$/i.test(file.name)) return { ...daXml(bytes, file.name), impronta }
  // Il lettore condiviso valida firme, dimensioni e pagine e usa solo i file OCR italiani inclusi nell'app.
  let lettura
  try {
    lettura = await leggiFilePiano(file, () => signal.throwIfAborted())
  } catch (e) {
    signal.throwIfAborted()
    if (!(e instanceof Error && /Nessun testo leggibile|OCR locale non disponibile/.test(e.message))) throw e
    lettura = { testo: '', avvisi: ['Testo non leggibile in automatico.'] }
  }
  signal.throwIfAborted()
  return { ...daTesto(lettura.testo, file.name, lettura.avvisi), impronta }
}
