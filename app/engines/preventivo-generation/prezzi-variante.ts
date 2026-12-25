import { creaMotorePrezzi, type EsitoPrezzo } from '../price-resolution/motore-prezzi'
import { normalizeUnitOfMeasure } from '../price-resolution/normalizer'
import type { PriceKnowledgeItem } from '../price-resolution/types'
import type { PacchettoOsservatore } from '../variante-fonti/contratto'

type Tariffa = { fonte: string; riga: number; quantita: number; unita: string; prezzo: number }
const chiave = (s: string) => s.normalize('NFKC').toLowerCase().trim()
  .replace(/^(?:[-•*]|\d{1,3}[.)])\s+/, '').replace(/[.,:;\s]+$/, '').replace(/\s+/g, ' ')
const numero = (s: string) => Number(s.replace(',', '.'))
const misura = /(?:^|[\s=,:])(\d{1,11}(?:[.,]\d{1,6})?)\s*(m[23]|mq|mc|ml|m|cad|pz|kg|h)\b/g
const tariffa = /^(?:\s+nett[ie])?(?:\s+a|[.,]?\s+prezzo(?:\s+(?:concordato|unitario))?(?:\s+di|:)?|\s*[,=:])\s*(\d{1,11}(?:[.,]\d{1,2})?)\s*(?:€|euro)\s*\/\s*(m[23]|mq|mc|ml|m|cad|pz|kg|h)\s*[.;]?$/

// Il testo proviene dalle fonti salvate, mai dalla risposta del modello.
function tariffeDichiarate(testo: string, fonte: string) {
  const indice = new Map<string, Tariffa | null>()
  testo.split(/\r?\n/).forEach((testoRiga, i) => {
    const riga = chiave(testoRiga)
    if (!/(?:€|\beuro\b)/.test(riga)) return
    const misure = [...riga.matchAll(misura)]
    const ultima = misure.at(-1)
    if (!ultima) return
    const prima = riga.slice(0, ultima.index).trim()
    // Ometti solo il calcolo prima di un risultato esplicito, non altre misure.
    const descrizione = chiave((prima.endsWith('=') || riga[ultima.index] === '=')
      ? prima.replace(/,\s*\d[\d.,\s×x+*=m]{0,160}$/, '') : prima)
    if (!/[a-z]{3}/.test(descrizione)) return
    const dati = tariffa.exec(riga.slice(ultima.index + ultima[0].length))
    const unita = normalizeUnitOfMeasure(ultima[2])
    if (indice.has(descrizione) || !dati || !numero(dati[1]) || !numero(ultima[1]) ||
        unita !== normalizeUnitOfMeasure(dati[2]) || /[€%?]|\b(euro|non|oppure|circa|forse|esempio|ipotetico|stima|sconto|ricarico|da verificare)\b/.test(descrizione)) {
      indice.set(descrizione, null)
      return
    }
    indice.set(descrizione, { fonte, riga: i + 1, quantita: numero(ultima[1]), unita, prezzo: numero(dati[1]) })
  })
  return indice
}

function finitura(s: string) {
  const lavabile = /\blavabil[ei]\b/i.test(s)
  const traspirante = /\btraspirant[ei]\b/i.test(s)
  return lavabile && traspirante ? 'ambigua' : lavabile ? 'lavabile' : traspirante ? 'traspirante' : ''
}

function verifica(motivo: string): EsitoPrezzo {
  return { prezzo_unitario: 0, fonte_prezzo: 'Prezzo da verificare', priceResolution: {
    status: 'unresolved', matched: false, strategy: 'no_match', confidence: 0, reasons: [motivo],
  } }
}

function tariffeDalleFonti(fonti?: PacchettoOsservatore) {
  const indice = tariffeDichiarate(fonti?.variante.descrizione ?? '', 'nella variante')
  fonti?.quaderni.forEach((q, i) => {
    if (!q.disponibile || !fonti.manifesto.quaderni.some(m => m.source_id === q.id && m.source_version === q.updated_at)) return
    for (const [k, tariffa] of tariffeDichiarate(q.testo, 'nel Quaderno collegato ' + (i + 1))) {
      const precedente = indice.get(k)
      if (precedente === undefined) indice.set(k, tariffa)
      else if (!precedente || !tariffa || precedente.quantita !== tariffa.quantita ||
        precedente.unita !== tariffa.unita || precedente.prezzo !== tariffa.prezzo) indice.set(k, null)
    }
  })
  return indice
}

export function creaPrezziVariante(fonti: PacchettoOsservatore | undefined, descrizioni: string[], prezzi: readonly PriceKnowledgeItem[],
  memoria: readonly PriceKnowledgeItem[], storico: readonly PriceKnowledgeItem[]) {
  return creaPrezziDaFonti(tariffeDalleFonti(fonti), 'nella variante e nei Quaderni collegati', descrizioni, prezzi, memoria, storico)
}

export function creaPrezziQuaderno(testo: string, descrizioni: string[], prezzi: readonly PriceKnowledgeItem[],
  memoria: readonly PriceKnowledgeItem[], storico: readonly PriceKnowledgeItem[]) {
  return creaPrezziDaFonti(tariffeDichiarate(testo, 'nel Quaderno'), 'nel Quaderno', descrizioni, prezzi, memoria, storico)
}

function creaPrezziDaFonti(tariffe: Map<string, Tariffa | null>, origine: string, descrizioni: string[],
  prezzi: readonly PriceKnowledgeItem[], memoria: readonly PriceKnowledgeItem[], storico: readonly PriceKnowledgeItem[]) {
  const viste = new Set<string>()
  for (const descrizione of descrizioni) {
    const k = chiave(descrizione)
    if (viste.has(k) && tariffe.has(k)) tariffe.set(k, null)
    viste.add(k)
  }
  // Filtrare prima della ricerca evita che una finitura diversa nasconda
  // quella pertinente nelle fonti successive o nelle alternative.
  const motori = new Map<string, ReturnType<typeof creaMotorePrezzi>>()
  return (descrizione: string, unitaMisura: string, quantita: number, nuova: boolean): EsitoPrezzo => {
    const tipo = finitura(descrizione)
    if (tipo === 'ambigua') return verifica('Distingui la pittura lavabile da quella traspirante.')
    const tariffa = nuova ? tariffe.get(chiave(descrizione)) : undefined
    if (tariffa === null || (tariffa && (tariffa.quantita !== quantita || tariffa.unita !== normalizeUnitOfMeasure(unitaMisura)))) {
      return verifica('Controlla la corrispondenza tra lavorazione, quantità, unità e prezzo ' + origine + '.')
    }
    let risolvi = motori.get(tipo)
    if (!risolvi) {
      const compatibili = (voci: readonly PriceKnowledgeItem[]) => tipo ? voci.filter(v => finitura(v.descrizione) === tipo) : voci
      risolvi = creaMotorePrezzi(compatibili(prezzi), compatibili(memoria), compatibili(storico))
      motori.set(tipo, risolvi)
    }
    const esito = risolvi({ descrizione, unitaMisura, prezzoDocumento: tariffa?.prezzo })
    if (tariffa) {
      esito.fonte_prezzo = 'Prezzo indicato ' + tariffa.fonte + ' · riga ' + tariffa.riga
      esito.priceResolution.reasons = ['Prezzo unitario riportato senza ricarico. Verifica prima di confermare.']
      esito.priceResolution.confidence = 1
    }
    return esito
  }
}

export function verificaPreparazione(voci: readonly { descrizione: string; operazione: string }[]) {
  return voci.some(v => v.operazione === 'nuova' &&
    /\b(?:pittur\w*|idropittur\w*|tinteggi\w*|lavabil[ei]|traspirant[ei])\b/i.test(v.descrizione) &&
    /\b(?:paret[ei]|soffitt[oi]|intern[ei]|plafon[ei])\b/i.test(v.descrizione) &&
    !/\bestern[ei]\b/i.test(v.descrizione))
}
