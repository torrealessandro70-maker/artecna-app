import type { SupabaseClient } from '@supabase/supabase-js'
import type { RigaDocumentoFattura } from './classificazioneDocumento'
import { uuidFattura, type RigaMaterialeFattura } from '../economia/fattureMateriali'
import { unitaOriginaliXml } from './unitaOriginaliXml'

type Client = Pick<SupabaseClient, 'from'>
export type RigaApertura = RigaDocumentoFattura & RigaMaterialeFattura & { id: string; fattura_id: string; numero_riga?: number | null }
const campi = 'id,fattura_id,numero_riga,descrizione,quantita,unita_misura,prezzo_unitario,totale_riga,categoria_economica,cantiere,cantiere_id'

// Un'unica lettura per il Registro e per il pannello operativo, sempre per
// la fattura scelta. Mai mostrare solo la prima pagina di un documento.
export async function leggiRigheApertura(db: Client, fatturaId: string) {
  if (!uuidFattura(fatturaId)) throw Error('Fattura non valida')
  const ids = new Set<string>()
  const righe: RigaApertura[] = []
  let attese: number | undefined
  for (;;) {
    const { data, error, count } = await db.from('fatture_fornitori_righe')
      .select(campi, { count: 'exact' }).eq('fattura_id', fatturaId)
      .order('numero_riga').order('id').range(ids.size, ids.size + 499)
    if (error || !Array.isArray(data) || count === null || !Number.isSafeInteger(count) ||
        (attese !== undefined && count !== attese)) throw Error('Lettura incompleta. Riapri la fattura.')
    attese = count
    for (const r of data) {
      if (r.fattura_id !== fatturaId || !uuidFattura(r.id) || ids.has(r.id))
        throw Error('Le righe sono cambiate. Riapri la fattura.')
      ids.add(r.id)
      righe.push(r)
    }
    if (ids.size === count) return righe
    if (!data.length || ids.size > count) throw Error('Conteggio non coerente. Riapri la fattura.')
  }
}

// Il documento del Registro rimane immutato mentre si recuperano le U.M.
// mancanti. Non conservare XML o bozze oltre la singola apertura.
export async function completaUnita(db: Client, fatturaId: string, righe: readonly RigaApertura[]) {
  if (!uuidFattura(fatturaId) || righe.some(r => !uuidFattura(r.id) || r.fattura_id !== fatturaId))
    throw Error('Righe di un altro documento. Riapri la fattura.')
  const dati = righe.map(r => ({ ...r }))
  const mancanti = dati.filter(r => !r.unita_misura?.trim() &&
    Number.isSafeInteger(r.numero_riga) && Number(r.numero_riga) > 0)
  if (mancanti.length) {
    const { data, error } = await db.from('fatture_fornitori').select('id,xml_testo').eq('id', fatturaId).single()
    if (error || !data || data.id !== fatturaId) throw Error('Impossibile leggere le unità della fattura')
    const originali = unitaOriginaliXml(typeof data.xml_testo === 'string' ? data.xml_testo : '')
    for (const r of mancanti) r.unita_misura = originali[Number(r.numero_riga)] || ''
  }
  return dati
}
