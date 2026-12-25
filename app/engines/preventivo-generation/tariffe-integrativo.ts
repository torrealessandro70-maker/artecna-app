import { normalizePriceDescription, normalizeUnitOfMeasure } from '../price-resolution/normalizer'
import { operaPrincipale } from '../price-resolution/profilo-edile'
import { prestazione } from '../price-resolution/strategies/compatibilita'
import type { PriceKnowledgeItem } from '../price-resolution/types'

// Solo riferimenti per la generazione. La revisione continua a risolvere i
// prezzi sul listino completo, con storico, memoria e controlli sulle U.M.
const generici = new Set(('alla allo alle dalla dalle della delle dello degli nella nelle negli sulle sulla senza come mediante ' +
  'opera opere posa fornitura ogni onere compreso compresi compresa comprese esecuzione realizzazione lavoro lavori lavorazioni ' +
  'lavorazione aggiuntive variante contratto preventivo integrativo regola arte tutto altro indicato materiale materiali ' +
  'superficie superfici larghezza lunghezza altezza misure misura lati quantita elementi trattare verifica verificare preparare indicare richiesta richiesto mantenere segnala prezzi prezzo').split(' '))

function termini(s: string) {
  const testo = normalizePriceDescription(s)
    .replace(/\b(?:pitturazion[ei]|pittur[ae]|pitturare|imbiancare|tinteggiare|imbiancatur[ae]|tinteggiatur[ae]|idropittur[ae])\b/g, 'pittura')
    .replace(/\b(?:lamierin[oi]|lamier[ae])\b/g, 'lamiera')
    .replace(/\b(?:zincat[aeio])\b/g, 'zincato')
    .replace(/\b(?:verniciare|verniciatur[ae])\b/g, 'verniciatura')
    .replace(/\b(?:serrament[oi]|infiss[oi])\b/g, 'infissi')
    .replace(/\bringhier[ae]\b/g, 'ringhiera')
    .replace(/\b(?:zoccolett[oi]|zoccolin[oi])\b/g, 'battiscopa')
    .replace(/\bpaviment(?:[oi]|azion[ei])\b/g, 'pavimento')
  return new Set((testo.match(/[a-z]{4,}/g) ?? []).filter(t => !generici.has(t)))
}

function tariffa(r: unknown): r is PriceKnowledgeItem {
  if (!r || typeof r !== 'object') return false
  const p = r as Partial<PriceKnowledgeItem>
  return typeof p.descrizione === 'string' && !!p.descrizione.trim() &&
    typeof p.unita_misura === 'string' && !!p.unita_misura.trim() &&
    typeof p.prezzo_unitario === 'number' && Number.isFinite(p.prezzo_unitario) && p.prezzo_unitario > 0
}

export function tariffeIntegrativo(testo: string, listino: readonly unknown[]) {
  const richieste = termini(testo)
  const codici = new Set(testo.toUpperCase().match(/\b(?:SIC\d{2}[_-]|[A-Z]+_)[A-Z0-9][A-Z0-9._-]*/g)?.map(c => c.replace(/\.$/, '')))
  if (!richieste.size && !codici.size) return []
  const rimozioni = testo.split(/[\n;.]+/).some(s => prestazione(normalizePriceDescription(s)) === 'rimozione')
  const opere = new Set(testo.replace(/\b(?:pitturare|imbiancare|tinteggiare)\b/gi, 'pittura').split(/[\n;.,]+/).map(operaPrincipale).filter(Boolean))
  const materiali = ['zincato', 'legno', 'alluminio', 'acciaio']
  const richiedeMateriale = materiali.some(m => richieste.has(m))
  const finiture = richieste.has('pittura') || richieste.has('verniciatura')
  const superfici = /\b(?:mq\b|m(?:²|2\b))/i.test(testo)
  const soloMisura = superfici && !/\b(?:a corpo|forfait)\b/i.test(testo)
  const candidati = listino.flatMap(p => {
    if (!tariffa(p)) return []
    const codice = typeof p.codice === 'string' ? p.codice.trim() : ''
    const esatta = codici.has(codice.toUpperCase())
    // Una semplice citazione fra gli oneri accessori non identifica la tariffa.
    const oggetto = p.descrizione.slice(0, 180).split(/\b(?:compres[oaie]|inclus[oaie]|esclus[oaie]|comprendente)\b/i)[0]
    const parole = termini(oggetto)
    const comuni = [...parole].filter(t => richieste.has(t))
    if (!esatta) {
      if (!comuni.length || (!rimozioni && prestazione(normalizePriceDescription(oggetto)) === 'rimozione')) return []
      if (comuni.length === 1 && comuni[0] !== parole.values().next().value) return []
      const opera = operaPrincipale(oggetto.replace(/\bpareti divisori\b/gi, 'pareti divisorie'))
      if (opera && opere.size && !opere.has(opera) && !richieste.has(opera)) return []
      if (finiture && !parole.has('pittura') && !parole.has('verniciatura') &&
        comuni.every(t => ['pareti', 'soffitto', 'ringhiera', 'infissi', 'lamiera', 'zincato', 'ferro'].includes(t)) &&
        !/\b(?:fornitura|posa|installazione|sostituzione|rimozione|montaggio|costruzione)\b/i.test(testo)) return []
      if (richiedeMateriale && materiali.some(m => parole.has(m)) &&
        !materiali.some(m => richieste.has(m) && parole.has(m))) return []
      if (soloMisura && normalizeUnitOfMeasure(p.unita_misura) === 'a_corpo') return []
    }
    const fonte = typeof p.fonte === 'string' ? p.fonte.slice(0, 100) : undefined
    const impresa = p.tipo_prezzo === 'artecna' || /^artecna$/i.test(fonte || '')
    const peso = esatta ? 100 : comuni.length + comuni.length / Math.sqrt(parole.size) + (impresa ? 1 : 0)
    const ref = { codice, descrizione: p.descrizione.length > 1200 ? p.descrizione.slice(0, 1199) + '…' : p.descrizione, unita_misura: p.unita_misura,
      prezzo_unitario: p.prezzo_unitario, fonte, anno: p.anno }
    return [{ ref, peso }]
  })
  candidati.sort((a, b) => b.peso - a.peso || a.ref.codice.localeCompare(b.ref.codice))
  const scelti: PriceKnowledgeItem[] = []
  const visti = new Set<string>()
  const encoder = new TextEncoder()
  let spazio = 24000
  for (const { ref } of candidati) {
    const chiave = JSON.stringify(ref)
    if (visti.has(chiave)) continue
    visti.add(chiave)
    const byte = encoder.encode(JSON.stringify([ref], null, 2)).length
    if (byte > spazio) continue
    spazio -= byte
    scelti.push(ref)
    if (scelti.length === 24) break
  }
  return scelti
}
