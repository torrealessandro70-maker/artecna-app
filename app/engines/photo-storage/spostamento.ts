import type { SupabaseClient } from '@supabase/supabase-js'
import type { Cartella } from './destinazione'
import { doppioniArchivio, estensioneFoto, leggiCopiaLocale, radiceArchivio, sha256 } from './copiaLocale'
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
  client: SupabaseClient; utente: string; input: Pick<DatiFoto, 'cantiere' | 'cantiere_id'>; origine: Cartella | undefined
  archivio: FileSystemDirectoryHandle; candidati: Candidato[]
  cartellaGiaAutorizzata?: boolean
}
type Avanzamento = (fase: string, nome?: string) => void
export type OrigineAutorizzata = { cartella: Cartella; utente: string; cantiereId: string }
export type EsitoRimozione = {
  eliminati: string[]
  daVerificare?: string[]
  motivo?: string
  alternativa?: PianoSpostamento
  riprova?: PianoSpostamento
  origineAutorizzata?: OrigineAutorizzata
}
export type PianoSpostamento = {
  readonly nomi: readonly string[]
  readonly scegliCartella: boolean
  readonly nomeCartella?: string
}
export type EsitoImportazione = {
  salvate: number; doppioni: number; escluse: number; piano?: PianoSpostamento; motivo?: string
  giaSalvate?: number
}

// Il piano è monouso, resta in memoria nel componente e non sopravvive al cambio pagina.
const piani = new WeakMap<PianoSpostamento, Sessione>()
const nomeFoto = /\.(?:jpe?g|png|gif|webp|heic|heif)$/i
const nomeCopia = /^(?:\d{4}-\d{2}-\d{2}|senza-data)_[a-f0-9]{32}_\d+_[a-f0-9]{64}/i
const nomeProtetto = /^(?:ARTECNA-Foto-|(?:C-|Storico-).+_[a-f0-9]{20,32}$)/i
const nomeValido = (nome: string) => nomeFoto.test(nome) && !nomeCopia.test(nome) &&
  !/[\\/\u202a-\u202e\u2066-\u2069]/.test(nome) && !nome.startsWith('.')

type Selettori = Window & {
  showDirectoryPicker?: (opzioni: { mode: 'read' | 'readwrite'; id?: string; startIn?: FileSystemFileHandle }) => Promise<Cartella>
  showOpenFilePicker?: (opzioni: {
    multiple: true; startIn: 'pictures'; id: string
    types: { description: string; accept: Record<string, string[]> }[]
  }) => Promise<FileSystemFileHandle[]>
}

export function selettoreFotoDisponibile() {
  const finestra = window as Selettori
  return finestra.isSecureContext && !!navigator.locks && !!finestra.showDirectoryPicker && !!finestra.showOpenFilePicker
}

function selezioneGalleria(scelte: FileSystemFileHandle[]) {
  const file = scelte.filter(f => f.kind === 'file' && nomeValido(f.name))
  if (!file.length) throw Error('Seleziona foto in formato JPG, PNG, GIF, WebP, HEIC o HEIF esterne al backup ARTECNA.')
  return { cartella: undefined, file, escluse: scelte.length - file.length }
}

export function selezioneCopie(scelte: File[]) {
  const file = scelte.filter(f => nomeValido(f.name) && f.size > 0)
  if (!file.length) throw Error('Seleziona le singole foto. Per aprire una cartella usa «Da cartella».')
  return { cartella: undefined, file, escluse: scelte.length - file.length, soloCopie: true as const }
}

type ElementoTrascinato = DataTransferItem & {
  getAsFileSystemHandle?: () => Promise<FileSystemFileHandle | FileSystemDirectoryHandle | null>
}

export async function fotoTrascinate(dati: DataTransfer) {
  // Il browser rende gli elementi disponibili solo durante l'evento drop.
  // Acquisisci file e richieste di accesso prima del primo await.
  const elementi: ElementoTrascinato[] = Array.from(dati.items ?? []).filter(voce => voce.kind === 'file')
  const file = Array.from(dati.files)
  if (!file.length) {
    for (const voce of elementi) {
      const copia = voce.getAsFile?.()
      if (copia) file.push(copia)
    }
  }
  if (!selettoreFotoDisponibile() || !elementi.length || elementi.length !== file.length) return selezioneCopie(file)
  const risultati = await Promise.all(elementi.map(async voce => {
    try { return await voce.getAsFileSystemHandle?.() } catch { return null }
  }))
  const originali: FileSystemFileHandle[] = []
  for (const [indice, voce] of risultati.entries()) {
    // Non ricostruire riferimenti per nome e non spostare soltanto una parte
    // se una fonte fornisce copie virtuali o riferimenti incompleti.
    if (!voce || voce.kind !== 'file' || voce.name !== file[indice].name || typeof voce.getFile !== 'function' || !rimovibile(voce)) {
      return selezioneCopie(file)
    }
    originali.push(voce)
  }
  return selezioneGalleria(originali)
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
    return selezioneGalleria(scelte)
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

async function verificaCandidato(s: Sessione, foto: Candidato, signal: AbortSignal, segnala?: Avanzamento) {
  signal.throwIfAborted()
  segnala?.('Verifica della copia di backup', foto.nome)
  // Rilettura dell'originale registrato, mai della miniatura online.
  const copia = await leggiCopiaLocale(s.archivio, { ...s.input, id: foto.id }, signal)
  if (copia.size !== foto.byte || await sha256(await copia.arrayBuffer()) !== foto.impronta)
    throw Error('Copia non corrispondente.')
  segnala?.('Verifica del file di provenienza', foto.nome)
  if (!s.origine) await verificaEsterna(s.archivio, foto.handle)
  else if (await s.archivio.resolve(foto.handle) !== null) throw Error('Foto di provenienza interna al backup.')
  const file = await leggiFonte(s.origine, foto.handle, foto.nome)
  if (file.lastModified !== foto.modifica || file.size !== foto.byte || await sha256(await file.arrayBuffer()) !== foto.impronta)
    throw Error('Foto di provenienza cambiata.')
  signal.throwIfAborted()
}

async function fotoRegistrate(s: Sessione, signal: AbortSignal) {
  const indice = await leggiIndiceFoto(s.client, { tipo: 'cantiere', id: s.input.cantiere_id }, signal)
  return indice.filter((f): f is typeof f & { id: string } =>
    f.cantiere_id === s.input.cantiere_id && f.file_url == null && f.file_path == null &&
    f.allegato_v1_id === null && !!f.id && f.thumbnail_url === riferimentoAnteprima(s.utente, s.input.cantiere_id, f.id).thumbnail_url)
}

async function verificaGruppo(s: Sessione, signal: AbortSignal, segnala?: Avanzamento) {
  signal.throwIfAborted()
  segnala?.('Verifica dell’accesso')
  await controllaUtente(s.client, s.utente)
  segnala?.('Verifica della cartella di backup')
  if (!await s.archivio.isSameEntry(await archivioSeparato(s.origine, s.utente))) throw Error('Archivio cambiato.')
  segnala?.('Verifica dell’elenco foto del cantiere')
  const registrate = new Set((await fotoRegistrate(s, signal)).map(f => f.id))
  for (const foto of s.candidati) {
    segnala?.('Verifica dell’elenco foto del cantiere', foto.nome)
    if (!registrate.has(foto.id)) throw Error('Foto assente dalla galleria.')
    await verificaCandidato(s, foto, signal, segnala)
  }
  signal.throwIfAborted()
}

function registraPiano(sessione: Sessione) {
  const piano = Object.freeze({
    nomi: Object.freeze(sessione.candidati.map(f => f.nome)),
    scegliCartella: !sessione.origine && sessione.candidati.length > 1,
    nomeCartella: sessione.origine?.name,
  })
  piani.set(piano, sessione)
  return piano
}

// Nessuna scansione o ricerca per nome nel PC. Tutte le voci devono essere
// proprio quelle selezionate, anche quando due cartelle hanno file omonimi.
async function contieneOriginali(cartella: Cartella, s: Sessione, signal: AbortSignal) {
  if (nomeProtetto.test(cartella.name)) return false
  for (const foto of s.candidati) {
    signal.throwIfAborted()
    const voce = await cartella.getFileHandle(foto.nome, { create: false }).catch(() => null)
    if (!voce || !await voce.isSameEntry(foto.handle)) return false
  }
  signal.throwIfAborted()
  return true
}

async function preparaPiano(s: Sessione, signal: AbortSignal, recente?: OrigineAutorizzata) {
  if (!s.origine && recente && recente.utente === s.utente && recente.cantiereId === s.input.cantiere_id) {
    const cartella = recente.cartella
    try {
      if (await cartella.queryPermission({ mode: 'readwrite' }) === 'granted' &&
          await contieneOriginali(cartella, s, signal)) {
        return registraPiano({ ...s, origine: cartella, cartellaGiaAutorizzata: true })
      }
    } catch {
      // Cartella non più disponibile. La nuova scelta richiede un gesto esplicito.
      signal.throwIfAborted()
    }
  }
  signal.throwIfAborted()
  return registraPiano(s)
}

// Comando distinto dall'importazione. Considera solo la nuova selezione esplicita.
// Un doppione della precedente importazione non identifica il file di provenienza.
export async function completaSpostamento(
  client: SupabaseClient, input: Sessione['input'], file: FileSystemFileHandle[],
  utente: string, signal: AbortSignal, recente?: OrigineAutorizzata
): Promise<EsitoImportazione> {
  signal.throwIfAborted()
  if (!file.length) throw Error('Seleziona le foto già salvate.')
  const limite = limiteGalleria(file)
  if (limite) throw Error(limite)
  await controllaUtente(client, utente)
  const archivio = await archivioSeparato(undefined, utente)
  const sessione: Sessione = { client, utente, input: { ...input }, origine: undefined, archivio, candidati: [] }
  const fonti = new Map<string, Fonte>()
  for (const handle of file) {
    signal.throwIfAborted()
    await verificaEsterna(archivio, handle)
    const originale = await leggiFonte(undefined, handle, handle.name)
    const bytes = await originale.arrayBuffer()
    estensioneFoto(bytes, originale.type)
    const impronta = await sha256(bytes)
    if (fonti.has(impronta)) throw Error('Hai scelto due copie identiche. Seleziona un solo originale per foto.')
    fonti.set(impronta, { handle, nome: handle.name, byte: originale.size, modifica: originale.lastModified, impronta })
  }
  const indice = await fotoRegistrate(sessione, signal)
  const perId = new Map(indice.map(f => [f.id.replaceAll('-', '').toLowerCase(), f.id]))
  const trovate = new Map<string, string>()
  let incompleto = false
  await doppioniArchivio(archivio, input, indice, new Set(fonti.keys()), signal, () => { incompleto = true },
    (impronta, id) => {
      const registrata = perId.get(id)
      if (!registrata || trovate.has(impronta)) incompleto = true
      else trovate.set(impronta, registrata)
    })
  if (incompleto) throw Error('Verifica incompleta o più originali corrispondenti. Controlla il backup di questo cantiere.')
  for (const fonte of fonti.values()) {
    const id = trovate.get(fonte.impronta)
    if (!id) throw Error('Nessuna copia identica verificata nel backup di questo cantiere per «' + fonte.nome + '».')
    sessione.candidati.push({ ...fonte, id })
  }
  await verificaGruppo(sessione, signal)
  return { salvate: 0, giaSalvate: file.length, escluse: 0, doppioni: 0, piano: await preparaPiano(sessione, signal, recente) }
}

// Percorso alternativo su richiesta. Il selettore suggerisce la cartella del primo file.
// Accetta solo gli stessi file, mai copie omonime, anche se hanno contenuto identico.
export async function verificaCartellaOrigine(piano: PianoSpostamento, signal: AbortSignal) {
  signal.throwIfAborted()
  const s = piani.get(piano)
  const finestra = window as Selettori
  if (!s || s.origine || !s.candidati.length || !finestra.showDirectoryPicker)
    throw Error('Selezione non disponibile. Riapri la galleria.')
  const cartella = await finestra.showDirectoryPicker({ mode: 'read', startIn: s.candidati[0].handle })
  signal.throwIfAborted()
  if (!await contieneOriginali(cartella, s, signal))
    throw Error('Questa cartella non contiene tutti gli originali selezionati. Scegli una cartella alla volta.')
  const sessione = { ...s, origine: cartella }
  await verificaGruppo(sessione, signal)
  signal.throwIfAborted()
  if (!piani.delete(piano)) throw Error('Conferma scaduta.')
  return { cartella, piano: registraPiano(sessione) }
}

export async function importaPerSpostamento(
  client: SupabaseClient, input: DatiFoto, origine: Cartella | undefined, file: FileSystemFileHandle[],
  utente: string, nomeUnivoco: string | undefined, signal: AbortSignal, recente?: OrigineAutorizzata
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
    return { ...esito, piano: await preparaPiano(sessione, signal, recente) }
  } catch {
    return { ...esito, motivo: 'Controllo incompleto. Verifica la galleria e la cartella di backup.' }
  }
}

function accessoFile(foto: Candidato) {
  if (!rimovibile(foto.handle)) throw Error('File non più accessibile.')
  return foto.handle
}

// Una Promise risolta non basta per dichiarare sparito il file. Se il browser
// revoca la lettura subito dopo remove(), l'esito resta esplicitamente incerto.
async function verificaAssenza(s: Sessione, foto: Candidato) {
  try {
    if (s.origine) await s.origine.getFileHandle(foto.nome, { create: false })
    else await foto.handle.getFile()
    return 'presente'
  } catch (e) {
    return e instanceof DOMException && e.name === 'NotFoundError' ? 'assente' : 'incerta'
  }
}

function spiegaInterruzione(e: unknown, generico = 'Operazione interrotta. Verifica il dispositivo e la connessione.') {
  if (e instanceof DOMException) {
    switch (e.name) {
      case 'NotAllowedError':
      case 'SecurityError': return 'Il browser o il dispositivo ha negato l’accesso. Controlla i permessi.'
      case 'InvalidModificationError':
      case 'NoModificationAllowedError':
      case 'NotReadableError': return 'File occupato o protetto. Chiudi le app che lo usano e controlla che sia disponibile sul PC.'
      case 'NotFoundError': return 'Il file o la cartella non sono più raggiungibili. Controlla il dispositivo e la sincronizzazione.'
      case 'NotSupportedError': return 'Operazione non supportata per questa posizione.'
      case 'NetworkError': return 'Errore di rete. Controlla il collegamento al dispositivo.'
      case 'AbortError': return 'Operazione annullata.'
    }
  }
  if (e instanceof Error && !(e instanceof DOMException) && /^(Accesso cambiato|Archivio |Foto |Copia |Elenco foto|Per aggiungere foto|Per spostare le foto|File ancora presente|Permesso di eliminazione|File non più accessibile)/.test(e.message)) return e.message
  return generico
}

// Il dispositivo può rispondere con un errore anche dopo aver ricevuto il
// comando. Questa sola rilettura non autorizza un nuovo tentativo né prova
// che la rimozione sia avvenuta sul telefono.
async function controllaDopoErrore(s: Sessione, foto: Candidato, signal: AbortSignal) {
  try {
    signal.throwIfAborted()
    await controllaUtente(s.client, s.utente)
    signal.throwIfAborted()
    let file: File
    try {
      file = await leggiFonte(s.origine, foto.handle, foto.nome)
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotFoundError') return 'assente'
      return 'incerta'
    }
    signal.throwIfAborted()
    if (file.size !== foto.byte || file.lastModified !== foto.modifica ||
        await sha256(await file.arrayBuffer()) !== foto.impronta) return 'cambiata'
    signal.throwIfAborted()
    return 'presente'
  } catch {
    return 'incerta'
  }
}

function diagnosiEliminazione(e: unknown, stato: Awaited<ReturnType<typeof controllaDopoErrore>>, successivi: number) {
  // Non mostrare messaggi nativi che potrebbero contenere percorsi privati.
  const codice = (e instanceof DOMException || e instanceof Error) && /^[A-Za-z]{1,48}Error$/.test(e.name)
    ? e.name : 'non disponibile'
  const esiti = {
    presente: 'Il file è ancora presente nella cartella di origine.',
    assente: 'Il file non risulta raggiungibile nella cartella. Verifica sul dispositivo prima di riprovare.',
    incerta: 'Presenza del file non verificabile. Controlla sul dispositivo prima di riprovare.',
    cambiata: 'Il file trovato è cambiato. Controlla la cartella di origine.',
  }
  return [
    'Codice del browser · ' + codice,
    e instanceof DOMException && e.name !== 'NotFoundError' ? spiegaInterruzione(e, '') : '',
    esiti[stato],
    successivi === 1 ? '1 file successivo non toccato.' : successivi > 1 ? successivi + ' file successivi non toccati.' : '',
  ].filter(Boolean).join(' · ')
}

/** Chiamare solo dal pulsante di conferma dopo aver mostrato la lista completa. */
export async function confermaSpostamento(
  piano: PianoSpostamento, signal: AbortSignal, aggiorna?: (testo: string) => void
): Promise<EsitoRimozione> {
  const eliminati: string[] = [], daVerificare: string[] = []
  const iniziale = piani.get(piano)
  piani.delete(piano)
  if (!iniziale || signal.aborted) return { eliminati, motivo: 'Conferma scaduta.' }
  let s: Sessione = iniziale
  let fase = ''
  let diagnosi = ''
  let alternativaConsentita = false
  const segnala: Avanzamento = (passo, nome) => {
    fase = nome ? passo + ' · ' + nome : passo
    aggiorna?.(fase + '…')
  }
  try {
    if (piano.scegliCartella) {
      // Apri il selettore nello stesso gesto di conferma. Non chiedere mai
      // in alternativa N permessi sui file se la cartella non è utilizzabile.
      segnala('Autorizzazione della cartella di origine')
      const finestra = window as Selettori
      const riprova = (motivo: string): EsitoRimozione => ({
        eliminati, motivo: motivo + ' Nessun originale eliminato.',
        riprova: signal.aborted ? undefined : registraPiano(iniziale),
      })
      if (!finestra.showDirectoryPicker) return riprova('Selezione della cartella non disponibile. Usa Edge o Chrome sul PC.')
      try {
        const cartella = await finestra.showDirectoryPicker({ mode: 'readwrite', startIn: s.candidati[0].handle })
        signal.throwIfAborted()
        if (await cartella.queryPermission({ mode: 'readwrite' }) !== 'granted')
          return riprova('Modifica della cartella non autorizzata.')
        if (!await contieneOriginali(cartella, s, signal))
          return riprova('La cartella scelta non contiene tutti gli originali selezionati. Se provengono da cartelle diverse, usa «Completa spostamento» per una cartella alla volta.')
        s = { ...s, origine: cartella }
      } catch (e) {
        return riprova(e instanceof DOMException && e.name === 'AbortError'
          ? 'Selezione della cartella annullata.' : 'Cartella non accessibile. Controlla la posizione delle foto e il permesso di modifica.')
      }
    } else if (!s.cartellaGiaAutorizzata) {
      const voce = s.origine ?? accessoFile(s.candidati[0])
      segnala('Autorizzazione', voce.name)
      if (await voce.requestPermission({ mode: 'readwrite' }) !== 'granted')
        throw Error('Permesso di eliminazione non concesso. Gli originali sono stati conservati.')
    }
    signal.throwIfAborted()
    const accesso = s.origine ?? accessoFile(s.candidati[0])
    segnala('In attesa del backup foto')
    await navigator.locks.request('artecna-backup-foto-' + s.utente, async () => {
      await verificaGruppo(s, signal, segnala)
      segnala('Verifica del permesso', accesso.name)
      if (await accesso.queryPermission({ mode: 'readwrite' }) !== 'granted') throw Error('Permesso di eliminazione revocato.')
      for (const [indice, foto] of s.candidati.entries()) {
        signal.throwIfAborted()
        segnala('Verifica dell’accesso')
        await controllaUtente(s.client, s.utente)
        segnala('Verifica della cartella di backup')
        if (!await s.archivio.isSameEntry(await archivioSeparato(s.origine, s.utente))) throw Error('Archivio cambiato.')
        await verificaCandidato(s, foto, signal, segnala)
        segnala('Verifica del permesso', foto.nome)
        if (await accesso.queryPermission({ mode: 'readwrite' }) !== 'granted') throw Error('Permesso di eliminazione revocato.')
        segnala('Eliminazione', foto.nome)
        signal.throwIfAborted()
        try {
          if (s.origine) await s.origine.removeEntry(foto.nome, { recursive: false })
          else await accessoFile(foto).remove()
        } catch (e) {
          aggiorna?.('Controllo in sola lettura dopo l’errore…')
          const stato = await controllaDopoErrore(s, foto, signal)
          alternativaConsentita = !s.origine && stato === 'presente'
          diagnosi = diagnosiEliminazione(e, stato, s.candidati.length - indice - 1)
          throw e
        }
        segnala('Controllo dopo l’eliminazione', foto.nome)
        const stato = await verificaAssenza(s, foto)
        if (stato === 'presente') {
          alternativaConsentita = !s.origine
          throw Error('File ancora presente. La rimozione non è riuscita.')
        }
        if (stato === 'assente') eliminati.push(foto.nome)
        else daVerificare.push(foto.nome)
      }
    })
    const origineAutorizzata = s.origine
      ? { cartella: s.origine, utente: s.utente, cantiereId: s.input.cantiere_id } : undefined
    return { eliminati, daVerificare, origineAutorizzata }
  } catch (e) {
    // Mai ripetere una rimozione in automatico. L'eventuale alternativa richiede
    // una cartella scelta e verificata e una nuova conferma dell'utente.
    const candidati = s.candidati.filter(f => !eliminati.includes(f.nome) && !daVerificare.includes(f.nome))
    const alternativa = alternativaConsentita && !daVerificare.length && !signal.aborted && candidati.length
      ? registraPiano({ ...s, candidati }) : undefined
    const motivo = diagnosi || spiegaInterruzione(e)
    return { eliminati, daVerificare, alternativa, motivo: fase + ' · ' + motivo }
  }
}
