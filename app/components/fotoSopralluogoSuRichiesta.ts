import type { SupabaseClient } from '@supabase/supabase-js'

type ChiaveFoto = { id?: string; sopralluogo_id?: string; immagine_base64: string }
type FotoCompleta = ChiaveFoto & { nota?: string; tag?: string; includi_preventivo?: boolean; created_at?: string }
const nonDisponibile = () => Error('Foto originale non disponibile. Riapri il sopralluogo e riprova.')

// Le anteprime non entrano mai in immagine_base64, riservata ai soli originali.
export async function leggiOriginaleSopralluogo(
  db: SupabaseClient, foto: ChiaveFoto, signal: AbortSignal,
): Promise<string> {
  if (foto.immagine_base64) return foto.immagine_base64
  if (!foto.id || !foto.sopralluogo_id) throw nonDisponibile()
  const { data, error } = await db.from('foto_sopralluogo')
    .select('id,sopralluogo_id,immagine_base64')
    .eq('sopralluogo_id', foto.sopralluogo_id).eq('id', foto.id).abortSignal(signal).single()
  if (error || data?.id !== foto.id || data.sopralluogo_id !== foto.sopralluogo_id ||
      !data.immagine_base64) throw nonDisponibile()
  return data.immagine_base64
}

// Una lettura esplicita per il documento. Include le scelte correnti anche quando
// la scheda si apre direttamente dal registro, senza passare dalla galleria.
export async function fotoDocumentoSopralluogo(
  db: SupabaseClient, id: string, uso: 'preventivo' | 'pdf',
): Promise<FotoCompleta[]> {
  if (!id) throw nonDisponibile()
  let query = db.from('foto_sopralluogo')
    .select('id,sopralluogo_id,nota,immagine_base64,tag,includi_preventivo,created_at', { count: 'exact' })
    .eq('sopralluogo_id', id)
  if (uso === 'preventivo') query = query.eq('includi_preventivo', true)
  const { data, error, count } = await query.order('created_at', { ascending: false })
  if (error || !data || count !== data.length || data.some(f => f.sopralluogo_id !== id || !f.immagine_base64 ||
    (uso === 'preventivo' && f.includi_preventivo !== true))) throw nonDisponibile()
  return data
}

export async function originaliQuaderno<T extends ChiaveFoto>(
  db: SupabaseClient, id: string, foto: T[], signal: AbortSignal,
): Promise<T[]> {
  if (foto.length === 0) return []
  if (!id || foto.some(f => f.sopralluogo_id !== id || !f.id)) throw nonDisponibile()
  const mancanti = foto.filter(f => !f.immagine_base64).map(f => f.id!)
  if (!mancanti.length) return foto
  const { data, error } = await db.from('foto_sopralluogo')
    .select('id,sopralluogo_id,immagine_base64').eq('sopralluogo_id', id)
    .in('id', mancanti).abortSignal(signal)
  if (error || !data || data.length !== mancanti.length || data.some(f => f.sopralluogo_id !== id)) throw nonDisponibile()
  const immagini = new Map(data.map(f => [f.id, f.immagine_base64]))
  return foto.map(f => {
    const originale = f.immagine_base64 || immagini.get(f.id)
    if (!originale) throw nonDisponibile()
    return { ...f, immagine_base64: originale }
  })
}
