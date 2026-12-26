import type { SupabaseClient } from '@supabase/supabase-js'
import type { FotoCantiere } from '../../types'
import { copiaLocale, estensioneFoto, leggiCopiaLocale, radiceArchivio } from './copiaLocale'
import { creaAnteprima } from './anteprima'
import { destinazione, supportaCartelle } from './destinazione'

export const archivioFoto = 'foto-cantieri-private'
const progetto = process.env.NEXT_PUBLIC_ARTECNA_LAB_MODE === 'true'
  ? 'https://rzeybsdddqsumdezkpxv.supabase.co' : 'https://axuiaiglbahygsmeoypy.supabase.co'
const base = progetto + '/storage/v1/object/authenticated/' + archivioFoto + '/'
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/

type Riferimento = Pick<FotoCantiere, 'id' | 'cantiere_id' | 'allegato_v1_id'> & {
  file_url?: string | null; file_path?: string | null; thumbnail_url?: string | null
}

function riferimenti(foto: Riferimento) {
  const sorgente = foto.thumbnail_url
  const parti = sorgente?.startsWith(base) && sorgente.slice(base.length).split('/')
  if (!parti || parti.length !== 6 || parti[0] !== 'utenti' || !uuid.test(parti[1])
    || parti[2] !== 'cantieri' || !uuid.test(parti[3]) || foto.cantiere_id !== parti[3] || parti[4] !== 'foto'
    || !foto.id || !uuid.test(foto.id) || foto.file_path != null || foto.allegato_v1_id !== null)
    throw Error('Riferimento foto privata non valido')
  const chiave = parti.slice(0, 5).join('/') + '/' + foto.id
  const miniatura = chiave + '.mini.jpg'
  if (foto.file_url != null || foto.thumbnail_url !== base + miniatura)
    throw Error('Anteprima non corrispondente')
  return { utente: parti[1], miniatura }
}

export function percorsoPrivato(foto: Riferimento) {
  return riferimenti(foto).miniatura
}

// Riferimento per la sola visualizzazione. La riga storica rimane invariata.
export function riferimentoAnteprima(utente: string, cantiere: string, id: string) {
  if (!uuid.test(utente) || !uuid.test(cantiere) || !uuid.test(id)) throw Error('Riferimento foto non valido')
  const path = 'utenti/' + utente + '/cantieri/' + cantiere + '/foto/' + id + '.mini.jpg'
  return { id, cantiere_id: cantiere, allegato_v1_id: null, file_url: null, file_path: null, thumbnail_url: base + path }
}

async function cartellaPc(utente: string, crea: boolean) {
  const cartella = await controllaDestinazione(utente)
  return radiceArchivio(cartella, utente, crea)
}

export async function controllaDestinazione(utente: string) {
  const config = supportaCartelle() && await destinazione(utente)
  if (!config || await config.cartella.queryPermission({ mode: 'readwrite' }) !== 'granted')
    throw Error('Per aggiungere foto usa il PC con la cartella collegata in Impostazioni → Backup foto.')
  return config.cartella
}

export async function leggiPrivata(client: SupabaseClient, foto: Riferimento, signal: AbortSignal, anteprima = false) {
  const rif = riferimenti(foto)
  signal.throwIfAborted()
  const { data: sessione } = await client.auth.getSession()
  const uid = sessione.session?.user.id
  if (!uid || rif.utente !== uid) throw Error('Accesso foto non disponibile')
  const path = rif.miniatura
  if (!anteprima) {
    const root = await cartellaPc(uid, false)
    const blob = await leggiCopiaLocale(root, { id: foto.id!, cantiere_id: foto.cantiere_id, cantiere: '' }, signal)
    if ((await client.auth.getSession()).data.session?.user.id !== uid) throw new DOMException('Sessione cambiata', 'AbortError')
    return blob
  }
  const { data, error } = await client.storage.from(archivioFoto).download(path, {}, { signal, cache: 'no-store' })
  signal.throwIfAborted()
  if (error || !data || !data.size || data.size > 100000) throw Error('Anteprima privata non disponibile')
  if (!path.endsWith('.' + estensioneFoto(await data.arrayBuffer(), data.type))) throw Error('Formato foto incoerente')
  if ((await client.auth.getSession()).data.session?.user.id !== uid) throw new DOMException('Sessione cambiata', 'AbortError')
  signal.throwIfAborted()
  return data
}

type Input = { cantiere_id: string; cantiere: string; nota: string; categoria: string; data_foto: string
  geolocalizzazione?: string | null; rapportino_id?: string | null }

// Solo in memoria, per collegare ciascuna sorgente all'originale registrato su questo PC.
export type RicevutaFoto = { id: string; blob: Blob; utente: string; archivio: FileSystemDirectoryHandle }

// Il registro Storage riconosce le URI authenticated. file_path è riservato al vecchio bucket preventivi.
export async function salvaPrivate(
  client: SupabaseClient, contesto: Input, file: Blob[],
  ricevute?: (salvate: RicevutaFoto[]) => void, utenteAtteso?: string
) {
  if (!uuid.test(contesto.cantiere_id) || !contesto.cantiere.trim() || !file.length) throw Error('Cantiere o foto mancante')
  const { data, error } = await client.auth.getUser()
  const utente = data.user?.id
  if (error || !utente || !uuid.test(utente)) throw Error('Accesso non disponibile. Riprova.')
  if (utenteAtteso !== undefined && utenteAtteso !== utente) throw Error('Accesso cambiato. Riprova.')
  const cartella = 'utenti/' + utente + '/cantieri/' + contesto.cantiere_id + '/foto/'
  const archivio = client.storage.from(archivioFoto)
  const caricati: string[] = []
  const righe = []
  const confermate: RicevutaFoto[] = []
  let invio = false
  let copieLocali = 0
  async function caricaAnteprima(path: string, blob: Blob) {
    if (blob.type !== 'image/jpeg' || !blob.size || blob.size > 100000) throw Error('Anteprima non valida.')
    try {
      const risultato = await archivio.upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '0' })
      if (risultato.error) throw risultato.error
    } catch {
      throw Error('Caricamento interrotto. Verifica i file nell’archivio privato prima di riprovare.')
    }
    caricati.push(path)
  }
  try {
    const root = await cartellaPc(utente, true)
    for (const blob of file) {
      if (!blob.size || blob.size > 52428800) throw Error('Foto vuota o superiore a 50 MB.')
      estensioneFoto(await blob.arrayBuffer(), blob.type)
      const miniatura = await creaAnteprima(blob)
      const id = crypto.randomUUID()
      const piccolo = cartella + id + '.mini.jpg'
      const voce = { ...contesto, id }
      await navigator.locks.request('artecna-backup-foto-' + utente, async () => {
        if ((await client.auth.getSession()).data.session?.user.id !== utente ||
          !await root.isSameEntry(await cartellaPc(utente, false))) throw Error('Cartella o accesso cambiato. Controlla il backup.')
        await copiaLocale(root, voce, async () => blob, new AbortController().signal, true)
      })
      copieLocali++
      await caricaAnteprima(piccolo, miniatura)
      righe.push({ ...contesto, id, file_url: null, file_path: null, thumbnail_url: base + piccolo,
        immagine_base64: '', storage_provider: 'cloud', sync_status: 'not_required' })
      if (ricevute) confermate.push({ id, blob, utente, archivio: root })
    }
    if ((await client.auth.getSession()).data.session?.user.id !== utente) throw Error('Sessione cambiata. Verifica le foto.')
    invio = true
    const risultato = await client.from('foto_cantiere').insert(righe)
    if (risultato.error) {
      // Una risposta di rete ambigua può nascondere una transazione già riuscita.
      if (risultato.status >= 400 && risultato.status < 500 && risultato.status !== 408) invio = false
      throw Error('Registrazione nell’elenco foto non riuscita.')
    }
  } catch (e) {
    if (invio) throw Error('Salvataggio da verificare. Ricarica l’elenco prima di riprovare.')
    if (caricati.length) {
      const risultato = await archivio.remove(caricati)
      if (risultato.error || risultato.data?.length !== caricati.length) throw Error('Salvataggio interrotto. Verifica i file privati rimasti in archivio.')
    }
    if (copieLocali) throw Error('Invio incompleto. Gli originali già copiati restano sul PC. Verifica la cartella prima di riprovare.')
    throw e
  }
  // La registrazione è conclusa. Un errore successivo non deve rimuovere anteprime già associate.
  if (ricevute) {
    if ((await client.auth.getSession()).data.session?.user.id !== utente)
      throw Error('Foto salvate. Accesso cambiato, le foto di provenienza sono rimaste nella cartella.')
    ricevute(confermate)
  }
  return righe.length
}

// Prima togliere il collegamento. Se il database rifiuta l'operazione, i byte restano disponibili.
export async function eliminaPrivata(client: SupabaseClient, foto: Riferimento) {
  const rif = riferimenti(foto)
  const { data } = await client.auth.getUser()
  if (!data.user || rif.utente !== data.user.id) throw Error('Nessuna autorizzazione sulla foto')
  const query = client.from('foto_cantiere').delete().eq('id', foto.id).is('allegato_v1_id', null)
  query.is('file_url', null).eq('thumbnail_url', foto.thumbnail_url)
  const esito = await query.select('id').single()
  if (esito.error || esito.data?.id !== foto.id) throw Error('Eliminazione non confermata. Aggiorna la galleria.')
  const paths = [rif.miniatura]
  const rimozione = await client.storage.from(archivioFoto).remove(paths)
  if (rimozione.error || rimozione.data?.length !== paths.length) throw Error('Foto rimossa dall’elenco. Verifica il file nel deposito privato.')
}
