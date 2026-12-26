export type VoceFoto = {
  id: string
  cantiere_id?: string | null
  cantiere: string
  data_foto?: string | null
  created_at?: string | null
}

const massimo = 50 * 1024 * 1024
const nomeFile = /^(?:\d{4}-\d{2}-\d{2}|senza-data)_([a-f0-9]{32})_([1-9]\d{0,7})_([a-f0-9]{64})(?:-\d+)?\.(jpg|png|gif|webp|heic|heif)$/
const conflitto = () => new Error('Copia locale non coerente. Controlla la cartella di backup.')

export function nomeCartellaFoto(utente: string) {
  return 'ARTECNA-Foto-' + utente.replaceAll('-', '')
}

function identificativo(id: string) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) throw new Error('Identificativo foto o cantiere non valido.')
  return id.toLowerCase().replaceAll('-', '')
}

export async function sha256(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
}

// Controlli del contenitore senza ricodificare la foto o usare l'estensione inviata dal telefono.
export function estensioneFoto(buffer: ArrayBuffer, tipo: string) {
  const b = new Uint8Array(buffer), view = new DataView(buffer)
  const testo = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n))
  const mime = tipo.toLowerCase().split(';')[0].trim()
  let ext = ''
  if (b.length >= 12 && b[0] === 255 && b[1] === 216 && b[2] === 255 && view.getUint16(b.length - 2) === 0xffd9) {
    ext = 'jpg'
  } else if (b.length >= 45 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a
    && testo(12, 4) === 'IHDR' && testo(b.length - 8, 4) === 'IEND') {
    ext = 'png'
  } else if (b.length >= 20 && /^GIF8[79]a$/.test(testo(0, 6)) && b[b.length - 1] === 0x3b) {
    ext = 'gif'
  } else if (b.length >= 20 && testo(0, 4) === 'RIFF' && view.getUint32(4, true) + 8 === b.length
    && testo(8, 4) === 'WEBP' && /^VP8[ LX]$/.test(testo(12, 4))) {
    ext = 'webp'
  } else if (b.length >= 24 && testo(4, 4) === 'ftyp') {
    const fine = view.getUint32(0)
    if (fine >= 16 && fine <= Math.min(4096, b.length - 8) && fine % 4 === 0) {
      const marche = [testo(8, 4)]
      for (let i = 16; i < fine; i += 4) marche.push(testo(i, 4))
      if (marche.some(m => /^hei[cxms]$|^hev[cxms]$/.test(m))) ext = 'heic'
      else if (['mif1', 'msf1'].includes(marche[0]) && !marche.some(m => /^avi[fs]$/.test(m))) ext = 'heif'
    }
  }
  const tipi = ['', 'application/octet-stream', 'image/' + ext]
  if (ext === 'jpg') tipi.push('image/jpeg')
  if (ext === 'heic' || ext === 'heif') tipi.push('image/heic', 'image/heif')
  if (!ext || !tipi.includes(mime)) throw new Error('Formato foto non valido.')
  return ext
}

// Il progetto include dom.iterable ma non dom.asynciterable.
function nomi(dir: FileSystemDirectoryHandle) {
  return (dir as FileSystemDirectoryHandle & { keys(): AsyncIterable<string> }).keys()
}

const cartellaCantiere = /^C-[a-z0-9-]{1,24}_[a-f0-9]{32}$/i
const cartellaStorico = /^Storico-[a-z0-9-]{1,24}_[a-f0-9]{20}$/i
const conflittoRadici = () => new Error('Sono presenti più archivi foto annidati. Controlla le cartelle prima di continuare in Impostazioni → Backup foto.')

// Solo per configurazioni precedenti con due livelli omonimi. Non leggere i byte,
// non spostare file e non considerare una cartella vuota un secondo archivio.
async function contieneCopie(root: FileSystemDirectoryHandle, cartelle: string[]) {
  for (const nome of cartelle) {
    const dir = await root.getDirectoryHandle(nome, { create: false })
    for await (const file of nomi(dir)) {
      if (!nomeFile.test(file)) continue
      if ((await (await dir.getFileHandle(file, { create: false })).getFile()).size) return true
    }
  }
  return false
}

/** Accetta sia il contenitore sia l'archivio dell'utente selezionato direttamente. */
export async function radiceArchivio(
  cartella: FileSystemDirectoryHandle, utente: string, crea: boolean
): Promise<FileSystemDirectoryHandle> {
  const nome = nomeCartellaFoto(utente)
  const atteso = nome.toLowerCase()
  const scelta = cartella.name?.toLowerCase()
  if (scelta && scelta !== atteso && /^artecna-foto-(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(scelta)) {
    throw new Error('La cartella è di un altro utente. Seleziona il tuo archivio in Impostazioni → Backup foto.')
  }
  try {
    const root = scelta === atteso ? cartella : await cartella.getDirectoryHandle(nome, { create: crea })
    // Enumerare la radice verifica anche gli handle con permesso ancora valido ma percorso rimosso.
    const esterne: string[] = []
    let annidata: string | undefined
    for await (const voce of nomi(root)) {
      if (cartellaCantiere.test(voce) || cartellaStorico.test(voce)) esterne.push(voce)
      if (voce.toLowerCase() !== atteso) continue
      if (annidata) throw conflittoRadici()
      annidata = voce
    }
    if (!annidata) return root
    const interna = await root.getDirectoryHandle(annidata, { create: false })
    const interne: string[] = []
    for await (const voce of nomi(interna)) {
      if (voce.toLowerCase() === atteso) throw conflittoRadici()
      if (cartellaCantiere.test(voce) || cartellaStorico.test(voce)) interne.push(voce)
    }
    if (!await contieneCopie(interna, interne)) return root
    if (await contieneCopie(root, esterne)) throw conflittoRadici()
    return interna
  } catch (errore) {
    if (errore instanceof DOMException && errore.name === 'NotFoundError') {
      throw new DOMException('Archivio foto non raggiungibile. Controlla il disco e riseleziona la cartella in Impostazioni → Backup foto.', 'NotFoundError')
    }
    throw errore
  }
}

async function cartella(root: FileSystemDirectoryHandle, voce: Pick<VoceFoto, 'cantiere_id' | 'cantiere'>, signal: AbortSignal, crea: boolean) {
  const nome = voce.cantiere || ''
  const breve = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-')
    .slice(0, 24).replace(/^-|-$/g, '') || 'Senza-nome'
  const id = voce.cantiere_id == null ? null : identificativo(voce.cantiere_id)
  let esistente: string | undefined
  if (id) {
    for await (const voceLocale of nomi(root)) {
      signal.throwIfAborted()
      if (!cartellaCantiere.test(voceLocale) || !voceLocale.toLowerCase().endsWith('_' + id)) continue
      if (esistente) throw conflitto()
      esistente = voceLocale
    }
  }
  // Le foto senza ID restano distinte da quelle attribuite con certezza.
  const nuova = id ? 'C-' + breve + '_' + id : 'Storico-' + breve + '_' + (await sha256(new TextEncoder().encode(nome).buffer)).slice(0, 20)
  signal.throwIfAborted()
  return root.getDirectoryHandle(esistente || nuova, { create: crea && !esistente })
}

type Copia = { file: File; impronta: string; formato: string }

async function cerca(dir: FileSystemDirectoryHandle, id: string, signal: AbortSignal,
  elenco: AsyncIterable<string> | Iterable<string> = nomi(dir)) {
  const incompleti = new Set<string>()
  let presente: Copia | undefined
  for await (const nome of elenco) {
    signal.throwIfAborted()
    if (!nome.toLowerCase().includes('_' + id + '_')) continue
    const campi = nomeFile.exec(nome)
    if (!campi || campi[1] !== id) throw conflitto()
    const file = await (await dir.getFileHandle(nome, { create: false })).getFile()
    // create:true può lasciare un file vuoto in caso di interruzione. Non sovrascriverlo.
    if (!file.size) { incompleti.add(nome); continue }
    if (presente || file.size !== Number(campi[2]) || file.size > massimo) throw conflitto()
    presente = { file, impronta: campi[3], formato: campi[4] }
  }
  signal.throwIfAborted()
  return { presente, incompleti }
}

async function verificaCopia({ file, impronta, formato }: Copia, signal: AbortSignal) {
  const bytes = await file.arrayBuffer()
  signal.throwIfAborted()
  if (bytes.byteLength !== file.size || await sha256(bytes) !== impronta) throw conflitto()
  signal.throwIfAborted()
  if (estensioneFoto(bytes, file.type) !== formato) throw conflitto()
  return bytes
}

/** Solo lettura. Il chiamante include nello storico solo foto assegnabili per nome univoco. */
export async function doppioniArchivio(
  root: FileSystemDirectoryHandle, cantiere: { cantiere_id: string; cantiere: string },
  foto: readonly { id?: string; cantiere_id?: string | null; cantiere: string }[],
  impronte: ReadonlySet<string>, signal: AbortSignal, segnalaIncompleto?: () => void,
  copiaVerificata?: (impronta: string, idCompatto: string) => void
): Promise<Set<string>> {
  signal.throwIfAborted()
  const trovate = new Set<string>()
  if (!impronte.size) return trovate
  identificativo(cantiere.cantiere_id)
  let incompleto = false
  const attuali = new Set<string>(), storiche = new Set<string>()
  for (const f of foto) {
    const gruppo = f.cantiere_id === cantiere.cantiere_id ? attuali
      : f.cantiere_id == null && f.cantiere === cantiere.cantiere ? storiche : null
    if (!gruppo) continue
    if (!f.id) { incompleto = true; continue }
    try { gruppo.add(identificativo(f.id)) } catch { incompleto = true }
  }
  for (const gruppo of [attuali, storiche]) {
    if (!gruppo.size) continue
    let dir: FileSystemDirectoryHandle
    // Una sola enumerazione. I file con un'impronta estranea non vengono aperti.
    const perId = new Map<string, string[]>()
    const candidati = new Set<string>()
    const presenti = new Set<string>()
    try {
      dir = await cartella(root, gruppo === attuali ? cantiere : { cantiere: cantiere.cantiere }, signal, false)
      for await (const nome of nomi(dir)) {
        signal.throwIfAborted()
        const campi = nomeFile.exec(nome)
        const id = campi?.[1] ?? /_([a-f0-9]{32})_/.exec(nome.toLowerCase())?.[1]
        if (!id || !gruppo.has(id)) continue
        if (!perId.has(id)) perId.set(id, [])
        perId.get(id)!.push(nome)
        if (!campi) { incompleto = true; continue }
        presenti.add(id)
        if (impronte.has(campi[3])) candidati.add(id)
      }
    } catch (errore) {
      signal.throwIfAborted()
      if (errore instanceof DOMException && ['NotFoundError', 'TypeMismatchError', 'NotReadableError'].includes(errore.name)) {
        incompleto = true
        continue
      }
      throw errore
    }
    if (presenti.size !== gruppo.size) incompleto = true
    for (const id of candidati) {
      signal.throwIfAborted()
      try {
        const { presente } = await cerca(dir, id, signal, perId.get(id)!)
        if (!presente) { incompleto = true; continue }
        if (!impronte.has(presente.impronta)) continue
        await verificaCopia(presente, signal)
        trovate.add(presente.impronta)
        copiaVerificata?.(presente.impronta, id)
      } catch (errore) {
        signal.throwIfAborted()
        // Una copia mancante, incompleta o non integra non giustifica uno scarto.
        if (errore instanceof DOMException && !['NotFoundError', 'TypeMismatchError', 'NotReadableError'].includes(errore.name)) throw errore
        incompleto = true
      }
    }
  }
  signal.throwIfAborted()
  if (incompleto) segnalaIncompleto?.()
  return trovate
}

/** Nessuna creazione di cartelle o file. Restituisce gli stessi byte verificati. */
export async function leggiCopiaLocale(
  root: FileSystemDirectoryHandle, voce: VoceFoto, signal: AbortSignal
): Promise<Blob> {
  signal.throwIfAborted()
  const id = identificativo(voce.id)
  try {
    const dir = await cartella(root, voce, signal, false)
    const { presente } = await cerca(dir, id, signal)
    if (presente) {
      const bytes = await verificaCopia(presente, signal)
      const type = presente.formato === 'jpg' ? 'image/jpeg' : 'image/' + presente.formato
      return new Blob([bytes], { type })
    }
  } catch (errore) {
    signal.throwIfAborted()
    if (!(errore instanceof DOMException)) throw errore
    if (errore.name === 'TypeMismatchError') throw conflitto()
    if (errore.name !== 'NotFoundError') throw errore
  }
  throw new DOMException('Originale assente nella cartella di backup.', 'NotFoundError')
}

/** Il chiamante serializza le copie nella cartella dell'utente con un Web Lock. */
export async function copiaLocale(
  root: FileSystemDirectoryHandle, voce: VoceFoto, leggi: () => Promise<Blob>, signal: AbortSignal, verifica = false
): Promise<'copiata' | 'presente'> {
  signal.throwIfAborted()
  const id = identificativo(voce.id)
  const dir = await cartella(root, voce, signal, true)
  const { presente, incompleti } = await cerca(dir, id, signal)
  if (presente) {
    if (verifica) await verificaCopia(presente, signal)
    return 'presente'
  }

  const foto = await leggi()
  signal.throwIfAborted()
  if (!foto.size || foto.size > massimo) throw new Error('Foto vuota o superiore a 50 MiB.')
  const bytes = await foto.arrayBuffer()
  const formato = estensioneFoto(bytes, foto.type)
  const impronta = await sha256(bytes)
  const data = (voce.data_foto || voce.created_at || '').match(/^\d{4}-\d{2}-\d{2}/)?.[0] || 'senza-data'
  const base = [data, id, foto.size, impronta].join('_')
  let nome = base + '.' + formato
  for (let n = 1; incompleti.has(nome); n++) nome = base + '-' + n + '.' + formato

  signal.throwIfAborted()
  const destinazione = await dir.getFileHandle(nome, { create: true })
  if ((await destinazione.getFile()).size !== 0) throw conflitto()
  signal.throwIfAborted()
  const flusso = await destinazione.createWritable()
  try {
    signal.throwIfAborted()
    await flusso.write(foto)
    signal.throwIfAborted()
    await flusso.close()
  } catch (errore) {
    await flusso.abort().catch(() => undefined)
    throw errore
  }
  const copia = await destinazione.getFile()
  if (copia.size !== foto.size || await sha256(await copia.arrayBuffer()) !== impronta) throw conflitto()
  signal.throwIfAborted()
  return 'copiata'
}
