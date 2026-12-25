import { calculateDescriptionSimilarity } from '../similarity'
import { normalizeUnitOfMeasure } from '../normalizer'
import type {
  PriceKnowledgeItem,
  PriceResolutionCandidate,
  PriceResolutionInput,
  PriceResolutionOptions,
} from '../types'

export const resolveBySimilarity = (
  input: PriceResolutionInput,
  knowledgeBase: PriceKnowledgeItem[],
  { similarityThreshold = 0.6 }: PriceResolutionOptions = {},
): PriceResolutionCandidate[] => {
  const unita = normalizeUnitOfMeasure(input.unitaMisura)
  const candidati: PriceResolutionCandidate[] = []
  for (const item of knowledgeBase) {
    const um = normalizeUnitOfMeasure(item.unita_misura)
    if (um && unita && um !== unita) continue
    const score = calculateDescriptionSimilarity(input.descrizione, item.descrizione)
    if (score <= 0 || score < similarityThreshold) continue
    candidati.push({
      item,
      strategy: 'similarity',
      confidence: score,
      reasons: ['Somiglianza del testo ' + Math.round(score * 100) + '%. Verificare la prestazione.'],
    })
  }
  // Il limite si applica dopo la verifica dei conflitti, su tutte le strategie.
  return candidati
}
