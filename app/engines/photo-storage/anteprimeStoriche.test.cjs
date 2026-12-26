/* eslint-disable @typescript-eslint/no-require-imports -- Prove isolate con archivio in memoria */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
/* eslint-enable @typescript-eslint/no-require-imports */

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const utente = id(91), sito = id(92)
const foto = n => ({ id: id(n), cantiere_id: sito, cantiere: 'Cantiere di prova', allegato_v1_id: null,
  file_url: 'https://esempio.invalid/foto/' + n, thumbnail_url: null })
const righe = [foto(1), foto(2), { ...foto(3), allegato_v1_id: id(93) },
  { ...foto(4), cantiere_id: null }, { ...foto(5), thumbnail_url: 'https://esempio.invalid/mini' }]
const disco = {}
new Function('exports', ts.transpileModule(fs.readFileSync(__dirname + '/copiaLocale.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(disco)
const codice = ts.transpileModule(fs.readFileSync(__dirname + '/anteprimeStoriche.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText

function archivio(opzioni = {}) {
  const presenti = new Map(), letture = [], invii = [], controllo = new AbortController()
  const directory = { async *keys() { yield* [] }, async getDirectoryHandle(nome, modo) {
    assert.equal(nome, 'ARTECNA-Foto-' + utente.replaceAll('-', ''))
    assert.deepEqual(modo, { create: false })
    return directory
  } }
  const client = {
    auth: {
      getUser: async () => ({ data: { user: { id: utente } } }),
      getSession: async () => ({ data: { session: { user: { id: opzioni.scambio ? id(98) : utente } } } }),
    },
    storage: { from: bucket => {
      assert.equal(bucket, 'archivio')
      return {
        list: async prefix => {
          assert.equal(prefix, 'utenti/' + utente + '/cantieri/' + sito + '/foto')
          return { data: Array.from(presenti.keys(), name => ({ name })) }
        },
        upload: async (path, blob, opts) => {
          assert.equal(opts.upsert, false)
          assert.equal(blob.type, 'image/jpeg')
          assert.equal(await blob.text(), 'mini')
          assert.ok(!presenti.has(path))
          invii.push(path)
          presenti.set(path, blob)
          return { error: null }
        },
      }
    } },
  }
  const moduli = {
    './lettura': { leggiIndiceFoto: async () => righe },
    './anteprima': { creaAnteprima: async () => new Blob(['mini'], { type: 'image/jpeg' }) },
    './copiaLocale': {
      radiceArchivio: disco.radiceArchivio,
      leggiCopiaLocale: async (_, f) => { letture.push(f.id); return new Blob(['foto']) },
    },
    './leggiStorico': { leggiStorico: async () => {
      if (opzioni.cambia) opzioni.scambio = true
      return new Blob([opzioni.diverso ? 'altr' : 'foto'])
    } },
    './privato': {
      archivioFoto: 'archivio',
      riferimentoAnteprima: (uid, sito, id) => ({ thumbnail_url: id + '.mini.jpg' }),
      percorsoPrivato: f => f.thumbnail_url,
      leggiPrivata: async (_, f) => opzioni.corrotto ? new Blob(['erro']) : presenti.get(f.thumbnail_url),
    },
  }
  const esportati = {}
  new Function('exports', 'require', 'createImageBitmap', codice)(esportati, nome => moduli[nome],
    async () => ({ width: 480, height: 360, close() {} }))
  return { invii, letture, presenti,
    avvia: () => esportati.preparaAnteprimeStoriche(client, utente, directory, controllo.signal, () => {}),
    mostra: () => esportati.conAnteprimeStoriche(client, righe, sito, controllo.signal) }
}

test('Prepara le sole foto idonee, non modifica le righe e al secondo giro riusa i JPEG', async () => {
  const originale = structuredClone(righe)
  const a = archivio()
  const prima = await a.avvia()
  assert.deepEqual([prima.verificate, prima.create, prima.escluse, prima.mancate], [2, 2, 3, 0])
  assert.deepEqual(a.letture, [id(1), id(2)])
  const seconda = await a.avvia()
  assert.deepEqual([seconda.verificate, seconda.create, seconda.presenti, a.invii.length], [2, 0, 2, 2])
  const vista = await a.mostra()
  assert.deepEqual(vista.map(f => !!f.anteprima_storica), [true, true, false, false, false])
  assert.deepEqual(righe, originale)
})
test('Il confronto degli originali controlla i byte anche a parità di lunghezza', async () => {
  const a = archivio({ diverso: true })
  const r = await a.avvia()
  assert.deepEqual([r.verificate, r.mancate, a.invii.length], [0, 2, 0])
})
test('Una miniatura con contenuto diverso resta segnalata e non viene sovrascritta', async () => {
  const a = archivio({ corrotto: true })
  await a.avvia()
  const r = await a.avvia()
  assert.deepEqual([r.verificate, r.mancate, a.invii.length], [0, 2, 2])
})
test('Un cambio utente durante la preparazione interrompe prima dell’invio', async () => {
  const a = archivio({ cambia: true })
  await assert.rejects(a.avvia(), { name: 'AbortError' })
  assert.equal(a.invii.length, 0)
})
