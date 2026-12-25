import { normalizePriceCode, normalizePriceDescription, normalizeUnitOfMeasure, tokenizePriceDescription } from './normalizer'
import { priceResolutionStrategies } from './strategies'
import { incompatibilitaPrestazione } from './strategies/compatibilita'
import type {
  PriceKnowledgeItem,
  PriceResolutionCandidate,
  PriceResolutionInput,
  PriceResolutionOptions,
  PriceResolutionResult,
} from './types'

const soglia = (valore: number | undefined, predefinita: number) =>
  valore != null && Number.isFinite(valore) ? Math.min(1, Math.max(0, valore)) : predefinita

// Le strategie usano lo stesso rapporto di sovrapposizione lessicale dell'indice.
// Si ricostruisce una sola volta per documento, senza cache globali fra listini.
function indicizza(prezzi: readonly PriceKnowledgeItem[]) {
  const codici = new Map<string, PriceKnowledgeItem[]>()
  const descrizioni = new Map<string, PriceKnowledgeItem[]>()
  const parole = new Map<string, PriceKnowledgeItem[]>()
  const informazioni = new Map<PriceKnowledgeItem, { parole: number; um: string; codice: string }>()
  const aggiungi = (mappa: typeof codici, chiave: string, voce: PriceKnowledgeItem) => {
    if (!chiave) return
    const righe = mappa.get(chiave)
    if (righe) righe.push(voce)
    else mappa.set(chiave, [voce])
  }
  for (const item of prezzi) {
    if (informazioni.has(item) || !Number.isFinite(item.prezzo_unitario) || item.prezzo_unitario <= 0 || !item.descrizione?.trim()) continue
    const tokens = tokenizePriceDescription(item.descrizione)
    informazioni.set(item, { parole: tokens.length, um: normalizeUnitOfMeasure(item.unita_misura), codice: normalizePriceCode(item.codice) })
    aggiungi(codici, normalizePriceCode(item.codice), item)
    aggiungi(descrizioni, normalizePriceDescription(item.descrizione), item)
    for (const token of tokens) aggiungi(parole, token, item)
  }

  return (input: PriceResolutionInput, sogliaTesto: number) => {
    const codice = normalizePriceCode(input.codice)
    const descrizione = normalizePriceDescription(input.descrizione)
    const unita = normalizeUnitOfMeasure(input.unitaMisura)
    const selezione = new Set(codici.get(codice))
    for (const p of descrizioni.get(descrizione) ?? []) selezione.add(p)
    // I riscontri esatti comprendono tutte le fonti e tutti i prezzi, anche
    // discordanti. In questo caso una ricerca approssimata non aggiunge prove.
    if (descrizioni.get(descrizione)?.some(p => unita && unita === normalizeUnitOfMeasure(p.unita_misura) &&
        (!codice || !p.codice || codice === normalizePriceCode(p.codice)) &&
        numeri(input.descrizione) === numeri(p.descrizione))) return [...selezione]
    const tokens = tokenizePriceDescription(input.descrizione)
    const comuni = new Map<PriceKnowledgeItem, number>()
    for (const token of tokens) {
      for (const p of parole.get(token) ?? []) comuni.set(p, (comuni.get(p) ?? 0) + 1)
    }
    for (const [p, n] of comuni) {
      const info = informazioni.get(p)!
      if ((unita && info.um && unita !== info.um) || (codice && info.codice && codice !== info.codice)) continue
      if (n / Math.max(tokens.length, info.parole) >= sogliaTesto) selezione.add(p)
    }
    return [...selezione]
  }
}

const chiave = (item: PriceKnowledgeItem) => JSON.stringify([
  item.fonte, item.tipo_prezzo, item.anno, item.versione, item.regione,
  normalizePriceCode(item.codice), normalizeUnitOfMeasure(item.unita_misura),
  item.descrizione.trim(), item.prezzo_unitario,
])

// Conserva i decimali e le altre cifre tecniche che la ricerca testuale può accorpare.
const numeri = (s: string) => s.match(/\d+(?:[.,]\d+)?/g)?.map(x => x.replace(',', '.')).join('|')
const generici = new Set('fornitura posa di in opera e lavoro lavori lavorazione lavorazioni varie vari voce a corpo nuova nuovo edile edili'.split(' '))
const generica = (s: string) => !s.split(' ').some(t => /\p{L}/u.test(t) && !generici.has(t))

export function createPriceResolver(knowledgeBase: readonly PriceKnowledgeItem[]) {
  const cerca = indicizza(knowledgeBase)
  return (input: PriceResolutionInput, options: PriceResolutionOptions = {}): PriceResolutionResult => {
    const minimo = soglia(options.minimumConfidence, 0.95)
    const similarityThreshold = soglia(options.similarityThreshold, 0.6)
    const limite = Number.isFinite(options.maxCandidates) ? Math.max(0, Math.floor(options.maxCandidates!)) : 5
    const codice = normalizePriceCode(input.codice)
    const descrizione = normalizePriceDescription(input.descrizione)
    const unita = normalizeUnitOfMeasure(input.unitaMisura)
    const selezione = cerca(input, similarityThreshold)
    const esclusioni = new Set<string>()
    const visti = new Set<PriceKnowledgeItem>()
    const validi: { candidato: PriceResolutionCandidate; priorita: number; punteggio: number; chiave: string; ordine: string }[] = []

    // Le strategie sono ordinate dalla più specifica. La somiglianza fra parole
    // identiche non può superare o duplicare una corrispondenza di codice.
    for (const strategy of priceResolutionStrategies) {
      for (const candidato of strategy(input, selezione, { similarityThreshold })) {
        const { item } = candidato
        if (visti.has(item)) continue
        visti.add(item)
        const um = normalizeUnitOfMeasure(item.unita_misura)
        const tariffa = normalizePriceCode(item.codice)
        if (unita && um && unita !== um) {
          esclusioni.add('Unità di misura incompatibile.')
          continue
        }
        if (codice && tariffa && codice !== tariffa) {
          esclusioni.add('Codice tariffa diverso da quello richiesto.')
          continue
        }
        const conflitto = incompatibilitaPrestazione(input.descrizione, item.descrizione)
        if (conflitto) {
          esclusioni.add(conflitto)
          continue
        }
        const stessoTesto = !!descrizione && normalizePriceDescription(item.descrizione) === descrizione &&
          numeri(input.descrizione) === numeri(item.descrizione)
        const motivo = !unita || !um ? 'Verificare l’unità di misura assente.'
          : !stessoTesto ? 'Descrizioni diverse. Confrontare dettagli tecnici e inclusioni.'
          : generica(descrizione) ? 'Descrizione generica. Verificare la prestazione.' : ''
        // Codice identico e codice normalizzato appartengono alla stessa
        // tariffa. La sola grafia non risolve un conflitto fra due prezzi.
        const priorita = motivo ? 0 : codice && tariffa ? 2 : 1
        const punteggio = candidato.confidence
        if (motivo) {
          candidato.confidence = Math.min(candidato.confidence, !um || !unita ? 0.69 : 0.84)
          candidato.reasons.push(motivo)
        }
        const identita = chiave(item)
        validi.push({ candidato, priorita, punteggio, chiave: identita,
          ordine: JSON.stringify([identita, item.codice, item.unita_misura, item.descrizione, item.id]) })
      }
    }

    validi.sort((a, b) => b.priorita - a.priorita || b.candidato.confidence - a.candidato.confidence || b.punteggio - a.punteggio ||
      (a.ordine < b.ordine ? -1 : a.ordine > b.ordine ? 1 : 0))
    const unici = new Map<string, PriceResolutionCandidate>()
    for (const v of validi) if (!unici.has(v.chiave)) unici.set(v.chiave, v.candidato)
    // Mostra prima gli importi distinti fra riferimenti equivalenti.
    // Molte versioni allo stesso prezzo non devono nascondere la tariffa diversa.
    const vistiPrezzi = new Set<number>()
    const diversi: PriceResolutionCandidate[] = [], altri: PriceResolutionCandidate[] = []
    for (const c of unici.values()) {
      if (c.confidence >= 0.95 && !vistiPrezzi.has(c.item.prezzo_unitario)) {
        diversi.push(c)
        vistiPrezzi.add(c.item.prezzo_unitario)
      } else altri.push(c)
    }
    const candidates = [...diversi, ...altri].slice(0, limite)
    const base = { input, candidates, evaluatedStrategies: priceResolutionStrategies.length }
    const migliore = validi[0]
    if (!migliore) {
      return {
        ...base, status: 'unresolved', strategy: 'no_match', matched: false, confidence: 0,
        reasons: esclusioni.size ? [...esclusioni].sort().slice(0, 3) : ['Nessuna tariffa compatibile con prezzo positivo.'],
      }
    }

    const { candidato: best, priorita } = migliore
    const { item, strategy, confidence } = best
    // Valutare i pareggi prima del limite di visualizzazione, anche con una sola alternativa visibile.
    const conflitto = priorita > 0 && validi.some(v =>
      (v.priorita === priorita || (priorita === 2 && normalizePriceCode(v.candidato.item.codice) === codice)) &&
      v.candidato.item.prezzo_unitario !== item.prezzo_unitario)
    if (!priorita || conflitto || confidence < minimo) {
      return {
        ...base, status: 'suggested', strategy, matched: false, confidence: Math.min(confidence, 0.84),
        reasons: [...best.reasons,
          ...(conflitto ? ['Più tariffe equivalenti con prezzi diversi. Scegliere il riferimento.'] : []),
          ...(priorita && confidence < minimo ? ['Affidabilità inferiore alla soglia richiesta.'] : []),
        ],
      }
    }
    return {
      ...base, status: 'resolved', strategy, confidence, matched: true, matchedItem: item,
      prezzoUnitario: item.prezzo_unitario, codiceRisolto: item.codice ?? undefined,
      descrizioneRisolta: item.descrizione, unitaMisuraRisolta: item.unita_misura ?? undefined,
      reasons: best.reasons,
    }
  }
}

export const resolvePrice = (
  input: PriceResolutionInput,
  knowledgeBase: readonly PriceKnowledgeItem[],
  options: PriceResolutionOptions = {},
): PriceResolutionResult => createPriceResolver(knowledgeBase)(input, options)
