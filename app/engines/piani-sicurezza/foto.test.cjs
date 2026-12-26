/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
require('../preventivo-generation/supporto-tsx.cjs')
const { anteprimaFotoPiano, fotoDelPiano, preparaFotoPiano } = require('./foto.ts')
const { riferimentoAnteprima } = require('../photo-storage/privato.ts')
const id = n => '0000000' + n + '-1111-4111-8111-111111111111'
const utente = id(1), sito = id(2)
const foto = { id: id(3), cantiere_id: sito, cantiere: 'Prova', allegato_v1_id: null }
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64')
const file = (dati, type = 'image/png') => new File([dati], 'test', { type })

test('esclude omonimi, foto senza cantiere certo e allegati senza identità completa', () => {
  const allegato = { ...foto, id: id(4), allegato_v1_id: id(5), rapportino_id: id(6) }
  const elenco = [foto, { ...foto, cantiere_id: id(9) }, { ...foto, cantiere_id: null }, allegato,
    { ...allegato, rapportino_id: null }, { ...foto, allegato_v1_id: undefined }, { ...foto, id: '' }]
  assert.deepEqual(fotoDelPiano(elenco, sito), [foto, allegato])
  assert.deepEqual(fotoDelPiano(elenco, ''), [])
})

test('interrompe selezioni incoerenti e richieste annullate prima di accedere alla galleria', async () => {
  const controller = new AbortController()
  const leggi = f => anteprimaFotoPiano({}, f, sito, utente, controller.signal)
  await assert.rejects(leggi({ ...foto, cantiere_id: id(4) }), /cantiere/)
  const altra = riferimentoAnteprima(id(4), sito, foto.id)
  await assert.rejects(leggi({ ...foto, thumbnail_url: altra.thumbnail_url }), /utente/)
  await assert.rejects(leggi({ ...foto, anteprima_storica: 'https:\/\/esempio.invalid/foto' }), /utente/)
  controller.abort()
  await assert.rejects(leggi(foto), { name: 'AbortError' })
})

test('controlla peso, dimensioni e contenitore prima di decodificare una foto', async () => {
  await assert.rejects(preparaFotoPiano(file('')), /15 MB/)
  await assert.rejects(preparaFotoPiano(file(new Uint8Array(15 * 1024 * 1024 + 1))), /15 MB/)
  await assert.rejects(preparaFotoPiano(file('<svg/>')), /Formato/)
  await assert.rejects(preparaFotoPiano(file(png, 'image/jpeg')), /Formato/)
  const immagine = Buffer.from(png)
  immagine.writeUInt32BE(12000, 16)
  immagine.writeUInt32BE(8000, 20)
  await assert.rejects(preparaFotoPiano(file(immagine)), /megapixel/)
})

function canvas(t) {
  const uscite = []
  const piccola = 'data:image/jpeg;base64,/9j/AAAA'
  const tela = {
    getContext: () => ({ fillRect() {}, drawImage() {} }),
    toDataURL(tipo) {
      uscite.push([tipo, this.width, this.height])
      return uscite.length < 3 ? piccola + 'A'.repeat(1000000) : piccola
    },
  }
  global.document = { createElement: () => tela }
  global.Image = class {
    naturalWidth = 3200
    naturalHeight = 1600
    set src(url) { assert.match(url, /^blob:/); this.onload() }
  }
  t.after(() => { delete global.Image; delete global.document })
  return { uscite, tela, piccola }
}

test('ricodifica solo pixel, limita anche il Base64 e rilascia URL e tela', async t => {
  const { uscite, tela, piccola } = canvas(t)
  const rete = t.mock.method(global, 'fetch', () => { throw Error('Rete inattesa') })
  const rilascio = t.mock.method(URL, 'revokeObjectURL')
  assert.equal(await preparaFotoPiano(file(png)), piccola)
  assert.deepEqual(uscite, [['image/jpeg', 1280, 640], ['image/jpeg', 1280, 640], ['image/jpeg', 960, 480]])
  assert.equal(rilascio.mock.calls.length, 1)
  assert.equal(tela.width + tela.height, 0)
  assert.equal(rete.mock.calls.length, 0)
})

test('l’anteprima storica usa solo la miniatura privata autorizzata', async t => {
  const { piccola } = canvas(t)
  const rif = riferimentoAnteprima(utente, sito, foto.id)
  const richieste = []
  const db = {
    auth: { getSession: async () => ({ data: { session: { user: { id: utente } } } }) },
    storage: { from: bucket => ({ download: async path => {
      richieste.push([bucket, path])
      return { data: file(Uint8Array.from([255,216,255,192,0,8,8,0,1,0,1,1,255,217]), 'image/jpeg') }
    } }) },
  }
  const risultato = await anteprimaFotoPiano(db, { ...foto, anteprima_storica: rif.thumbnail_url }, sito, utente, new AbortController().signal)
  assert.equal(risultato, piccola)
  assert.deepEqual(richieste, [['foto-cantieri-private', 'utenti/' + utente + '/cantieri/' + sito + '/foto/' + foto.id + '.mini.jpg']])
})
