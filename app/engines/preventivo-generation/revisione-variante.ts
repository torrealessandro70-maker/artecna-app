import { voceLibera } from './manuale'
import { validaRevisione, type VoceIntegrativa, type ContrattoContext } from './contesto'
import { normalizePriceDescription, normalizeUnitOfMeasure } from '../price-resolution/normalizer'
import { centesimiVariante } from '../preventivo/excel-layout'

export type LavorazioneBozza = {
  id?: number | string; variante_id: string; operazione: string; descrizione: string
  unita_misura: string | null; quantita_delta: number | string; prezzo_unitario: number | string
  riferimento_preventivo_lavorazione_id?: string | number | null
  riferimento_variante_lavorazione_id?: string | number | null
}
export type VoceBozza = VoceIntegrativa & {
  id_riga_bozza?: string; daQuadernoAi?: boolean; priceResolutionInvalidated?: boolean
}
export type DocumentoBozza = {
  id: string | null
  descrizione_ai: string | null
  json_voci_ai?: Array<{ descrizione: string; unita_misura: string; quantita: number; prezzo_unitario: number; fonte_prezzo?: string; note?: string }>
  provenienza_generazione?: { lavorazioni_variante_id?: string[] }
}
export function leggiBozza(id: string, righe: readonly LavorazioneBozza[]) {
  const chiavi = new Set<string>()
  return righe.map(r => {
    const k = String(r.id)
    if (r.variante_id !== id || r.operazione !== 'nuova' || r.riferimento_preventivo_lavorazione_id != null ||
        r.riferimento_variante_lavorazione_id != null || !/^[1-9]\d*$/.test(k) || chiavi.has(k) ||
        (typeof r.id === 'number' && !Number.isSafeInteger(r.id))) throw Error('Ricarica le lavorazioni della variante.')
    chiavi.add(k)
    return { id: k, descrizione: r.descrizione, unita_misura: r.unita_misura,
      quantita_delta: String(r.quantita_delta), prezzo_unitario: String(r.prezzo_unitario) }
  })
}
export function apriBozza(precedenti: ReturnType<typeof leggiBozza>, doc?: DocumentoBozza | null): VoceBozza[] {
  const chiavi = doc?.provenienza_generazione?.lavorazioni_variante_id
  return precedenti.map(r => {
    const indice = Array.isArray(chiavi) ? chiavi.indexOf(r.id) : -1
    const voce = doc?.json_voci_ai?.[indice]
    const coerente = voce && voce.descrizione === r.descrizione && voce.unita_misura === r.unita_misura &&
      voce.quantita === Number(r.quantita_delta) && voce.prezzo_unitario === Number(r.prezzo_unitario)
    return { ...voceLibera(), id_riga_bozza: r.id, descrizione: r.descrizione,
      unita_misura: r.unita_misura ?? '', quantita: Number(r.quantita_delta), prezzo_unitario: Number(r.prezzo_unitario),
      note: coerente && typeof voce.note === 'string' ? voce.note : '',
      fonte_prezzo: coerente && typeof voce.fonte_prezzo === 'string' ? voce.fonte_prezzo : 'Bozza salvata',
      revisione_confermata: true, da_verificare: false }
  })
}

export function preparaModifiche(contratto: ContrattoContext, precedenti: ReturnType<typeof leggiBozza>, voci: VoceBozza[]) {
  if (!precedenti.length) throw Error('Riapri la variante dal cantiere.')
  const rimaste = new Set(precedenti.map(v => v.id))
  // La verifica esplicita avviene con un'unica conferma della revisione.
  validaRevisione(voci.map(v => ({ ...v, da_verificare: false, revisione_confermata: true })), contratto)
  const righe = voci.map(v => {
    if (v.operazione !== 'nuova' || (v.id_riga_bozza != null && !rimaste.delete(v.id_riga_bozza))) {
      throw Error('Una riga ha un riferimento non valido. Riapri la variante.')
    }
    const cent = centesimiVariante(v.quantita, v.prezzo_unitario)
    if (!Number.isSafeInteger(cent) || cent <= 0) throw Error('Controlla gli importi delle lavorazioni.')
    return { id: v.id_riga_bozza ?? null, descrizione: v.descrizione.trim(), unita_misura: v.unita_misura.trim(),
      quantita_delta: String(v.quantita), prezzo_unitario: String(v.prezzo_unitario),
      fonte_prezzo: v.priceResolutionInvalidated ? 'Prezzo manuale' : v.fonte_prezzo,
      note: v.id_riga_bozza && precedenti.find(r => r.id === v.id_riga_bozza)?.descrizione !== v.descrizione ? '' : v.note || '' }
  })
  return { righe, eliminate: rimaste.size }
}

export function presenteInBozza(v: VoceBozza, voci: readonly VoceBozza[]) {
  return voci.some(r => normalizePriceDescription(r.descrizione) === normalizePriceDescription(v.descrizione) &&
    normalizeUnitOfMeasure(r.unita_misura) === normalizeUnitOfMeasure(v.unita_misura))
}
