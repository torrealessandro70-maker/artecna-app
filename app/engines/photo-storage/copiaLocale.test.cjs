// File System Access in memoria. I test non richiedono accesso a dischi o rete.
class Cartella {
  constructor(nome = '') { this.name = nome }
  cartelle = new Map()
  file = new Map()
  async *keys() { yield* this.cartelle.keys(); yield* this.file.keys() }
  async getDirectoryHandle(nome, opzioni) {
    if (this.solaLettura && opzioni?.create !== false) throw new Error('Creazione cartella non consentita')
    if (!this.cartelle.has(nome) && opzioni?.create) this.cartelle.set(nome, new Cartella(nome))
    if (!this.cartelle.has(nome)) throw new DOMException('Assente', 'NotFoundError')
    return this.cartelle.get(nome)
  }
  async getFileHandle(nome, opzioni) {
    if (this.solaLettura && opzioni?.create !== false) throw new Error('Creazione file non consentita')
    if (!this.file.has(nome) && opzioni?.create) this.file.set(nome, new Blob())
    if (!this.file.has(nome)) throw new DOMException('Assente', 'NotFoundError')
    return {
      getFile: async () => this.file.get(nome),
      createWritable: async () => {
        if (this.solaLettura) throw new Error('Scrittura non consentita')
        let dato
        return {
          write: async blob => { dato = blob; this.inScrittura?.() },
          close: async () => this.file.set(nome, this.trasforma ? this.trasforma(dato) : dato),
          abort: async () => { this.annullato = true },
        }
      },
    }
  }
}

const voce = {
  id: '60c27e77-dff0-480e-8dcc-ea23db391622',
  cantiere_id: 'cf0d074b-38ea-4bc7-bac1-536a9d00b51d',
  cantiere: 'Càsa / nord',
  created_at: '2026-12-25T10:01:02Z',
}
const pixel = {
  png: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgYPgPAAEDAQBdlO9aAAAAAElFTkSuQmCC',
  jpg: '/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAj/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQj/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCewFIh3//Z',
  gif: 'R0lGODlhAQABAIAAAExpcQAA/yH5BAUAAAAALAAAAAABAAEAAAICTAEAOw==',
  webp: 'UklGRjoAAABXRUJQVlA4IC4AAACQAQCdASoBAAEAAUAmJaACdLoAA5gA/vtV4/+lwf/S4P/pcH/pcH8bss4bpAAA',
}
function immagine(ext = 'png') {
  // Per HEIF/HEIC si controllano le firme dei contenitori, senza un decoder di sistema.
  const contenuto = pixel[ext] ? Buffer.from(pixel[ext], 'base64')
    : Buffer.concat([Buffer.of(0, 0, 0, 16), Buffer.from('ftyp' + (ext === 'heif' ? 'mif1' : 'heic')), Buffer.alloc(4), Buffer.of(0, 0, 0, 8), Buffer.from('mdat')])
  return new Blob([contenuto], { type: 'image/' + (ext === 'jpg' ? 'jpeg' : ext) })
}
const controller = () => new AbortController().signal
const mai = async () => { throw new Error('Download non previsto') }

async function suite() {
  const { test } = await import('node:test')
  const { default: a } = await import('node:assert/strict')
  const { readFile } = await import('node:fs/promises')
  const { createHash } = await import('node:crypto')
  const { default: ts } = await import('typescript')
  const codice = await readFile(__dirname + '/copiaLocale.ts', 'utf8')
  const motore = {}
  new Function('exports', ts.transpileModule(codice, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(motore)
  const { copiaLocale, leggiCopiaLocale, doppioniArchivio, sha256, nomeCartellaFoto, radiceArchivio } = motore
  const cartella = root => [...root.cartelle.values()][0]
  const jpg = async () => immagine('jpg')
  const impronta = async ext => sha256(await immagine(ext).arrayBuffer())
  const utente = '40000000-0000-4000-8000-00000000000a'
  const nome = nomeCartellaFoto(utente)

  test('Radice: la selezione diretta anche con maiuscole diverse non genera una sottocartella', async () => {
    const root = new Cartella(nome.toUpperCase())
    root.solaLettura = true
    for (const crea of [false, true]) a.equal(await radiceArchivio(root, utente, crea), root)
    a.equal(root.cartelle.size, 0)
  })

  test('Radice: la directory superiore crea solo se richiesto e riapre la stessa cartella', async () => {
    const disco = new Cartella('Foto')
    await a.rejects(radiceArchivio(disco, utente, false), { name: 'NotFoundError', message: /Impostazioni → Backup foto/ })
    a.equal(disco.cartelle.size, 0)
    const root = await radiceArchivio(disco, utente, true)
    a.equal(root, disco.cartelle.get(nome))
    disco.solaLettura = true
    a.equal(await radiceArchivio(disco, utente, false), root)
    a.equal(disco.cartelle.size, 1)
  })

  test('Radice: archivi di un altro utente esclusi senza letture o creazioni', async () => {
    for (const nomeAltrui of [nomeCartellaFoto(voce.id), 'ARTECNA-Foto-' + voce.id]) {
      const altra = new Cartella(nomeAltrui)
      altra.keys = altra.getDirectoryHandle = () => a.fail('Accesso ad archivio altrui')
      for (const crea of [false, true]) await a.rejects(radiceArchivio(altra, utente, crea), /altro utente/)
    }
  })

  test('Radice: cartella scelta ma rimossa e permesso revocato distinguibili in sola lettura', async () => {
    const root = new Cartella(nome)
    root.keys = () => { throw new DOMException('Stale handle', 'NotFoundError') }
    await a.rejects(radiceArchivio(root, utente, true), { name: 'NotFoundError', message: /riseleziona.*Impostazioni → Backup foto/ })
    root.keys = () => { throw new DOMException('Denied', 'NotAllowedError') }
    await a.rejects(radiceArchivio(root, utente, false), { name: 'NotAllowedError' })
    a.equal(root.cartelle.size, 0)
  })

  test('Radice: il doppio livello residuo con sole cartelle vuote o file incompleti lascia attivo quello esterno', async () => {
    const root = new Cartella(nome)
    await copiaLocale(root, voce, jpg, controller())
    const interna = await root.getDirectoryHandle(nome, { create: true })
    await copiaLocale(interna, voce, jpg, controller())
    const dir = cartella(interna)
    const chiave = [...dir.file.keys()][0]
    dir.file.set(chiave, new Blob())
    root.solaLettura = interna.solaLettura = dir.solaLettura = true
    a.equal(await radiceArchivio(root, utente, true), root)
    a.equal(dir.file.get(chiave).size, 0)
    dir.file.clear()
    a.equal(await radiceArchivio(root, utente, false), root)
    a.equal(root.cartelle.get(nome), interna)
  })

  test('Radice: riusa il livello storico popolato, blocca due archivi attivi senza spostare file', async () => {
    const disco = new Cartella()
    const root = await radiceArchivio(disco, utente, true)
    const interna = await root.getDirectoryHandle(nome, { create: true })
    await copiaLocale(interna, { ...voce, cantiere_id: null }, jpg, controller())
    a.equal(await radiceArchivio(root, utente, true), interna)
    a.equal(await radiceArchivio(disco, utente, false), interna)
    await copiaLocale(root, voce, jpg, controller())
    const vecchie = [...cartella(interna).file]
    disco.solaLettura = root.solaLettura = interna.solaLettura = true
    for (const crea of [false, true]) await a.rejects(radiceArchivio(root, utente, crea), /archivi foto annidati/)
    a.deepEqual([...cartella(interna).file], vecchie)
    a.equal(root.cartelle.size, 2)
    a.equal(interna.cartelle.size, 1)
  })

  test('Doppioni: distingue nessun riscontro da archivio incompleto senza aprire file estranei', async () => {
    const root = new Cartella()
    const hash = await impronta('jpg'), diverso = await impronta('png')
    const altra = { ...voce, id: voce.cantiere_id }
    let segnalazioni = 0
    const cerca = (elenco, impronta) => doppioniArchivio(root, voce, elenco, new Set([impronta]), controller(), () => segnalazioni++)
    a.deepEqual(await cerca([voce, altra], hash), new Set())
    a.equal(segnalazioni, 1)
    await copiaLocale(root, voce, jpg, controller())
    const dir = cartella(root)
    root.solaLettura = dir.solaLettura = true
    const apri = dir.getFileHandle
    dir.getFileHandle = () => a.fail('Nessuna apertura per impronte estranee')
    a.deepEqual(await cerca([voce], diverso), new Set())
    a.equal(segnalazioni, 1)
    dir.getFileHandle = apri
    a.deepEqual(await cerca([voce, altra], hash), new Set([hash]))
    a.equal(segnalazioni, 2)
    const [[nomeFile, originale]] = dir.file
    dir.file.set(nomeFile, new Blob([Buffer.alloc(originale.size)]))
    a.deepEqual(await cerca([voce], hash), new Set())
    a.equal(segnalazioni, 3)
    dir.file.set(nomeFile, new Blob())
    a.deepEqual(await cerca([voce], hash), new Set())
    a.equal(segnalazioni, 4)
    dir.file.set(nomeFile, originale)
    a.deepEqual(await cerca([voce], hash), new Set([hash]))
    a.equal(segnalazioni, 4)
  })

  test('Doppioni: un solo elenco anche dopo rinomina, ignorati altri cantieri, orfani e impronte estranee', async () => {
    const root = new Cartella()
    const altra = { ...voce, id: voce.cantiere_id }
    const orfana = { ...voce, id: '00000000-0000-4000-8000-000000000001' }
    const omonimo = { ...orfana, cantiere_id: voce.id }
    await copiaLocale(root, voce, jpg, controller())
    await copiaLocale(root, altra, async () => immagine('gif'), controller())
    await copiaLocale(root, orfana, async () => immagine('png'), controller())
    await copiaLocale(root, omonimo, async () => immagine('webp'), controller())
    const [dir, estranea] = root.cartelle.values()
    root.solaLettura = dir.solaLettura = true
    let elenchi = 0
    dir.keys = function* () { elenchi++; yield* this.file.keys() }
    estranea.keys = () => a.fail('Accesso ad altro cantiere')
    const aperti = []
    const apri = dir.getFileHandle.bind(dir)
    dir.getFileHandle = (nome, opzioni) => { aperti.push(nome); return apri(nome, opzioni) }
    const hash = await impronta('jpg')
    const richieste = new Set([hash, await impronta('png'), await impronta('webp')])
    const elenco = [voce, altra, omonimo, { ...voce, id: '../' }, { ...voce, id: undefined }]
    const trovate = await doppioniArchivio(root, { ...voce, cantiere: 'Rinominato' }, elenco, richieste, controller())
    a.deepEqual(trovate, new Set([hash]))
    a.equal(elenchi, 1)
    a.deepEqual(aperti, [[...dir.file.keys()][0]])
    a.equal(dir.file.size, 3)
  })

  test('Doppioni: storico solo se indicato e con nome esatto, mai scambiato con la cartella per ID', async () => {
    const root = new Cartella()
    const storica = { ...voce, cantiere_id: null }
    const j = await impronta('jpg'), p = await impronta('png')
    const cerca = elenco => doppioniArchivio(root, voce, elenco, new Set([j, p]), controller())
    root.solaLettura = true
    a.deepEqual(await cerca([voce, storica]), new Set())
    a.equal(root.cartelle.size, 0)
    root.solaLettura = false
    await copiaLocale(root, storica, jpg, controller())
    a.deepEqual(await cerca([voce]), new Set())
    a.deepEqual(await cerca([voce, storica]), new Set([j]))
    await copiaLocale(root, voce, async () => immagine(), controller())
    root.solaLettura = true
    for (const dir of root.cartelle.values()) dir.solaLettura = true
    a.deepEqual(await cerca([voce, { ...storica, cantiere: 'Diverso' }]), new Set([p]))
    a.deepEqual(await cerca([storica]), new Set([j]))
    a.deepEqual(await cerca([voce, storica]), new Set([p, j]))
  })

  test('Doppioni: hash solo nel nome, byte alterati, incompleti o ambigui non fanno scartare la foto', async () => {
    const root = new Cartella()
    await copiaLocale(root, voce, jpg, controller())
    const dir = cartella(root)
    root.solaLettura = dir.solaLettura = true
    const [[nome, originale]] = dir.file
    const secondo = nome.replace('.jpg', '-1.jpg')
    const dati = new Uint8Array(await originale.arrayBuffer())
    dati[50] ^= 1
    const hash = await impronta('jpg')
    const cerca = () => doppioniArchivio(root, voce, [voce], new Set([hash]), controller())
    for (const file of [
      [[nome, new Blob([dati], { type: 'image/jpeg' })]],
      [[nome, new Blob()]], [[nome, originale.slice(1)]], [[nome + '.tmp', originale]],
      [[nome.replace('.jpg', '.png'), originale]], [[nome, originale], [secondo, originale]],
    ]) {
      dir.file = new Map(file)
      a.deepEqual(await cerca(), new Set())
      a.deepEqual([...dir.file], file)
    }
    dir.file = new Map([[nome, new Blob()], [secondo, originale]])
    a.deepEqual(await cerca(), new Set([hash]))
  })

  test('Doppioni: propaga revoca permesso e annullamento anche durante la verifica', async () => {
    const root = new Cartella()
    await copiaLocale(root, voce, jpg, controller())
    const dir = cartella(root)
    const hash = await impronta('jpg')
    const cerca = signal => doppioniArchivio(root, voce, [voce], new Set([hash]), signal)
    const c = new AbortController()
    const [[nome, originale]] = dir.file
    dir.file.set(nome, { size: originale.size, arrayBuffer() { c.abort(); return originale.arrayBuffer() } })
    await a.rejects(cerca(c.signal), { name: 'AbortError' })
    await a.rejects(cerca(c.signal), { name: 'AbortError' })
    dir.getFileHandle = async () => { throw new DOMException('Permesso revocato', 'NotAllowedError') }
    await a.rejects(cerca(controller()), { name: 'NotAllowedError' })
  })

  test('Copie integre, hash da byte originali e nessun nuovo download dopo una rinomina', async () => {
    for (const ext of ['png', 'jpg', 'gif', 'webp', 'heic', 'heif']) {
      const root = new Cartella()
      const foto = immagine(ext)
      const hash = createHash('sha256').update(Buffer.from(await foto.arrayBuffer())).digest('hex')
      a.equal(await copiaLocale(root, voce, async () => foto, controller()), 'copiata')
      const [[nome, file]] = cartella(root).file
      a.equal(nome, '2026-12-25_' + voce.id.replaceAll('-', '') + '_' + foto.size + '_' + hash + '.' + ext)
      a.deepEqual(await file.arrayBuffer(), await foto.arrayBuffer())
      a.equal(await copiaLocale(root, voce, mai, controller()), 'presente')
      a.equal(await copiaLocale(root, { ...voce, cantiere: 'Altro nome' }, mai, controller(), true), 'presente')
      a.equal(root.cartelle.size, 1)
      a.equal(cartella(root).file.size, 1)
    }
  })

  test('Recupero in sola lettura dei sei formati per ID anche dopo una rinomina', async () => {
    for (const ext of ['png', 'jpg', 'gif', 'webp', 'heic', 'heif']) {
      const root = new Cartella()
      const foto = immagine(ext)
      await copiaLocale(root, voce, async () => foto, controller())
      root.solaLettura = cartella(root).solaLettura = true
      const letta = await leggiCopiaLocale(root, { ...voce, cantiere: 'Nome variato' }, controller())
      a.equal(letta.type, foto.type)
      a.deepEqual(await letta.arrayBuffer(), await foto.arrayBuffer())
    }
  })

  test('Originale assente, cantiere omonimo o ID foto diverso, senza creare cartelle e senza ripiego sullo storico', async () => {
    const root = new Cartella()
    const storico = { ...voce, cantiere_id: null }
    await copiaLocale(root, storico, jpg, controller())
    await copiaLocale(root, voce, jpg, controller())
    root.solaLettura = true
    for (const dir of root.cartelle.values()) dir.solaLettura = true
    for (const dati of [{ ...voce, cantiere_id: voce.id }, { ...voce, id: voce.cantiere_id }]) {
      await a.rejects(leggiCopiaLocale(root, dati, controller()), { name: 'NotFoundError', message: /Originale assente/ })
    }
    a.equal(root.cartelle.size, 2)
    const c = new AbortController()
    c.abort()
    await a.rejects(leggiCopiaLocale(root, voce, c.signal), { name: 'AbortError' })
  })

  test('Recupero rifiutato per duplicati, dimensione o hash errati, estensione alterata e contenuto non fotografico', async () => {
    const root = new Cartella()
    await copiaLocale(root, voce, jpg, controller())
    const dir = cartella(root)
    root.solaLettura = dir.solaLettura = true
    const [[nome, foto]] = dir.file
    const falso = Buffer.alloc(foto.size)
    const improntaFalsa = createHash('sha256').update(falso).digest('hex')
    for (const righe of [
      [[nome, foto], [nome.replace('.jpg', '-1.jpg'), foto]],
      [[nome, foto.slice(1)]],
      [[nome, new Blob([falso])]],
      [[nome.replace('.jpg', '.png'), foto]],
      [[nome.replace(/[a-f0-9]{64}/, improntaFalsa), new Blob([falso])]],
    ]) {
      dir.file = new Map(righe)
      await a.rejects(leggiCopiaLocale(root, voce, controller()), /non coerente|Formato foto non valido/)
      a.deepEqual([...dir.file], righe)
    }
  })

  test('Nomi Windows, omonimi e storico separati, UUID errati rifiutati prima della lettura', async () => {
    const root = new Cartella()
    const dati = { ...voce, cantiere: '../../CON:<>|*?"Nùovo\\' + 'x'.repeat(100), data_foto: '../foto.jpg' }
    for (const id of [voce.cantiere_id, voce.id, null]) {
      await copiaLocale(root, { ...dati, cantiere_id: id }, jpg, controller())
    }
    a.equal(root.cartelle.size, 3)
    for (const [nome, dir] of root.cartelle) {
      a.match(nome, /^(C|Storico)-CON-Nuovo-x+_[a-f0-9]+$/)
      a.ok(nome.length <= 60)
      a.match([...dir.file.keys()][0], /^senza-data_[a-z0-9_]+\.jpg$/)
    }
    for (const campo of ['id', 'cantiere_id']) {
      await a.rejects(copiaLocale(root, { ...voce, [campo]: '../traccia' }, mai, controller()), /Identificativo/)
    }
  })

  test('Nessuna scrittura per file vuoti, HTML, SVG, contenuto troncato, tipo alterato o oltre 50 MiB', async () => {
    const root = new Cartella()
    for (const falso of [
      new Blob(), new Blob(['<html>'], { type: 'image/jpeg' }), new Blob(['<svg/>'], { type: 'image/png' }),
      immagine().slice(0, 32, 'image/png'), immagine().slice(0, undefined, 'image/svg+xml'),
      { size: 50 * 1024 * 1024 + 1, arrayBuffer: mai },
    ]) await a.rejects(copiaLocale(root, voce, async () => falso, controller()), /Formato|50 MiB/)
    a.equal(cartella(root).file.size, 0)
  })

  test('Verifica locale su richiesta, cambio dei byte e dimensione anomala non sovrascrivono il file', async () => {
    const root = new Cartella()
    await copiaLocale(root, voce, jpg, controller())
    const dir = cartella(root)
    const [[nome, foto]] = dir.file
    for (const n of [foto.size, foto.size - 1]) {
      const manomessa = new Blob([Buffer.alloc(n)])
      dir.file.set(nome, manomessa)
      await a.rejects(copiaLocale(root, voce, mai, controller(), n === foto.size), /non coerente/)
      a.equal(dir.file.get(nome), manomessa)
    }
  })

  test('Verifica del file riletto dopo la chiusura anche a parità di lunghezza', async () => {
    const root = new Cartella()
    const leggi = async () => {
      cartella(root).trasforma = blob => new Blob([Buffer.alloc(blob.size)])
      return immagine()
    }
    await a.rejects(copiaLocale(root, voce, leggi, controller()), /non coerente/)
  })

  test('Annullamento durante la copia e ripresa senza sovrascrivere residui a zero byte', async () => {
    const root = new Cartella()
    const c = new AbortController()
    const leggi = async () => {
      cartella(root).inScrittura = () => c.abort()
      return immagine()
    }
    await a.rejects(copiaLocale(root, voce, leggi, c.signal), { name: 'AbortError' })
    const dir = cartella(root)
    a.ok(dir.annullato)
    const [[nome, residuo]] = dir.file
    a.equal(residuo.size, 0)
    await a.rejects(copiaLocale(root, voce, mai, c.signal), { name: 'AbortError' })
    a.equal(await copiaLocale(root, voce, leggi, controller()), 'copiata')
    a.equal(dir.file.get(nome), residuo)
    a.equal(await copiaLocale(root, voce, mai, controller(), true), 'presente')
  })

  test('Permessi revocati ed esaurimento spazio propagati al gestore', async () => {
    for (const nome of ['NotAllowedError', 'QuotaExceededError']) {
      const root = new Cartella()
      const leggi = async () => {
        cartella(root).inScrittura = () => { throw new DOMException('Errore locale', nome) }
        return immagine()
      }
      await a.rejects(copiaLocale(root, voce, leggi, controller()), { name: nome })
      a.ok(cartella(root).annullato)
    }
  })
}

void suite()
