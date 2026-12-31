import type { SupabaseClient } from '@supabase/supabase-js'

type Nuova = { id?: string; sopralluogo_id?: string; immagine_base64: string }

// L'originale è già sul dispositivo. La derivata è facoltativa, se la finestra
// si chiude prima del termine verrà prodotta quando la foto diventa visibile.
export async function preparaAnteprimeSopralluogo(db: SupabaseClient, foto: readonly Nuova[], utente: string) {
  if (!globalThis.crypto?.subtle) return
  for (const { id, sopralluogo_id, immagine_base64 } of foto) {
    if (!id || !sopralluogo_id || !immagine_base64?.startsWith('data:image/')) continue
    try {
      const immagine = new Image()
      immagine.src = immagine_base64
      await immagine.decode()
      const canvas = document.createElement('canvas')
      const contesto = canvas.getContext('2d')
      if (!contesto || !immagine.naturalWidth || !immagine.naturalHeight) continue
      const scala = Math.min(1, 320 / Math.max(immagine.naturalWidth, immagine.naturalHeight))
      canvas.width = Math.max(1, Math.round(immagine.naturalWidth * scala))
      canvas.height = Math.max(1, Math.round(immagine.naturalHeight * scala))
      contesto.drawImage(immagine, 0, 0, canvas.width, canvas.height)
      const mini = canvas.toDataURL('image/webp', 0.72)
      if (!mini.startsWith('data:image/webp;base64,') || mini.length > 65536) continue
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(immagine_base64))
      const versione = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,'0')).join('')
      const { data } = await db.auth.getSession()
      if (data.session?.user.id !== utente) return
      await db.rpc('salva_anteprima_sopralluogo', {
        p_foto: id, p_sopralluogo: sopralluogo_id, p_versione: versione, p_webp: mini.split(',')[1],
      })
    } catch { /* Il salvataggio della foto è già concluso e non si deve ripetere. */ }
  }
}
