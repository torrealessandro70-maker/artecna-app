import type { SupabaseClient } from '@supabase/supabase-js'

export type FonteQuadernoPreventivo = { id: string; titolo: string; testo: string; updated_at: string }

// Rileggi solo gli appunti della versione appena salvata, anche se l’editor
// era già pulito. Tra apertura e passaggio il progetto può cambiare altrove.
export async function leggiFonteQuadernoPreventivo(
  db: SupabaseClient, id: string, versione: string, invariato: () => boolean,
): Promise<FonteQuadernoPreventivo> {
  const verificaEditor = () => {
    if (!id || !versione || !invariato()) throw new Error('Ci sono modifiche da verificare. Salva di nuovo per continuare.')
  }
  verificaEditor()
  const utente = await db.auth.getUser()
  if (utente.error || !utente.data.user) throw new Error('Accedi per continuare con il preventivo.')
  const { data, error } = await db.from('quaderno_progetti')
    .select('id,titolo,testo,updated_at')
    .eq('user_id', utente.data.user.id).eq('id', id).eq('updated_at', versione)
    .is('gestione_id', null).eq('gestione_copia', false).maybeSingle()
  if (error) throw new Error('Verifica del Quaderno non riuscita. Riprova tra poco.')
  if (!data || data.id !== id || data.updated_at !== versione || typeof data.titolo !== 'string' || typeof data.testo !== 'string') {
    throw new Error('Quaderno modificato altrove o non disponibile. Riaprilo prima di continuare.')
  }
  verificaEditor()
  return { id, titolo: data.titolo, testo: data.testo, updated_at: versione }
}
