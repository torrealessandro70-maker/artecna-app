import { analizzaAmbitoPrezzoSic24 } from './descrizione-semantica'
import { normalizePriceCode } from './normalizer'
import type { PriceKnowledgeItem } from './types'

export function memoriaAmmessa(item: PriceKnowledgeItem): boolean {
  const fonte = String(item.fonte ?? '').trim()
  return !!fonte && !!item.descrizione?.trim() && !!item.unita_misura?.trim() &&
    Number.isFinite(Number(item.prezzo_unitario)) && Number(item.prezzo_unitario) > 0 &&
    !/obsolet|superat[oa]|non valid[oa]|annullat|fallback|da verificare|non confermat|non verificat|stima (?:ai|ia)|proposta (?:ai|ia)|preventivo ai esportato/i.test(fonte) &&
    (!/web/i.test(fonte) || /web confermato/i.test(fonte))
}

export function sic24Completo(item: PriceKnowledgeItem): boolean {
  return item.tipo_prezzo !== 'artecna' && /^SIC24_/.test(normalizePriceCode(item.codice)) &&
    !/storico|memoria|manodopera|sola posa/i.test(item.fonte ?? '') &&
    !/^(?:posa|collocazione|manodopera|mano d.opera|operai[oa]|ore? di lavoro|quota (?:di )?manodopera)\b/i.test(item.descrizione.trim()) &&
    !['sola_posa', 'ambiguo'].includes(analizzaAmbitoPrezzoSic24(item.descrizione).tipo)
}

export function prezzoListino(item: PriceKnowledgeItem) {
  const base = Number(item.prezzo_unitario)
  return { prezzo: base, base, ricarico: 0 }
}

// Importo in centesimi = base × 125. Arrotondamento decimale a metà verso l'alto.
export function prezzoConRicarico(base: number): number {
  if (!Number.isFinite(base) || base <= 0) throw Error('Prezzo base non valido.')
  const [numero, exp = '0'] = String(base).split('e')
  const [intero, decimali = ''] = numero.split('.')
  const scala = decimali.length - Number(exp)
  const valore = BigInt(intero + decimali) * BigInt(125)
  const divisore = BigInt(10) ** BigInt(Math.max(scala, 0))
  const centesimi = (valore * BigInt(10) ** BigInt(Math.max(-scala, 0)) + divisore / BigInt(2)) / divisore
  const prezzo = Number(centesimi) / 100
  if (!Number.isFinite(prezzo)) throw Error('Importo fuori intervallo.')
  return prezzo
}
