import { normalizePriceCode, normalizePriceDescription, normalizeUnitOfMeasure, tokenizePriceDescription } from './normalizer'
import { incompatibilitaPrestazione } from './strategies/compatibilita'
import { analizzaAmbitoPrezzoSic24 } from './descrizione-semantica'
import type { PriceKnowledgeItem, PriceResolutionInput } from './types'

// Il tecnico può riportare la tariffa madre nella colonna codice e la variante
// "2) ..." a fine descrizione. Non trasformare i progressivi privati in codici SIC.
const tariffa = /^SIC24_\d+(?:\.\d+){2,}$/
const rumore = /^(?:fornitura|esecuzione|compres[oaie]|inclus[oaie]|onere|ogni|opera|lavoro|lavori|finita|finito|quanto|altro|interna|interno|complet[oa]|regola|perfetta|della|delle|degli|dello|sulla|dalla|nella|posa|collocazione|mediante|tipo|altezza|qualunque|spessore|formazione|esclus[oaie]|material[ei]|occorre|magistero)$/
const parole = (s: string) => tokenizePriceDescription(s).filter(t => /^[a-z]{4,}$/.test(t) && !rumore.test(t))
const suffissi = (s: string) => [...s.matchAll(/(?:^|\s)(\d{1,2})\)\s*(?=[a-zà-ÿ])/gi)]
function variante(s: string) {
  const parti = suffissi(s)
  return parti.length === 1 ? String(Number(parti[0][1])) : parti.length ? null : undefined
}

export function creaIndiceVariantiSic24(catalogo: readonly PriceKnowledgeItem[]) {
  const voci = new Map<string, PriceKnowledgeItem[]>()
  const figli = new Map<string, PriceKnowledgeItem[]>()
  for (const item of catalogo) {
    const codice = normalizePriceCode(item.codice)
    if (!tariffa.test(codice)) continue
    const base = codice.slice(0, codice.lastIndexOf('.'))
    voci.set(codice, [...(voci.get(codice) ?? []), item])
    figli.set(base, [...(figli.get(base) ?? []), item])
  }
  return (input: PriceResolutionInput) => {
    const codice = normalizePriceCode(input.codice)
    const um = normalizeUnitOfMeasure(input.unitaMisura)
    if (!um || !tariffa.test(codice)) return []
    const ambito = analizzaAmbitoPrezzoSic24(input.descrizione)
    if (ambito.tipo === 'ambiguo' || ambito.tipo === 'sola_posa') return []
    const esatte = voci.get(codice)
    const numero = variante(input.descrizione)
    if (numero === null) return []
    const elenco = esatte ?? (numero ? voci.get(codice + '.' + numero) : figli.get(codice))
    if (!elenco) return []
    const q = normalizePriceDescription(input.descrizione)
    const termini = parole(input.descrizione)
    // Non basta che il codice esista. Evitare, in particolare, di proporre il
    // prezzo con fornitura per una voce modificata dal tecnico in sola posa.
    return elenco.filter(item => {
      const tipo = variante(item.descrizione)
      if (normalizeUnitOfMeasure(item.unita_misura) !== um || (numero && tipo && numero !== tipo)) return false
      if (tipo === null) {
        // Alcune schede regionali conservano anche il testo e l'incidenza
        // della variante precedente. Richiedere codice, suffisso e testo esatti.
        const parti = suffissi(item.descrizione)
        const ultima = parti[parti.length - 1]
        if (!numero || Number(ultima[1]) !== Number(numero) ||
            !normalizePriceCode(item.codice).endsWith('.' + numero)) return false
        const specifica = item.descrizione.slice(0, parti[0].index) + item.descrizione.slice(ultima.index)
        return q === normalizePriceDescription(specifica) && !incompatibilitaPrestazione(input.descrizione, specifica)
      }
      if (incompatibilitaPrestazione(input.descrizione, item.descrizione)) return false
      const r = normalizePriceDescription(item.descrizione)
      if (/^(?:posa|collocazione)\b/.test(q) && !/\bfornitura\b/.test(q) && /\bfornitura\b/.test(r)) return false
      if (q === r) return true
      const paroleVoce = new Set(parole(item.descrizione))
      const comuni = termini.filter(t => paroleVoce.has(t))
      return comuni.length >= 2 && comuni.length >= Math.min(termini.length, paroleVoce.size) * 0.45
    }).sort((a,b) => normalizePriceCode(a.codice).localeCompare(normalizePriceCode(b.codice)) ||
      a.prezzo_unitario - b.prezzo_unitario || a.descrizione.localeCompare(b.descrizione))
  }
}
