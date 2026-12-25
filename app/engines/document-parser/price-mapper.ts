import { resolvePrice } from '../price-resolution/resolver'
import type { DocumentRow } from './types'

export type PriceReference = {
  codice?: string
  descrizione: string
  unitaMisura?: string
  prezzoUnitario: number
  fonte?: string
}

export type PriceMatchMethod =
  | 'documento'
  | 'codice'
  | 'descrizione_unita'
  | 'descrizione'
  | 'nessun_match'

export type PriceMatchResult = {
  rowId: string
  prezzoUnitario?: number
  fonte?: string
  metodo: PriceMatchMethod
  confidence: number
  richiedeVerifica: boolean
}

export const matchDocumentRowPrice = (
  row: DocumentRow,
  references: PriceReference[],
): PriceMatchResult => {
  const rowId = row.id
  if (row.prezzoUnitario != null && Number.isFinite(row.prezzoUnitario) && row.prezzoUnitario !== 0) {
    return { rowId, prezzoUnitario: row.prezzoUnitario, fonte: 'Documento originale',
      metodo: 'documento', confidence: 1, richiedeVerifica: true }
  }
  const esito = resolvePrice(row, references.map(r => ({
    codice: r.codice, descrizione: r.descrizione, unita_misura: r.unitaMisura,
    prezzo_unitario: r.prezzoUnitario, fonte: r.fonte,
  })))
  if (!esito.matched || !esito.matchedItem) {
    return { rowId, metodo: 'nessun_match', confidence: 0, richiedeVerifica: true }
  }
  return {
    rowId, prezzoUnitario: esito.prezzoUnitario, fonte: esito.matchedItem.fonte ?? undefined,
    metodo: esito.strategy === 'exact_code' || esito.strategy === 'normalized_code' ? 'codice' : 'descrizione_unita',
    confidence: esito.confidence, richiedeVerifica: false,
  }
}
