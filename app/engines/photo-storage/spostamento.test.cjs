/* eslint-disable @typescript-eslint/no-require-imports -- File System Access e sessione interamente in memoria */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
/* eslint-enable @typescript-eslint/no-require-imports */

function compila(nome) {
  const codice = ts.transpileModule(fs.readFileSync(__dirname + '/' + nome + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  return (dipendenze = {}, navigator = {}, finestra = {}) => {
    const exports = {}
    new Function('exports', 'require', 'navigator', 'window', codice)(exports, k => dipendenze[k], navigator, finestra)
    return exports
  }
}

const disco = compila('copiaLocale')()
const carica = compila('spostamento')
const riferimentoAnteprima = (utente, sito, id) => ({ thumbnail_url: 'https://prova.invalid/' + [utente, sito, id].join('/') })
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const utente = id(100)
const sito = { cantiere_id: id(101), cantiere: 'Cantiere prova', data_foto: '2026-12-26', categoria: 'prima', nota: '' }
const signal = () => new AbortController().signal
function foto(nome, variante = 0, data = 123) {
  const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgYPgPAAEDAQBdlO9aAAAAAElFTkSuQmCC', 'base64')
  bytes[45] ^= variante
  return new File([bytes], nome, { type: 'image/png', lastModified: data })
}

class Cartella {
  constructor(name) { this.name = name }
  kind = 'directory'
  voci = new Map()
  rimozioni = []
  permessi = []
  accesso = 'granted'
  async *keys() { yield* this.voci.keys() }
  async *values() { yield* this.voci.values() }
  async isSameEntry(altra) { return this === altra }
  async resolve(altra) {
    if (this === altra) return []
    for (const [nome, voce] of this.voci) if (voce === altra) return [nome]
    return null
  }
  async queryPermission() { return this.accesso }
  async requestPermission(opzioni) { this.permessi.push(opzioni); return this.accesso }
  aggiungi(file) {
    const handle = { kind: 'file', name: file.name, file, async getFile() { return this.file },
      async isSameEntry(altro) { return this === altro } }
    this.voci.set(file.name, handle)
    return handle
  }
  async getFileHandle(nome, opzioni) {
    assert.ok(!opzioni?.create)
    if (this.voci.get(nome)?.kind !== 'file') throw new DOMException('Assente', 'NotFoundError')
    return this.voci.get(nome)
  }
  async getDirectoryHandle(nome, opzioni) {
    assert.ok(!opzioni?.create)
    if (this.voci.get(nome)?.kind !== 'directory') throw new DOMException('Assente', 'NotFoundError')
    return this.voci.get(nome)
  }
  async removeEntry(nome, opzioni) {
    this.rimozioni.push(nome)
    assert.ok(!opzioni?.recursive)
    await this.getFileHandle(nome)
    this.primaDiEliminare?.(nome)
    this.voci.delete(nome)
  }
}

function scenario(opzioni = {}) {
  const origine = new Cartella('Da importare')
  const root = new Cartella(disco.nomeCartellaFoto(utente))
  const copie = new Cartella('C-Cantiere-prova_' + sito.cantiere_id.replaceAll('-', ''))
  root.voci.set(copie.name, copie)
  const file = [origine.aggiungi(foto('uno.png')), origine.aggiungi(foto('due.png', 1))]
  origine.aggiungi(foto('non selezionata.png', 2))
  const indice = []
  const stato = { root, utente, invii: 0 }
  const client = { auth: {
    getSession: async () => ({ data: { session: { user: { id: stato.utente } } } }),
    getUser: async () => ({ data: { user: { id: stato.utente } } }),
  } }
  const motore = carica({
    './copiaLocale': disco,
    './privato': { controllaDestinazione: async () => stato.root, riferimentoAnteprima },
    './lettura': { leggiIndiceFoto: async () => indice },
    './selezione': { async salvaFotoGalleria(_, input, blobs, nome, incompleto, ricevute, atteso) {
      stato.invii++
      assert.equal(atteso, utente)
      assert.equal(input.cantiere_id, sito.cantiere_id)
      if (opzioni.errore) throw Error('Registrazione fallita')
      const salvate = []
      const viste = new Set()
      for (const blob of blobs) {
        const hash = await disco.sha256(await blob.arrayBuffer())
        if (viste.has(hash) || opzioni.presente === hash) continue
        viste.add(hash)
        const chiave = id(indice.length + 1)
        const nomeFile = [sito.data_foto, chiave.replaceAll('-', ''), blob.size, hash].join('_') + '.png'
        copie.aggiungi(new File([blob], nomeFile, { type: 'image/png' }))
        indice.push({ ...sito, id: chiave, allegato_v1_id: null, ...riferimentoAnteprima(utente, sito.cantiere_id, chiave) })
        salvate.push({ id: chiave, blob, utente, archivio: root })
      }
      if (opzioni.incompleto) incompleto()
      if (salvate.length) ricevute(opzioni.ricevute ? opzioni.ricevute(salvate) : salvate)
      return salvate.length
    } },
  }, { locks: { request: async (nome, avvia) => avvia() } }, opzioni.finestra)
  const importa = (s = signal()) => motore.importaPerSpostamento(client, sito, opzioni.galleria ? undefined : origine, file, utente, sito.cantiere, s)
  const conferma = (piano, s = signal()) => motore.confermaSpostamento(piano, s)
  const completa = (scelte = file, recente) => motore.completaSpostamento(client, sito, scelte, utente, signal(), recente)
  const cartella = piano => motore.verificaCartellaOrigine(piano, signal())
  return { stato, origine, copie, root, indice, file, importa, conferma, completa, cartella }
}

test('Selettore di sola lettura, nessuna ricorsione, nessun file nascosto, ambiguo o di backup', async () => {
  const origine = new Cartella('Da importare')
  const sottocartella = new Cartella('Altre foto')
  sottocartella.aggiungi(foto('annidata.png'))
  origine.voci.set(sottocartella.name, sottocartella)
  for (const nome of ['10.PNG', '2.png', '.nascosta.png', 'testo.txt', '../esterna.png',
    'testo\u202e.png', 'senza-data_' + 'f'.repeat(32) + '_200_' + 'a'.repeat(64) + '.png']) {
    origine.aggiungi(foto(nome))
  }
  const finestra = { isSecureContext: true, showDirectoryPicker: async opzioni => {
    assert.equal(opzioni.mode, 'read')
    return origine
  } }
  const motore = carica({}, { locks: {} }, finestra)
  const { cartella, file } = await motore.scegliOrigine()
  assert.equal(cartella, origine)
  assert.deepEqual(file.map(f => f.name), ['2.png', '10.PNG'])
  assert.deepEqual(origine.permessi, [])
  for (const nome of [disco.nomeCartellaFoto(utente), 'C-Prova_' + 'a'.repeat(32), 'Storico-Prova_' + 'b'.repeat(20)]) {
    origine.name = nome
    await assert.rejects(motore.scegliOrigine())
  }
  await assert.rejects(carica({}, { locks: {} }, {}).scegliOrigine())
})

test('Galleria: la scelta multipla conserva gli handle senza aprire cartelle', async () => {
  const { origine, file } = scenario()
  const richieste = []
  const motore = carica({}, { locks: {} }, {
    isSecureContext: true,
    async showOpenFilePicker(opzioni) {
      richieste.push('foto')
      assert.equal(opzioni.multiple, true)
      assert.equal(opzioni.startIn, 'pictures')
      assert.ok(opzioni.types[0].accept['image/*'].includes('.jpg'))
      return [...file, origine.aggiungi(foto('esclusa.txt')), origine.aggiungi(foto('.privata.png'))]
    },
    async showDirectoryPicker() { assert.fail('Nessuna seconda finestra') },
  })
  const selezione = motore.scegliOrigine('foto')
  assert.deepEqual(richieste, ['foto'])
  const scelte = await selezione
  assert.equal(scelte.cartella, undefined)
  assert.deepEqual(scelte.file, file)
  assert.equal(scelte.escluse, 2)
  assert.equal(scelte.file[1], file[1])
  assert.deepEqual(richieste, ['foto'])
  assert.deepEqual(origine.permessi, [])
  assert.deepEqual(origine.rimozioni, [])
})

function galleria() {
  const finestra = {}
  const x = scenario({ galleria: true, finestra })
  const altra = new Cartella('Seconda cartella')
  const permessi = [], rimosse = []
  function diretta(dir, voce) {
    return Object.assign(voce, {
      async getFile() {
        if (dir.voci.get(this.name) !== this) throw new DOMException('Assente', 'NotFoundError')
        return this.file
      },
      async requestPermission(opzioni) { permessi.push([this.name, opzioni.mode]); return 'granted' },
      async queryPermission() { return 'granted' },
      async remove() {
        assert.equal(dir.voci.get(this.name), this)
        dir.voci.delete(this.name)
        rimosse.push(this.name)
      },
    })
  }
  diretta(x.origine, x.file[0])
  x.file[1] = diretta(altra, altra.aggiungi(foto('due.png', 1)))
  return { ...x, altra, permessi, rimosse, diretta, finestra }
}

function gruppo() {
  const x = galleria()
  x.file[1] = x.diretta(x.origine, x.origine.voci.get('due.png'))
  const richieste = []
  x.finestra.showDirectoryPicker = async opzioni => {
    richieste.push(opzioni)
    return x.origine
  }
  return { ...x, richieste }
}

function trascinamento(scelte) {
  const inatteso = () => assert.fail('Il rilascio non deve aprire selettori')
  const motore = carica({}, { locks: {} }, {
    isSecureContext: true, showOpenFilePicker: inatteso, showDirectoryPicker: inatteso,
  })
  const richieste = []
  const dati = {
    files: scelte.map(voce => voce.file),
    items: scelte.map(voce => ({
      kind: 'file', getAsFile: () => voce.file,
      async getAsFileSystemHandle() { richieste.push(voce); return voce },
    })),
  }
  return { dati, richieste, leggi: () => motore.fotoTrascinate(dati) }
}

test('Trascinamento: acquisisce subito tutti i riferimenti senza permessi, salvataggi o rimozioni', async () => {
  const x = galleria()
  const t = trascinamento(x.file)
  t.dati.items.unshift({ kind: 'string' })
  const lettura = t.leggi()
  assert.deepEqual(t.richieste, x.file)
  t.dati.files.length = t.dati.items.length = 0
  const selezione = await lettura
  assert.equal(selezione.file[0], x.file[0])
  assert.equal(selezione.file[1], x.file[1])
  assert.equal(selezione.cartella, undefined)
  assert.equal(x.stato.invii, 0)
  assert.deepEqual(x.permessi, [])
  assert.deepEqual(x.rimosse, [])
})

test('Trascinamento: un riferimento mancante o incoerente consente soltanto le copie per tutto il gruppo', async () => {
  const x = galleria()
  for (const leggi of [
    undefined, () => null, () => { throw Error('Sorgente virtuale') },
    async () => { throw Error('Non disponibile') }, async () => x.file[0],
    async () => ({ ...x.file[1], remove: undefined }), async () => x.altra,
  ]) {
    const t = trascinamento(x.file)
    t.dati.items[1].getAsFileSystemHandle = leggi
    const esito = await t.leggi()
    assert.equal(esito.soloCopie, true)
    assert.deepEqual(esito.file, t.dati.files)
    assert.equal(esito.file[1], x.file[1].file)
  }
  assert.deepEqual(x.permessi, [])
  assert.deepEqual(x.rimosse, [])
})

test('Trascinamento: ignora file estranei, rifiuta cartelle e non cerca omonimi', async () => {
  const x = galleria()
  const estraneo = x.diretta(x.origine, x.origine.aggiungi(foto('note.txt')))
  const selezione = await trascinamento([estraneo, ...x.file]).leggi()
  assert.equal(selezione.escluse, 1)
  assert.deepEqual(selezione.file, x.file)
  const cartella = trascinamento([])
  cartella.dati.items.push({ kind: 'file', getAsFile: () => null, getAsFileSystemHandle: async () => x.altra })
  await assert.rejects(cartella.leggi(), /singole foto/)
  const senzaRiferimenti = trascinamento(x.file)
  senzaRiferimenti.dati.items = []
  assert.equal((await senzaRiferimenti.leggi()).soloCopie, true)
})

test('Trascinamento: una copia rinominata resta alla fonte anche dopo la conferma', async () => {
  const x = gruppo()
  x.file.push(x.diretta(x.altra, x.altra.aggiungi(foto('doppione.png', 1))))
  const selezione = await trascinamento(x.file).leggi()
  x.file.splice(0, x.file.length, ...selezione.file)
  const { piano, salvate, doppioni } = await x.importa()
  assert.deepEqual([salvate, doppioni], [2, 1])
  assert.deepEqual(x.permessi, [])
  assert.deepEqual(x.rimosse, [])
  assert.deepEqual((await x.conferma(piano)).eliminati, ['uno.png', 'due.png'])
  assert.equal(x.richieste.length, 1)
  assert.deepEqual(x.permessi, [])
  assert.equal(x.altra.voci.get('doppione.png'), x.file[2])
})

test('Completa spostamento: verifica solo le foto scelte, nessun invio o rimozione prima della nuova conferma', async () => {
  const x = gruppo()
  x.file.push(x.diretta(x.altra, x.altra.aggiungi(foto('doppione.png', 1))))
  const primo = await x.importa()
  assert.equal(primo.doppioni, 1)
  x.origine.accesso = 'denied'
  assert.deepEqual((await x.conferma(primo.piano)).eliminati, [])
  x.origine.accesso = 'granted'
  await assert.rejects(x.completa(), /due copie identiche/)
  const esito = await x.completa(x.file.slice(0, 2))
  assert.equal(esito.giaSalvate, 2)
  assert.equal(esito.salvate, 0)
  assert.equal(x.stato.invii, 1)
  assert.equal(x.indice.length, 2)
  assert.equal(x.copie.voci.size, 2)
  assert.deepEqual(x.rimosse, [])
  assert.deepEqual((await x.conferma(esito.piano)).eliminati, ['uno.png','due.png'])
  assert.ok(x.altra.voci.has('doppione.png'))
  assert.equal(x.stato.invii, 1)
  assert.deepEqual((await x.conferma(esito.piano)).eliminati, [])
})

test('Completa spostamento: salvataggio, accesso, cantiere e contenuto devono corrispondere tutti', async () => {
  for (const altera of [
    x => x.indice.pop(),
    x => { x.indice[1].cantiere_id = id(200) },
    x => { x.indice[1].thumbnail_url = null },
    x => { x.indice[1].file_path = 'altro' },
    x => { x.indice[1].allegato_v1_id = id(999) },
    x => { x.file[1].file = foto('due.png', 3) },
    x => { x.stato.utente = id(555) },
    x => x.root.voci.set(x.file[0].name, x.file[0]),
    x => x.copie.voci.clear(),
    x => { [...x.copie.voci.values()][1].file = foto('altra.png', 2) },
  ]) {
    const x = galleria()
    await x.importa()
    altera(x)
    await assert.rejects(x.completa(), undefined, String(altera))
    assert.equal(x.stato.invii, 1)
    assert.deepEqual(x.permessi, [])
    assert.deepEqual(x.rimosse, [])
  }
})

test('Rimozione: un successo apparente non conta se il file è ancora presente o la rilettura è negata', async () => {
  for (const revoca of [false, true]) {
    const x = galleria()
    x.file.pop()
    const { piano } = await x.importa()
    let tentativi = 0
    x.file[0].remove = async () => {
      tentativi++
      if (revoca) x.file[0].getFile = async () => { throw new DOMException('Revocato','NotAllowedError') }
    }
    const esito = await x.conferma(piano)
    assert.deepEqual(esito.eliminati, [])
    if (revoca) {
      assert.deepEqual(esito.daVerificare, ['uno.png'])
      assert.equal(esito.alternativa, undefined)
    } else assert.match(esito.motivo, /uno\.png.*ancora presente/)
    await x.conferma(piano)
    assert.equal(tentativi, 1)
  }
})

test('Cartella di origine: dopo un errore sul file singolo rifiuta l’omonimo e attende un nuovo clic', async () => {
  const x = galleria()
  const prima = x.file.shift()
  const { piano } = await x.importa()
  x.file[0].remove = async () => { throw new DOMException('Rifiutato', 'NotAllowedError') }
  const esito = await x.conferma(piano)
  assert.deepEqual(esito.eliminati, [])
  assert.deepEqual(x.permessi, [['due.png', 'readwrite']])
  assert.match(esito.motivo, /Eliminazione.*due\.png.*negato/)
  assert.deepEqual(esito.alternativa.nomi, ['due.png'])
  x.finestra.showDirectoryPicker = async () => x.origine
  await assert.rejects(x.cartella(esito.alternativa), /non contiene/)
  assert.deepEqual(x.origine.rimozioni, [])
  x.finestra.showDirectoryPicker = async opzioni => {
    assert.equal(opzioni.mode, 'read')
    assert.equal(opzioni.startIn, x.file[0])
    return x.altra
  }
  const nuovo = await x.cartella(esito.alternativa)
  assert.deepEqual(x.altra.permessi, [])
  assert.deepEqual(x.altra.rimozioni, [])
  assert.deepEqual(nuovo.piano.nomi, ['due.png'])
  assert.deepEqual((await x.conferma(nuovo.piano)).eliminati, ['due.png'])
  assert.deepEqual(x.altra.rimozioni, ['due.png'])
  assert.equal(x.stato.invii, 1)
  assert.equal(x.origine.voci.has('due.png'), true)
  assert.equal(x.origine.voci.get('uno.png'), prima)
  assert.equal(x.copie.voci.size, 1)
})

test('Galleria: due cartelle e un omonimo identico non autorizzano una cancellazione parziale', async () => {
  const x = galleria()
  x.finestra.showDirectoryPicker = async () => x.origine
  x.file.push(x.diretta(x.altra, x.altra.aggiungi(foto('copia.png', 1))))
  const { piano, salvate, doppioni } = await x.importa()
  assert.deepEqual([salvate, doppioni], [2, 1])
  assert.deepEqual(x.permessi, [])
  assert.deepEqual(x.rimosse, [])
  const esito = await x.conferma(piano)
  assert.deepEqual(esito.eliminati, [])
  assert.match(esito.motivo, /cartelle diverse/)
  assert.deepEqual(esito.riprova.nomi, piano.nomi)
  assert.deepEqual(x.rimosse, [])
  assert.ok(x.origine.voci.has('due.png'))
  assert.ok(x.altra.voci.has('copia.png'))
  assert.equal(x.copie.voci.size, 2)
  assert.deepEqual((await x.conferma(piano)).eliminati, [])
  assert.equal(x.permessi.length, 0)
  assert.deepEqual(x.origine.rimozioni, [])
  assert.deepEqual(x.altra.rimozioni, [])
})

test('Galleria: anche con 20 foto un solo selettore sincrono, nessun permesso individuale o doppia esecuzione', async () => {
  const x = gruppo()
  for (let i = 2; i < 20; i++) x.file.push(x.diretta(x.origine, x.origine.aggiungi(foto('foto-' + i + '.png', i))))
  const { piano } = await x.importa()
  assert.equal(piano.scegliCartella, true)
  assert.equal(x.richieste.length, 0)
  const esito = x.conferma(piano)
  assert.deepEqual(x.richieste, [{ mode: 'readwrite', startIn: x.file[0] }])
  assert.deepEqual((await x.conferma(piano)).eliminati, [])
  assert.deepEqual((await esito).eliminati, piano.nomi)
  assert.equal(x.richieste.length, 1)
  assert.deepEqual(x.origine.rimozioni, piano.nomi)
  assert.deepEqual([...x.origine.voci.keys()], ['non selezionata.png'])
  assert.deepEqual(x.origine.permessi, [])
  assert.deepEqual(x.permessi, [])
  assert.deepEqual(x.rimosse, [])
})

test('Completa spostamento: sei originali già salvati, rimozione individuale bloccata e nessun nuovo invio', async () => {
  const x = gruppo()
  for (let i = 2; i < 6; i++) x.file.push(x.diretta(x.origine, x.origine.aggiungi(foto('foto-' + i + '.png', i))))
  await x.importa()
  for (const voce of x.file) voce.remove = async () => assert.fail('Non usare la rimozione individuale')
  const { piano } = await x.completa()
  assert.deepEqual((await x.conferma(piano)).eliminati, piano.nomi)
  assert.equal(x.richieste.length, 1)
  assert.equal(x.stato.invii, 1)
  assert.equal(x.copie.voci.size, 6)
  assert.equal(x.origine.rimozioni.length, 6)
  assert.deepEqual(x.permessi, [])
})

test('Gruppo: se la scelta si interrompe serve un nuovo clic e non si importano di nuovo le foto', async () => {
  const x = gruppo()
  const { piano } = await x.importa()
  const scegli = x.finestra.showDirectoryPicker
  x.finestra.showDirectoryPicker = async () => { throw new DOMException('Annullato', 'AbortError') }
  const annullato = await x.conferma(piano)
  assert.match(annullato.motivo, /annullata/)
  assert.deepEqual(annullato.riprova.nomi, piano.nomi)
  assert.deepEqual(x.origine.rimozioni, [])
  assert.deepEqual(x.permessi, [])
  x.finestra.showDirectoryPicker = scegli
  assert.deepEqual((await x.conferma(piano)).eliminati, [])
  assert.deepEqual((await x.conferma(annullato.riprova)).eliminati, piano.nomi)
  assert.equal(x.stato.invii, 1)
})

test('Cartella autorizzata: riuso solo per gli stessi originali, permesso, utente e cantiere', async () => {
  const x = gruppo()
  await x.importa()
  const recente = { cartella: x.origine, cantiereId: sito.cantiere_id, utente }
  for (const altro of [{ utente: id(333) }, { cantiereId: id(334) }, { cartella: x.altra }]) {
    assert.equal((await x.completa(x.file, { ...recente, ...altro })).piano.scegliCartella, true)
  }
  x.origine.accesso = 'prompt'
  assert.equal((await x.completa(x.file, recente)).piano.scegliCartella, true)
  x.origine.accesso = 'granted'
  const { piano } = await x.completa(x.file, recente)
  assert.equal(piano.scegliCartella, false)
  assert.equal(piano.nomeCartella, x.origine.name)
  const esito = await x.conferma(piano)
  assert.deepEqual(esito.eliminati, piano.nomi)
  assert.deepEqual(esito.origineAutorizzata, recente)
  assert.deepEqual(x.richieste, [])
  assert.deepEqual(x.permessi, [])
  assert.deepEqual(x.origine.permessi, [])
})

test('Galleria: omonimi nella selezione, API mancante e origine dentro il backup bloccano prima della scrittura', async () => {
  for (const configura of [
    x => x.file.push(x.diretta(x.altra, x.altra.aggiungi(foto('UNO.png', 2)))),
    x => { delete x.file[1].remove },
    x => { delete x.file[1].requestPermission },
    x => { delete x.file[1].queryPermission },
    x => x.root.voci.set(x.file[1].name, x.file[1]),
    x => { x.root.resolve = async () => { throw Error('Percorso non verificabile') } },
  ]) {
    const x = galleria()
    configura(x)
    await assert.rejects(x.importa())
    assert.equal(x.stato.invii, 0)
    assert.deepEqual(x.permessi, [])
    assert.deepEqual(x.rimosse, [])
  }
})

test('Galleria: cartella non autorizzata, file cambiato o verifica fallita proteggono tutto il gruppo', async () => {
  for (const configura of [
    x => { x.origine.accesso = 'denied' },
    x => { x.finestra.showDirectoryPicker = async () => { throw new DOMException('Negato', 'SecurityError') } },
    x => { x.origine.accesso = 'prompt' },
    x => { delete x.finestra.showDirectoryPicker },
    x => { x.file[1].file = foto('due.png', 2) },
    x => { x.file[1].getFile = async () => { throw new DOMException('Assente', 'NotFoundError') } },
    x => x.root.voci.set(x.file[1].name, x.file[1]),
    x => { x.copie.voci.clear() },
    x => { x.indice.pop() },
    x => { x.stato.utente = id(999) },
  ]) {
    const x = gruppo()
    const { piano } = await x.importa()
    assert.ok(piano)
    configura(x)
    const esito = await x.conferma(piano)
    assert.ok(esito.motivo)
    assert.deepEqual(esito.eliminati, [])
    assert.deepEqual(x.origine.rimozioni, [])
    assert.deepEqual(x.permessi, [])
    assert.deepEqual(x.rimosse, [])
  }
})

test('Annullare il selettore foto non apre cartelle. «Da cartella» continua a funzionare separatamente', async () => {
  const { origine } = scenario()
  let cartelle = 0
  const motore = carica({}, { locks: {} }, {
    isSecureContext: true,
    async showOpenFilePicker() { throw new DOMException('Annullato', 'AbortError') },
    async showDirectoryPicker() { cartelle++; return origine },
  })
  await assert.rejects(motore.scegliOrigine('foto'), { name: 'AbortError' })
  assert.equal(cartelle, 0)
  assert.equal((await motore.scegliOrigine('cartella')).cartella, origine)
  assert.equal(cartelle, 1)
  assert.deepEqual(origine.permessi, [])
  assert.deepEqual(origine.rimozioni, [])
})

test('Importazione in sola lettura alla fonte, eliminazione solo dopo conferma e soltanto per le foto importate', async () => {
  const x = scenario()
  const { piano, salvate, escluse, doppioni } = await x.importa()
  assert.deepEqual([salvate, escluse, doppioni], [2, 0, 0])
  assert.deepEqual(piano.nomi, ['uno.png', 'due.png'])
  assert.throws(() => piano.nomi.push('non selezionata.png'))
  assert.deepEqual((await x.conferma({ ...piano })).eliminati, [])
  assert.deepEqual(x.origine.permessi, [])
  assert.deepEqual(x.origine.rimozioni, [])
  const esito = await x.conferma(piano)
  assert.deepEqual(esito.eliminati, ['uno.png', 'due.png'])
  assert.deepEqual(x.origine.permessi, [{ mode: 'readwrite' }])
  assert.deepEqual([...x.origine.voci.keys()], ['non selezionata.png'])
  assert.equal(x.copie.voci.size, 2)
  assert.deepEqual(x.copie.rimozioni, [])
  x.origine.aggiungi(foto('uno.png'))
  assert.deepEqual((await x.conferma(piano)).eliminati, [])
  assert.deepEqual(x.origine.rimozioni, ['uno.png', 'due.png'])
})

test('Un doppione in archivio, una copia rinominata e un file non valido restano alla fonte', async () => {
  const presente = await disco.sha256(await foto('uno.png').arrayBuffer())
  const x = scenario({ presente })
  x.file.push(x.origine.aggiungi(foto('copia.png', 1)), x.origine.aggiungi(new File(['errore'], 'guasto.png')))
  const esito = await x.importa()
  assert.deepEqual([esito.salvate, esito.escluse, esito.doppioni], [1, 1, 2])
  assert.deepEqual(esito.piano.nomi, ['due.png'])
  await x.conferma(esito.piano)
  assert.deepEqual(x.origine.rimozioni, ['due.png'])
})

test('Nessuna eliminazione con salvataggio fallito, confronto incompleto o ricevute incongruenti', async () => {
  const errore = scenario({ errore: true })
  await assert.rejects(errore.importa())
  assert.deepEqual(errore.origine.rimozioni, [])
  for (const opzioni of [
    { incompleto: true }, { ricevute: () => [] },
    { ricevute: ([a]) => [a, a] },
    { ricevute: ([a, b]) => [a, { ...b, blob: a.blob }] },
    { ricevute: ([a, b]) => [{ ...a, blob: b.blob }, { ...b, blob: a.blob }] },
    { ricevute: elenco => elenco.map(r => ({ ...r, archivio: new Cartella(r.archivio.name) })) },
    { ricevute: elenco => elenco.map(r => ({ ...r, utente: id(99) })) },
  ]) {
    const x = scenario(opzioni)
    const esito = await x.importa()
    assert.equal(esito.piano, undefined)
    assert.deepEqual(x.origine.rimozioni, [])
  }
})

test('Nessuna richiesta di cancellazione per una selezione interamente duplicata oppure non leggibile', async () => {
  const x = scenario({ presente: await disco.sha256(await foto('uno.png').arrayBuffer()) })
  x.file.pop()
  const esito = await x.importa()
  assert.equal(esito.doppioni, 1)
  assert.equal(esito.piano, undefined)
  x.origine.voci.clear()
  const assente = await x.importa()
  assert.equal(assente.escluse, 1)
  assert.equal(assente.piano, undefined)
  assert.equal(x.stato.invii, 1)
  assert.deepEqual(x.origine.permessi, [])
  assert.deepEqual(x.origine.rimozioni, [])
})

test('Sorgente uguale, interna o contenente il backup rifiutata prima del salvataggio', async () => {
  for (const configura of [
    x => { x.root.isSameEntry = async altra => altra === x.origine },
    x => x.root.voci.set(x.origine.name, x.origine),
    x => x.origine.voci.set(x.root.name, x.root),
  ]) {
    const x = scenario()
    configura(x)
    await assert.rejects(x.importa())
    assert.equal(x.stato.invii, 0)
    assert.deepEqual(x.origine.rimozioni, [])
  }
})

test('Permesso negato o revocato, annullamento, cambio di utente, archivio, cantiere o indice bloccano la conferma', async () => {
  for (const altera of [
    x => { x.origine.accesso = 'denied' },
    x => { x.origine.queryPermission = async () => 'denied' },
    x => { x.origine.requestPermission = async () => { throw new DOMException('Negato', 'NotAllowedError') } },
    x => { x.stato.utente = id(99) },
    x => { x.stato.root = new Cartella(x.root.name) },
    x => { x.indice[1].cantiere_id = id(99) },
    x => { x.indice[1].allegato_v1_id = id(99) },
    x => { x.indice[1].thumbnail_url = null },
    x => { x.indice[1].thumbnail_url = x.indice[0].thumbnail_url },
    x => { x.indice.pop() },
    (_, c) => c.abort(),
  ]) {
    const x = scenario()
    const { piano } = await x.importa()
    assert.ok(piano)
    const c = new AbortController()
    altera(x, c)
    const esito = await x.conferma(piano, c.signal)
    assert.deepEqual(esito.eliminati, [], String(altera))
    assert.ok(esito.motivo)
    assert.deepEqual((await x.conferma(piano)).eliminati, [])
    assert.deepEqual(x.origine.rimozioni, [])
  }
})

test('Un secondo file cambiato anche a parità di peso, scomparso o sostituito protegge tutto il gruppo', async () => {
  for (const altera of [
    x => { x.file[1].file = foto('due.png', 3) },
    x => { x.file[1].file = foto('due.png', 1, 999) },
    x => { x.origine.voci.delete('due.png') },
    x => x.origine.aggiungi(foto('due.png', 1)),
    x => { [...x.copie.voci.values()][1].file = foto('alterata.png', 3) },
    x => { x.copie.voci.delete([...x.copie.voci.keys()][1]) },
  ]) {
    const x = scenario()
    const { piano } = await x.importa()
    altera(x)
    const esito = await x.conferma(piano)
    assert.deepEqual(esito.eliminati, [], String(altera))
    assert.deepEqual(x.origine.rimozioni, [])
  }
})

test('Il controllo viene ripetuto file per file e segnala con precisione eventuali rimozioni parziali', async () => {
  const x = scenario()
  const { piano } = await x.importa()
  x.origine.primaDiEliminare = () => { x.file[1].file = foto('due.png', 9) }
  const esito = await x.conferma(piano)
  assert.deepEqual(esito.eliminati, ['uno.png'])
  assert.ok(esito.motivo)
  assert.deepEqual(x.origine.rimozioni, ['uno.png'])
  assert.ok(x.origine.voci.has('due.png'))
  assert.equal(x.copie.voci.size, 2)
})

test('Una seconda conferma simultanea non richiede altri permessi e non ripete le eliminazioni', async () => {
  const x = scenario()
  const { piano } = await x.importa()
  const [prima, seconda] = await Promise.all([x.conferma(piano), x.conferma(piano)])
  assert.deepEqual(prima.eliminati, ['uno.png', 'due.png'])
  assert.deepEqual(seconda.eliminati, [])
  assert.equal(x.origine.permessi.length, 1)
  assert.deepEqual(x.origine.rimozioni, prima.eliminati)
})

test('Un annullamento durante la nuova lettura interrompe lo spostamento prima della prima rimozione', async () => {
  const x = scenario()
  const { piano } = await x.importa()
  const controllo = new AbortController()
  const prima = x.file[0].file
  let letture = 0
  const leggi = prima.arrayBuffer.bind(prima)
  prima.arrayBuffer = async () => {
    if (++letture === 2) controllo.abort()
    return leggi()
  }
  const esito = await x.conferma(piano, controllo.signal)
  assert.equal(letture, 2)
  assert.deepEqual(esito.eliminati, [])
  assert.deepEqual(x.origine.rimozioni, [])
})

test('Errore di eliminazione sul primo file interrompe il gruppo senza toccare gli altri file', async () => {
  const x = scenario()
  const { piano } = await x.importa()
  x.origine.primaDiEliminare = () => { throw new DOMException('Permesso revocato', 'NotAllowedError') }
  const esito = await x.conferma(piano)
  assert.deepEqual(esito.eliminati, [])
  assert.ok(esito.motivo)
  assert.deepEqual(x.origine.rimozioni, ['uno.png'])
  assert.equal(x.origine.voci.size, 3)
})

test('Sei foto già salvate: codice del browser, una rilettura mirata e nessun nuovo tentativo', async () => {
  for (const codice of ['UnknownError', 'OperationError', 'InvalidStateError', 'NotSupportedError', 'NetworkError']) {
    const x = gruppo()
    for (let i = 2; i < 6; i++) x.file.push(x.diretta(x.origine, x.origine.aggiungi(foto('foto-' + i + '.png', i))))
    await x.importa()
    const { piano } = await x.completa()
    let letture = 0
    x.origine.primaDiEliminare = () => {
      x.file[0].getFile = async () => { letture++; return x.file[0].file }
      throw new DOMException('Percorso privato', codice)
    }
    const esito = await x.conferma(piano)
    assert.ok(esito.motivo.includes('Codice del browser · ' + codice))
    assert.match(esito.motivo, /uno\.png.*ancora presente.*5 file successivi non toccati/)
    assert.doesNotMatch(esito.motivo, /Percorso privato/)
    assert.deepEqual(esito.eliminati, [])
    assert.deepEqual(esito.daVerificare, [])
    assert.equal(esito.riprova, undefined)
    assert.equal(esito.alternativa, undefined)
    await x.conferma(piano)
    assert.equal(letture, 1)
    assert.deepEqual(x.origine.rimozioni, ['uno.png'])
    assert.equal(x.richieste.length, 1)
    assert.equal(x.stato.invii, 1)
    assert.equal(x.copie.voci.size, 6)
  }
})

test('Dopo un errore il file assente, cambiato o illeggibile non conta come eliminato', async () => {
  for (const [simula, atteso] of [
    [x => x.origine.voci.delete('uno.png'), /non risulta/],
    [x => { x.file[0].file = foto('uno.png', 9) }, /cambiato/],
    [x => x.origine.aggiungi(foto('uno.png')), /non risulta raggiungibile/],
    [x => { x.file[0].getFile = async () => { throw new DOMException('Negato', 'NotAllowedError') } }, /non verificabile/],
    [x => { x.stato.utente = id(999) }, /non verificabile/],
  ]) {
    const x = galleria()
    x.file.pop()
    const { piano } = await x.importa()
    let tentativi = 0
    x.file[0].remove = async () => {
      tentativi++
      simula(x)
      throw new DOMException('privato', 'UnknownError')
    }
    const esito = await x.conferma(piano)
    assert.match(esito.motivo, atteso)
    assert.match(esito.motivo, /UnknownError/)
    assert.doesNotMatch(esito.motivo, /NotAllowedError|ancora presente|privato|successiv/)
    assert.deepEqual(esito.eliminati, [])
    assert.equal(esito.alternativa, undefined)
    assert.equal(tentativi, 1)
  }
})

test('La rilettura della cartella dopo NotFoundError distingue l’originale da un omonimo', async () => {
  for (const sostituito of [false, true]) {
    const x = gruppo()
    const { piano } = await x.importa()
    x.origine.primaDiEliminare = () => {
      if (sostituito) x.origine.aggiungi(foto('uno.png'))
      throw new DOMException('Assente', 'NotFoundError')
    }
    const esito = await x.conferma(piano)
    assert.match(esito.motivo, /NotFoundError/)
    assert.match(esito.motivo, sostituito ? /non verificabile/ : /ancora presente/)
    assert.doesNotMatch(esito.motivo, /non sono più raggiungibili/)
    assert.deepEqual(esito.eliminati, [])
    assert.deepEqual(x.origine.rimozioni, ['uno.png'])
  }
})

test('Errore parziale: conserva solo le rimozioni verificate, senza esporre percorsi o fare altre richieste', async () => {
  const x = scenario()
  x.file.push(x.origine.aggiungi(foto('tre.png', 3)))
  const { piano } = await x.importa()
  x.origine.primaDiEliminare = nome => {
    if (nome === 'due.png') throw new DOMException('privato', '/privato/errore')
  }
  const esito = await x.conferma(piano)
  assert.deepEqual(esito.eliminati, ['uno.png'])
  assert.deepEqual(x.origine.rimozioni, ['uno.png', 'due.png'])
  assert.match(esito.motivo, /due\.png.*non disponibile.*ancora presente.*1 file successivo non toccato/)
  assert.doesNotMatch(esito.motivo, /privato/)
  assert.equal(x.origine.permessi.length, 1)
  assert.equal(x.copie.voci.size, 3)
})
