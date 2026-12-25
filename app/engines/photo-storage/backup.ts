import type { SupabaseClient } from '@supabase/supabase-js'
import { copiaLocale } from './copiaLocale'
import { leggiPrivata } from './privato'
import { leggiStorico } from './leggiStorico'
import { leggiIndiceFoto } from './lettura'

export type Bilancio = {
  totale: number
  copiate: number
  presenti: number
  mancate: number
  daVerificare: string[]
}

export async function eseguiBackup(client: SupabaseClient, utente: string, cartella: FileSystemDirectoryHandle,
  signal: AbortSignal, verifica: boolean, aggiorna: (stato: Bilancio) => void) {
  signal.throwIfAborted()
  const { data: identita, error } = await client.auth.getUser()
  if (error || identita.user?.id !== utente || !/^[0-9a-f-]{36}$/i.test(utente)) throw new Error('Sessione non valida')
  signal.throwIfAborted()
  const foto = await leggiIndiceFoto(client, { tipo: 'rapportini' }, signal)
  const stato: Bilancio = { totale: foto.length, copiate: 0, presenti: 0, mancate: 0, daVerificare: [] }
  aggiorna({ ...stato })
  if (!foto.length) return stato
  const root = await cartella.getDirectoryHandle('ARTECNA-Foto-' + utente.replaceAll('-', ''), { create: true })
  for (const f of foto) {
    signal.throwIfAborted()
    try {
      if (!f.id) throw new Error('Foto priva di identificativo')
      const risultato = await copiaLocale(root, { ...f, id: f.id }, async () => {
        signal.throwIfAborted()
        const { data } = await client.auth.getSession()
        if (data.session?.user.id !== utente) throw new DOMException('Sessione cambiata', 'AbortError')
        if (f.allegato_v1_id === null && (f.thumbnail_url ?? f.file_url)?.includes('/storage/v1/object/authenticated/')) {
          return leggiPrivata(client, f, signal)
        }
        return leggiStorico(client, f, utente, signal)
      }, signal, verifica)
      if (risultato === 'copiata') stato.copiate++
      else stato.presenti++
    } catch (errore) {
      signal.throwIfAborted()
      if (errore instanceof DOMException && ['AbortError', 'NotAllowedError', 'QuotaExceededError', 'SecurityError'].includes(errore.name)) throw errore
      stato.mancate++
      stato.daVerificare = [...stato.daVerificare, [f.cantiere, f.data_foto, f.id?.slice(0, 8)].filter(Boolean).join(' · ')]
    }
    signal.throwIfAborted()
    aggiorna({ ...stato })
  }
  return stato
}
