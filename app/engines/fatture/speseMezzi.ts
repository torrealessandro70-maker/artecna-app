import type { RigaDocumentoFattura } from './classificazioneDocumento'

// Sono sottovoci della spesa generale per l'intera riga, senza movimenti di magazzino.
export const VOCI_SPESE = [
  { id: 'carburante', nome: 'Carburante', gruppo: 'Mezzi' },
  { id: 'olio', nome: 'Olio e lubrificanti', gruppo: 'Mezzi' },
  { id: 'additivi', nome: 'AdBlue e additivi', gruppo: 'Mezzi' },
  { id: 'manutenzione_mezzi', nome: 'Manutenzione e riparazioni', gruppo: 'Mezzi' },
  { id: 'ricambi', nome: 'Ricambi e accessori', gruppo: 'Mezzi' },
  { id: 'pneumatici', nome: 'Pneumatici', gruppo: 'Mezzi' },
  { id: 'revisione', nome: 'Revisione e collaudo', gruppo: 'Mezzi' },
  { id: 'lavaggio', nome: 'Lavaggio', gruppo: 'Mezzi' },
  { id: 'pedaggi', nome: 'Pedaggi e parcheggi', gruppo: 'Mezzi' },
  { id: 'altro_mezzo', nome: 'Altre spese del mezzo', gruppo: 'Mezzi' },
  { id: 'manutenzione_generale', nome: 'Manutenzione generale', gruppo: 'Manutenzioni' },
  { id: 'manutenzione_attrezzature', nome: 'Manutenzione attrezzature', gruppo: 'Manutenzioni' },
] as const
export type VoceSpesa = typeof VOCI_SPESE[number]
export const voceSpesa = (id: string) => VOCI_SPESE.find(v => v.id === id)
export const LIMITE_MEZZO = 80

// La RPC accetta il riferimento documentale testuale "cantiere". Il vincolo reale
// cantiere_id resta separato. Manteniamo il riferimento originale per i cambi voce.
export const PREFISSO_SPESA = 'ARTECNA/spesa/1 '
type Riga = RigaDocumentoFattura & { cantiere_id?: string | null }
export function leggiSpesa(r?: Riga) {
  if (r?.categoria_economica !== 'spesa_generale' || r.cantiere_id || !r.cantiere?.startsWith(PREFISSO_SPESA)) return null
  try {
    const campi: unknown = JSON.parse(r.cantiere.slice(PREFISSO_SPESA.length))
    if (!Array.isArray(campi) || campi.length !== 3 || !campi.every(s => typeof s === 'string')) return null
    const [id, mezzo, riferimento] = campi as string[]
    const voce = voceSpesa(id)
    if (!voce || (voce.gruppo !== 'Mezzi' && mezzo) || mezzo.length > LIMITE_MEZZO || r.cantiere.length > 500) return null
    return { voce, mezzo, riferimento }
  } catch { return null }
}
export function riferimentoSpesa(r: Riga, voce: VoceSpesa, mezzo: string) {
  const origine = leggiSpesa(r)?.riferimento ?? r.cantiere ?? ''
  const nome = voce.gruppo === 'Mezzi' ? mezzo : ''
  const valore = PREFISSO_SPESA + JSON.stringify([voce.id, nome, origine])
  if (r.cantiere_id) throw Error('Riga già collegata a un cantiere.')
  if (nome.length > LIMITE_MEZZO || valore.length > 500) throw Error('Riferimento troppo lungo. Abbrevia il nome del mezzo o controlla il riferimento della riga.')
  return valore
}

export function suggerimentiMezzi(righe: Iterable<{ mezzo: string }>) {
  const mezzi = new Map<string, string>()
  for (const { mezzo } of righe) {
    const nome = mezzo.trim().replace(/\s+/g, ' ')
    if (nome) mezzi.set(nome.toLocaleLowerCase('it-IT'), nome)
  }
  return [...mezzi.values()].sort((a, b) => a.localeCompare(b, 'it-IT', { numeric: true }))
}
