import type { SupabaseClient } from '@supabase/supabase-js'
import type { Cartella } from './destinazione'
import { estensioneFoto, leggiCopiaLocale, radiceArchivio, sha256 } from './copiaLocale'
import { leggiIndiceFoto } from './lettura'
import { controllaDestinazione, riferimentoAnteprima, type RicevutaFoto } from './privato'
import { salvaFotoGalleria } from './selezione'

type DatiFoto = Parameters<typeof salvaFotoGalleria>[1]
type FileRimovibile = FileSystemFileHandle & Pick<Cartella, 'requestPermission' | 'queryPermission'> & {
  remove(): Promise<void>
}
type Fonte = { handle: FileSystemFileHandle; nome: string; byte: number; modifica: number; impronta: string }
type Candidato = Fonte & { id: string }
type Sessione = {
  client: SupabaseClient; utente: string; input: DatiFoto; origine: Cartella | undefined
  archivio: FileSystemDirectoryHandle; candidati: Candidato[]
}
export type PianoSpostamento = { readonly nomi: readonly string[] }
export type EsitoImportazione = {
  salvate: number; doppioni: number; escluse: number; piano?: PianoSpostamento; motivo?: string
}

// Il piano è monouso, resta in memoria nel componente e non sopravvive al cambio pagina.
const piani = new WeakMap<PianoSpostamento, Sessione>()
const nomeFoto = /\.(?:jpe?g|png|gif|webp|heic|heif)$/i
const nomeCopia = /^(?:\d{4}-\d{2}-\d{2}|senza-data)_[a-f0-9]{32}_\d+_[a-f0-9]{64}/i
const nomeProtetto = /^(?:ARTECNA-Foto-|(?:C-|Storico-).+_[a-f0-9]{20,32}$)/i
const nomeValido = (nome: string) => nomeFoto.test(nome) && !nomeCopia.test(nome) &&
  !/[\\/\u202a-\u202e\u2066-\u2069]/.test(nome) && !nome.startsWith('.')

type Selettori = Window & {
  showDirectoryPicker?: (opzioni: { mode: 'read'; id: string }) => Promise<Cartella>
  showOpenFilePicker?: (opzioni: {
    multiple: true; startIn: 'pictures'; id: string
    types: { description: string; accept: Record<string, string[]> }[]
  }) => Promise<FileSystemFileHandle[]>
}

export async function scegliOrigine(modo: 'foto' | 'cartella' = 'cartella') {
  const finestra = window as Selettori
  if (!finestra.showDirectoryPicker || !navigator.locks || !window.isSecureContext) {
    throw Error('Per spostare foto usa Edge o Chrome sul PC. Con «Aggiungi foto» puoi ancora importare una copia.')
  }
  if (modo === 'foto' && finestra.showOpenFilePicker) {
    const scelte = await finestra.showOpenFilePicker({
      multiple: true, startIn: 'pictures', id: 'artecna-scelta-foto',
      types: [{ description: 'Foto', accept: { 'image/*': ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.heif'] } }],
    })
    const file = scelte.filter(f => f.kind === 'file' && nomeValido(f.name))
    if (!file.length) throw Error('Seleziona foto in formato JPG, PNG, GIF, WebP, HEIC o HEIF esterne al backup ARTECNA.')
    return { cartella: undefined, file, escluse: scelte.length - file.length }
  }
  const cartella = await finestra.showDirectoryPicker({ mode: 'read', id: 'artecna-origine-foto' })
  if (nomeProtetto.test(cartella.name)) throw Error('Seleziona la cartella di provenienza, esterna all’archivio ARTECNA.')
  const file: FileSystemFileHandle[] = []
  const voci = cartella as Cartella & { values(): AsyncIterable<FileSystemHandle> }
  for await (const voce of voci.values()) {
    if (voce.kind === 'file' && nomeValido(voce.name)) file.push(voce as FileSystemFileHandle)
  }
  return { cartella, file: file.sort((a, b) => a.name.localeCompare(b.name, 'it', { numeric: true })), escluse: 0 }
}

function rimovibile(file: FileSystemFileHandle): file is FileRimovibile {
  const voce = file as Partial<FileRimovibile>
  return voce.kind === 'file' && typeof voce.remove === 'function' &&
    typeof voce.requestPermission === 'function' && typeof voce.queryPermission === 'function'
}

// Galleria può riunire più cartelle. La conferma deve identificare senza ambiguità ogni file.
export function limiteGalleria(file: Iterable<FileSystemFileHandle>) {
  const nomi = new Set<string>()
  for (const voce of file) {
    if (!rimovibile(voce)) return 'Il browser non consente di eliminare queste foto direttamente. Puoi copiarle o usare «Da cartella».'
    const nome = voce.name.normalize('NFC').toLowerCase()
    if (nomi.has(nome)) return 'Più foto hanno lo stesso nome. Per spostarle selezionane una alla volta, oppure aggiungile come copie.'
    nomi.add(nome)
  }
  return ''
}

async function verificaEsterna(archivio: FileSystemDirectoryHandle, handle: FileSystemFileHandle) {
  if (!nomeValido(handle.name) || !rimovibile(handle) || await archivio.resolve(handle) !== null)
    throw Error('Per spostare le foto, scegli solo file esterni all’archivio ARTECNA.')
}

async function controllaUtente(client: SupabaseClient, utente: string) {
  const { data, error } = await client.auth.getSession()
  if (error || !utente || data.session?.user.id !== utente) throw Error('Accesso cambiato. Riapri la galleria.')
}

async function archivioSeparato(origine: Cartella | undefined, utente: string) {
  const destinazione = await controllaDestinazione(utente)
  const radice = await radiceArchivio(destinazione, utente, false).catch(errore => {
    if (errore instanceof DOMException && errore.name === 'NotFoundError')
      throw Error('Archivio non trovato. Controlla Impostazioni → Backup foto. Per il primo salvataggio puoi usare «Aggiungi foto».')
    throw errore
  })
  if (origine && (nomeProtetto.test(origine.name) || await radice.isSameEntry(origine) ||
      await radice.resolve(origine) !== null || await origine.resolve(radice) !== null)) {
    throw Error('Scegli una cartella separata dall’archivio foto, senza cartelle di backup al suo interno.')
  }
  return radice
}

async function leggiFonte(origine: Cartella | undefined, handle: FileSystemFileHandle, nome: string) {
  if (handle.kind !== 'file' || handle.name !== nome || !nomeValido(nome)) throw Error('Nome file non valido.')
  const corrente = origine ? await origine.getFileHandle(nome, { create: false }) : handle
  if (origine && (corrente.kind !== 'file' || !await corrente.isSameEntry(handle))) throw Error('Foto sostituita.')
  const file = await corrente.getFile()
  if (file.name !== nome || !file.size || file.size > 50 * 1024 * 1024) throw Error('Foto non valida.')
  return file
}

async function verificaCandidato(s: Sessione, foto: Candidato, signal: AbortSignal) {
  signal.throwIfAborted()
  // Rilettura dell'originale registrato, mai della miniatura online.
  const copia = await leggiCopiaLocale(s.archivio, { ...s.input, id: foto.id }, signal)
  if (copia.size !== foto.byte || await sha256(await copia.arrayBuffer()) !== foto.impronta)
    throw Error('Copia non corrispondente.')
  if (!s.origine) await verificaEsterna(s.archivio, foto.handle)
  const file = await leggiFonte(s.origine, foto.handle, foto.nome)
  if (file.lastModified !== foto.modifica || file.size !== foto.byte || await sha256(await file.arrayBuffer()) !== foto.impronta)
    throw Error('Foto di provenienza cambiata.')
  signal.throwIfAborted()
}

async function verificaGruppo(s: Sessione, signal: AbortSignal) {
  signal.throwIfAborted()
  await controllaUtente(s.client, s.utente)
  if (!await s.archivio.isSameEntry(await archivioSeparato(s.origine, s.utente))) throw Error('Archivio cambiato.')
  const indice = await leggiIndiceFoto(s.client, { tipo: 'cantiere', id: s.input.cantiere_id }, signal)
  const registrate = new Set(indice.filter(f => f.cantiere_id === s.input.cantiere_id &&
    f.allegato_v1_id === null && f.id && f.thumbnail_url === riferimentoAnteprima(s.utente, s.input.cantiere_id, f.id).thumbnail_url).map(f => f.id))
  for (const foto of s.candidati) {
    if (!registrate.has(foto.id)) throw Error('Foto assente dalla galleria.')
    await verificaCandidato(s, foto, signal)
  }
  signal.throwIfAborted()
}

export async function importaPerSpostamento(
  client: SupabaseClient, input: DatiFoto, origine: Cartella | undefined, file: FileSystemFileHandle[],
  utente: string, nomeUnivoco: string | undefined, signal: AbortSignal
): Promise<EsitoImportazione> {
  signal.throwIfAborted()
  await controllaUtente(client, utente)
  const archivio = await archivioSeparato(origine, utente)
  if (!origine) {
    const limite = limiteGalleria(file)
    if (limite) throw Error(limite)
    for (const handle of file) {
      signal.throwIfAborted()
      await verificaEsterna(archivio, handle)
    }
  }
  const fonti = new Map<Blob, Fonte>()
  const viste = new Set<string>()
  let escluse = 0
  for (const handle of file) {
    signal.throwIfAborted()
    try {
      const nome = handle.name
      const originale = await leggiFonte(origine, handle, nome)
      const bytes = await originale.arrayBuffer()
      const formato = estensioneFoto(bytes, originale.type)
      const impronta = await sha256(bytes)
      if (viste.has(impronta)) continue
      viste.add(impronta)
      // Lo snapshot del file viene invalidato dal browser se cambia durante la lettura.
      const blob = originale.slice(0, originale.size, formato === 'jpg' ? 'image/jpeg' : 'image/' + formato)
      fonti.set(blob, { handle, nome, impronta, byte: originale.size, modifica: originale.lastModified })
    } catch {
      escluse++
    }
  }
  signal.throwIfAborted()
  const ricevute: RicevutaFoto[] = []
  let incompleto = false
  const salvate = fonti.size ? await salvaFotoGalleria(client, input, [...fonti.keys()], nomeUnivoco,
    () => { incompleto = true }, gruppo => ricevute.push(...gruppo), utente) : 0
  const esito = { salvate, escluse, doppioni: file.length - salvate - escluse }
  if (!salvate) return esito
  try {
    if (incompleto || ricevute.length !== salvate || new Set(ricevute.map(r => r.id)).size !== salvate)
      throw Error('Verifica incompleta.')
    const candidati: Candidato[] = []
    for (const r of ricevute) {
      const fonte = fonti.get(r.blob)
      if (!fonte || r.utente !== utente || !await archivio.isSameEntry(r.archivio)) throw Error('Ricevuta incoerente.')
      fonti.delete(r.blob)
      candidati.push({ ...fonte, id: r.id })
    }
    const sessione = { client, utente, input: { ...input }, origine, archivio, candidati }
    await verificaGruppo(sessione, signal)
    const piano = Object.freeze({ nomi: Object.freeze(candidati.map(f => f.nome)) })
    piani.set(piano, sessione)
    return { ...esito, piano }
  } catch {
    return { ...esito, motivo: 'Controllo incompleto. Verifica la galleria e la cartella di backup.' }
  }
}

function accessoFile(foto: Candidato) {
  if (!rimovibile(foto.handle)) throw Error('File non più accessibile.')
  return foto.handle
}

/** Chiamare solo dal pulsante di conferma dopo aver mostrato la lista completa. */
export async function confermaSpostamento(piano: PianoSpostamento, signal: AbortSignal):
  Promise<{ eliminati: string[]; motivo?: string }> {
  const eliminati: string[] = []
  const s = piani.get(piano)
  piani.delete(piano)
  if (!s || signal.aborted) return { eliminati, motivo: 'Conferma scaduta.' }
  try {
    // Avvia tutte le richieste nello stesso gesto. In Galleria si autorizzano solo
    // gli handle scelti e verificati. Non si apre un selettore di cartelle.
    const accessi = s.origine ? [s.origine] : s.candidati.map(accessoFile)
    const permessi = await Promise.allSettled(accessi.map(async voce => voce.requestPermission({ mode: 'readwrite' })))
    if (permessi.some(p => p.status !== 'fulfilled' || p.value !== 'granted'))
      return { eliminati, motivo: 'Permesso di eliminazione non concesso per tutti i file. Gli originali sono stati conservati.' }
    signal.throwIfAborted()
    await navigator.locks.request('artecna-backup-foto-' + s.utente, async () => {
      await verificaGruppo(s, signal)
      for (const voce of accessi) {
        if (await voce.queryPermission({ mode: 'readwrite' }) !== 'granted') throw Error('Accesso cambiato.')
      }
      for (const foto of s.candidati) {
        signal.throwIfAborted()
        await controllaUtente(s.client, s.utente)
        if (!await s.archivio.isSameEntry(await archivioSeparato(s.origine, s.utente))) throw Error('Accesso cambiato.')
        await verificaCandidato(s, foto, signal)
        const accesso = s.origine ?? accessoFile(foto)
        if (await accesso.queryPermission({ mode: 'readwrite' }) !== 'granted') throw Error('Accesso cambiato.')
        // Mai ricorsivo. Un errore interrompe il gruppo e si rendicontano solo gli esiti certi.
        signal.throwIfAborted()
        if (s.origine) await s.origine.removeEntry(foto.nome, { recursive: false })
        else await accessoFile(foto).remove()
        eliminati.push(foto.nome)
      }
    })
    return { eliminati }
  } catch {
    return { eliminati, motivo: 'Operazione interrotta. Verifica i file, la cartella collegata e i permessi.' }
  }
}
