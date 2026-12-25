import type { SupabaseClient } from '@supabase/supabase-js'
import type { FotoCantiere } from '../../types'
import { validaUUIDAllegato } from '../rapportini/contrattoAllegati'
import { estensioneFoto } from './copiaLocale'
import { leggiBlobFotoDesktop } from '../rapportini/letturaFotoDesktop'

type Storica = FotoCantiere & {
  file_path?: string | null
  file_url?: string | null
  rapportino_id?: string | null
  storage_provider?: string | null
}

const bucket = 'preventivi'
const prefissoPubblico = '/storage/v1/object/public/preventivi/'
const percorsoFoto = /^[a-zA-Z0-9_-]+\/foto\/(?:\d{13}_\d+|photo-\d{13}-[a-z0-9]{1,8})\.(?:jpe?g|png|webp|gif|heic|heif)$/

// La scheda usava "timestamp_indice", l'adapter dei rapportini "photo-timestamp-random".
// Il nome del cantiere può essere cambiato dopo l'upload. Non ricostruirlo dal nome attuale.
async function daArchivio(client: SupabaseClient, foto: Pick<Storica, 'file_url' | 'file_path'>, utente: string, signal: AbortSignal) {
  const url = foto.file_url
  const prefisso = 'utenti/' + utente + '/cantieri/'
  let path = foto.file_path
  if (!path && url) {
    const i = url.indexOf(prefissoPubblico)
    if (i < 0) throw Error('Origine foto storica non riconosciuta')
    path = url.slice(i + prefissoPubblico.length)
  }
  if (!path || !path.startsWith(prefisso) || !percorsoFoto.test(path.slice(prefisso.length)))
    throw Error('Percorso foto storica non verificabile per questo utente')
  // getPublicUrl calcola la stringa attesa per il progetto attivo senza richieste di rete.
  if (url && (!url.startsWith('https://') || url !== client.storage.from(bucket).getPublicUrl(path).data.publicUrl))
    throw Error('URL foto storica non coerente con il progetto o il percorso')
  const { data, error } = await client.storage.from(bucket).download(path, {}, { signal, cache: 'no-store' })
  signal.throwIfAborted()
  if (error || !data) throw Error('Originale della foto non disponibile in archivio')
  return data
}

async function immagineNellaRiga(client: SupabaseClient, id: string, utente: string, signal: AbortSignal) {
  const { data, error } = await client.from('foto_cantiere')
    .select('immagine_base64').eq('id', id).is('allegato_v1_id', null).abortSignal(signal).maybeSingle()
  signal.throwIfAborted()
  const valore = data?.immagine_base64
  if (error || typeof valore !== 'string') throw Error('Originale della foto storica non disponibile')
  // Alcune vecchie schede salvavano qui l'URL pubblico al posto dei dati incorporati.
  // Accettiamo solo il percorso originale verificato per questo progetto e utente.
  if (valore.startsWith('https://')) {
    await sessione(client, utente, signal)
    return daArchivio(client, { file_url: valore }, utente, signal)
  }
  const formato = /^data:(image\/(?:jpeg|jpg|png|webp|gif|heic|heif));base64,/.exec(valore)
  if (!formato) throw Error('Originale della foto storica assente o non supportato')
  const base64 = valore.slice(formato[0].length)
  if (base64.length > 4 * Math.ceil(50 * 1024 * 1024 / 3)) throw Error('Foto storica superiore a 50 MiB')
  let binario: string
  try {
    binario = atob(base64)
    if (!binario || btoa(binario) !== base64) throw Error()
  } catch {
    throw Error('Codifica della foto storica non valida')
  }
  const bytes = new Uint8Array(binario.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = binario.charCodeAt(i)
  estensioneFoto(bytes.buffer, formato[1])
  const blob = new Blob([bytes], { type: formato[1] })
  if (typeof createImageBitmap === 'function' && /^image\/(?:jpe?g|png|webp|gif)$/.test(blob.type)) {
    try { (await createImageBitmap(blob)).close() }
    catch { throw Error('Immagine storica non decodificabile') }
  }
  return blob
}

async function sessione(client: SupabaseClient, utente: string, signal: AbortSignal) {
  const { data, error } = await client.auth.getSession()
  signal.throwIfAborted()
  if (error || data.session?.user.id !== utente || !data.session.access_token)
    throw new DOMException('Sessione non disponibile o cambiata durante la copia', 'AbortError')
  return data.session.access_token
}

/** Legge un singolo originale dallo storico. Nessun fallback tra archivi o verso miniature. */
export async function leggiStorico(client: SupabaseClient, foto: Storica, utente: string, signal: AbortSignal): Promise<Blob> {
  signal.throwIfAborted()
  const id = validaUUIDAllegato(foto.id)
  validaUUIDAllegato(utente)
  if (foto.allegato_v1_id === undefined || (foto.storage_provider != null && foto.storage_provider !== 'cloud'))
    throw Error('Origine della foto non verificata o non storica')
  const token = await sessione(client, utente, signal)
  // copiaLocale verifica formato, dimensione e integrità di ogni originale prima di scrivere.
  let originale: Blob
  if (foto.allegato_v1_id !== null) {
    const allegato = validaUUIDAllegato(foto.allegato_v1_id)
    const rapportino = validaUUIDAllegato(foto.rapportino_id)
    const { data, error } = await client.auth.getUser(token)
    signal.throwIfAborted()
    if (error || data.user?.id !== utente) throw new DOMException('Identità non confermata per il rapporto fotografico', 'AbortError')
    originale = await leggiBlobFotoDesktop({ allegato, rapportino, foto: id }, token, signal)
  } else if (foto.file_path || foto.file_url) {
    originale = await daArchivio(client, foto, utente, signal)
  } else {
    originale = await immagineNellaRiga(client, id, utente, signal)
  }
  signal.throwIfAborted()
  await sessione(client, utente, signal)
  return originale
}
