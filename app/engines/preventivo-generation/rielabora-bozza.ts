import { contestoVariante, type SnapshotIntegrativo, type VoceIntegrativa } from './contesto'
import type { DocumentoBozza, VoceBozza } from './revisione-variante'

export function verificaFontiRielaborazione(s: SnapshotIntegrativo, documento: DocumentoBozza | null,
  numeroRighe: number, appunti?: string, preventivoId?: string | null) {
  contestoVariante(s, 'suggerimenti_integrativo')
  if (!documento || (s.documento_confermato ?? null) !== documento.id ||
      s.lavorazioni_presenti !== numeroRighe || (preventivoId && s.contratto.id !== preventivoId) ||
      (appunti !== undefined && s.lettura.fonti.variante.descrizione !== appunti)) {
    throw Error('Bozza o appunti cambiati. Riapri la variante per leggere i dati aggiornati.')
  }
  if (s.lettura.fonti.quaderni.some(q => !q.disponibile)) {
    throw Error('Un Quaderno collegato non è disponibile. Verifica le fonti prima di rielaborare.')
  }
}

// Conserva la chiave della lavorazione solo se descrizione e UM coincidono in modo univoco.
// Prezzi e quantità devono invece poter cambiare. L’ordine non identifica una lavorazione.
export function preparaRielaborazione(salvate: readonly VoceBozza[], proposte: readonly VoceIntegrativa[]): VoceBozza[] {
  const chiave = (v: VoceIntegrativa) => JSON.stringify([v.descrizione.trim(), v.unita_misura.trim()])
  const uniche = new Map<string, VoceBozza | null>()
  for (const v of salvate) {
    const k = chiave(v)
    uniche.set(k, uniche.has(k) ? null : v)
  }
  const viste = new Set<string>()
  for (const v of proposte) {
    const k = chiave(v)
    if (viste.has(k)) uniche.delete(k)
    viste.add(k)
  }
  if (!proposte.length || proposte.some(v => v.operazione !== 'nuova' || v.riferimento_preventivo_lavorazione_id != null)) {
    throw Error('La proposta non contiene solo nuove lavorazioni. La bozza resta invariata.')
  }
  return proposte.map(v => ({
    ...v, id_riga_bozza: uniche.get(chiave(v))?.id_riga_bozza,
    daQuadernoAi: true, da_verificare: true, revisione_confermata: false
  }))
}
