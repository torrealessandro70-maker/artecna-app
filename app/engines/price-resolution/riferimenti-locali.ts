import { normalizePriceCode, normalizePriceDescription, normalizeUnitOfMeasure, tokenizePriceDescription } from './normalizer'
import { incompatibilitaPrestazione } from './strategies/compatibilita'
import { famigliaTecnica } from './validazione-tecnica-stime'
import { memoriaAmmessa, sic24Completo } from './politica-prezzi'
import type { PriceKnowledgeItem } from './types'

export type RiferimentoLocale = {
  codice: string | null
  descrizione: string
  unitaMisura: string | null
  prezzo: number
  fonte: string
  somiglianza: number
  sic24Completo?: boolean
  compatibilitaUm: 'compatibile' | 'incompatibile' | 'non verificabile'
  avvisi: string[]
}
type Voce = {
  codice?: string | null
  descrizione?: string
  unita_misura?: string
  fonte_prezzo?: string
  priceResolutionInvalidated?: boolean
  priceResolution?: { strategy?: string; matched?: boolean; status?: string }
}

const generici = new Set(('di del della delle degli dei da dal dalla dalle con per in su sul sulla al alla allo alle il lo la le gli un una ' +
  'compreso compresi compresa comprese onere oneri opera opere posa fornitura realizzazione tutto tutti quanto altro occorre occorrente ' +
  'necessario necessaria regola arte lavoro lavori finito finita esistente esistenti ogni nuovo nuova rimozione demolizione solo sola ' +
  'incluso inclusa escluso esclusa materiale materiali esecuzione mediante interno esterno cm mm mq mc ml kg sp').split(' '))
const terminiTecnici = (testo: string) => {
  // Le opere accessorie e le esclusioni non identificano la lavorazione principale.
  const oggetto = testo.split(/\b(?:compres[oaie]|inclus[oaie]|esclus[oaie]|comprendente)\b/)[0]
  // Come nella ricerca delle proposte, «elementi metallici» può riferirsi
  // a un «ponteggio metallico». Manteniamo intatta la descrizione mostrata.
  const confronto = /\bponteggi[oi]\b/.test(oggetto) ? oggetto.replace(/\bmetallici\b/g, 'metallico') : oggetto
  return new Set(tokenizePriceDescription(confronto).filter(t => !generici.has(t) && /[a-z]/.test(t)))
}

export type OrigineLocale = 'storico' | 'azienda' | 'regionale' | 'memoria' | 'altra'
const priorita: Record<OrigineLocale, number> = { storico: 0, azienda: 1, regionale: 2, memoria: 3, altra: 4 }
function origineListino(item: PriceKnowledgeItem): OrigineLocale {
  if (item.tipo_prezzo === 'artecna' || /^artecna$/i.test(item.fonte?.trim() || '')) return 'azienda'
  if (/^SIC24_/.test(normalizePriceCode(item.codice))) return 'regionale'
  return 'altra'
}

type Indicizzato = {
  item: PriceKnowledgeItem
  origine: OrigineLocale
  fonte: string
  codice: string
  testo: string
  tecnici: Set<string>
  tokens: Set<string>
  famiglia: string
}

export type IndiceRiferimenti = Map<string, Indicizzato[]>
export function creaIndiceRiferimentiLocali(prezzi: readonly PriceKnowledgeItem[],
  storico: readonly PriceKnowledgeItem[] = [], memoria: readonly PriceKnowledgeItem[] = []): IndiceRiferimenti {
  const indice: IndiceRiferimenti = new Map()
  function aggiungi(item: PriceKnowledgeItem, origine: OrigineLocale) {
    const um = normalizeUnitOfMeasure(item.unita_misura)
    if (!um || !memoriaAmmessa(item)) return
    const testo = normalizePriceDescription(item.descrizione)
    const fonte = origine === 'memoria' ? 'Memoria prezzi ARTECNA' : item.fonte?.trim() ||
      ({ storico: 'Storico ARTECNA', azienda: 'ARTECNA', regionale: 'Regione Sicilia', altra: 'Fonte non indicata' })[origine]
    const gruppo = indice.get(um) ?? []
    gruppo.push({ item, origine, fonte, testo, codice: normalizePriceCode(item.codice),
      tecnici: terminiTecnici(testo), tokens: new Set(tokenizePriceDescription(testo)), famiglia: famigliaTecnica(testo) })
    indice.set(um, gruppo)
  }
  for (const p of storico) aggiungi(p, 'storico')
  for (const p of prezzi) aggiungi(p, origineListino(p))
  for (const p of memoria) aggiungi(p, 'memoria')
  return indice
}

type CandidatoLocale = {
  riferimento: RiferimentoLocale
  item: PriceKnowledgeItem
  origine: OrigineLocale
  pertinenza: number
}
export function candidatiLocali(voce: Voce, indice: IndiceRiferimenti): CandidatoLocale[] {
  const esito = voce.priceResolution
  if (voce.priceResolutionInvalidated || esito?.strategy === 'stima_scelta' || voce.fonte_prezzo === 'Documento originale' || esito?.matched !== false ||
      (esito.strategy !== 'no_match' && esito.status !== 'suggested' && esito.strategy !== 'suggested')) return []
  const testo = normalizePriceDescription(voce.descrizione)
  const um = normalizeUnitOfMeasure(voce.unita_misura)
  if (!testo || !um) return []
  const tecnici = terminiTecnici(testo)
  if (!tecnici.size) return []
  const tokens = tokenizePriceDescription(testo)
  const famiglia = famigliaTecnica(testo)
  const codice = normalizePriceCode(voce.codice)
  const codicePrivato = /^\d+(?:[./-]\d+)*$/.test(codice)
  const candidati: CandidatoLocale[] = []
  for (const p of indice.get(um) ?? []) {
    // Un progressivo interno, es. 38.1, non identifica una tariffa regionale.
    // Confrontarlo con SIC24 per prestazione, mai come equivalenza di codice.
    const confrontoDescrittivo = codicePrivato && /^SIC24_/.test(p.codice)
    if (codice && p.codice && codice !== p.codice && !confrontoDescrittivo) continue
    const esatto = testo === p.testo
    const stessaFamiglia = famiglia !== 'non_identificata' && famiglia === p.famiglia
    if (!esatto && !stessaFamiglia && famiglia !== 'non_identificata' && p.famiglia !== 'non_identificata') continue
    let comuni = 0
    for (const t of tecnici) if (p.tecnici.has(t)) comuni++
    if (!esatto && (!stessaFamiglia || confrontoDescrittivo) && comuni < 2) continue
    if (incompatibilitaPrestazione(voce.descrizione!, p.item.descrizione)) continue
    const somiglianza = tokens.filter(t => p.tokens.has(t)).length / Math.max(1, tokens.length, p.tokens.size)
    const copertura = 2 * comuni / (tecnici.size + p.tecnici.size)
    const pertinenza = (esatto ? 4 : 0) + (codice && codice === p.codice ? 2 : 0) +
      (stessaFamiglia ? 1 : 0) + copertura
    const avvisi = ['Verificare inclusioni ed esclusioni']
    if (confrontoDescrittivo) avvisi.push('Confronto per descrizione. Il numero interno del computo non identifica la tariffa SIC24.')
    if (/facciat|impianto|fossa.*imhoff|apertura.*muratura portante|revisione.*copertura|ripristino scala|muro di confine/.test(testo)) {
      avvisi.push('Prestazione composita. Verificare che il riferimento copra tutte le opere.')
    }
    const riferimento: RiferimentoLocale = {
      codice: p.item.codice?.trim() || null, descrizione: p.item.descrizione, unitaMisura: p.item.unita_misura!,
      prezzo: Number(p.item.prezzo_unitario), fonte: p.fonte, somiglianza, compatibilitaUm: 'compatibile', avvisi,
      sic24Completo: p.origine === 'regionale' && sic24Completo(p.item),
    }
    candidati.push({ riferimento, item: p.item, origine: p.origine, pertinenza })
  }
  // Ordine indipendente dalla paginazione. Conservare i prezzi discordanti per
  // verificare l'ambiguità sull'intero insieme, prima del limite di visualizzazione.
  candidati.sort((a, b) => b.pertinenza - a.pertinenza ||
    b.riferimento.somiglianza - a.riferimento.somiglianza || priorita[a.origine] - priorita[b.origine] ||
    a.riferimento.fonte.localeCompare(b.riferimento.fonte) ||
    String(a.item.codice).localeCompare(String(b.item.codice)) ||
    a.item.descrizione.localeCompare(b.item.descrizione) ||
    String(a.item.unita_misura).localeCompare(String(b.item.unita_misura)) ||
    a.riferimento.prezzo - b.riferimento.prezzo)
  const visti = new Set<string>()
  return candidati.filter(({ riferimento: r, origine }) => {
    const chiave = JSON.stringify([origine, r.fonte.toLowerCase(), normalizePriceCode(r.codice),
      r.descrizione.trim().toLowerCase().replace(/\s+/g, ' '), r.prezzo])
    if (visti.has(chiave)) return false
    visti.add(chiave)
    return true
  })
}

export function riferimentiLocaliDaVerificare(voce: Voce, indice: IndiceRiferimenti): RiferimentoLocale[] {
  const candidati = candidatiLocali(voce, indice)
  // Se più codici equivalgono allo stesso prezzo, mostra prima i diversi
  // importi con la stessa pertinenza. Una tariffa in conflitto resta visibile.
  const visti = new Set<string>()
  const distinti: CandidatoLocale[] = []
  const ripetuti: CandidatoLocale[] = []
  for (const c of candidati) {
    const chiave = JSON.stringify([c.pertinenza, c.riferimento.somiglianza, c.origine, c.riferimento.prezzo])
    if (visti.has(chiave)) ripetuti.push(c)
    else distinti.push(c)
    visti.add(chiave)
  }
  return [...distinti, ...ripetuti]
    .sort((a, b) => b.pertinenza - a.pertinenza || b.riferimento.somiglianza - a.riferimento.somiglianza)
    .slice(0, 5).map(c => c.riferimento)
}
