import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import { createRequire } from 'node:module'
const load = createRequire(import.meta.url)
load.extensions['.ts'] = (m, file) => m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, file)
const { leggiRigheApertura, completaUnita } = load('./aperturaFornitore.ts')
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
const fattura = id(1234)
const riga = n => ({ id: id(n), fattura_id: fattura, numero_riga: n, unita_misura: 'mq' })

function archivio(pagine, xml) {
  const chiamate = []
  return { chiamate, from(tabella) {
    const q = { tabella, ordine: [] }
    chiamate.push(q)
    return {
      select(campi, opzioni) { Object.assign(q, { campi, opzioni }); return this },
      eq(chiave, valore) { q.filtro = [chiave, valore]; return this },
      order(chiave) { q.ordine.push(chiave); return this },
      range(da, a) { q.limiti = [da, a]; return pagine.shift() },
      single() { return xml },
    }
  } }
}

test('Registro e assegnazione condividono le 501 righe ordinate, senza originali per unità presenti', async () => {
  const db = archivio([{ data: Array.from({ length: 500 }, (_, i) => riga(i + 1)), count: 501 },
    { data: [riga(501)], count: 501 }])
  const righe = await leggiRigheApertura(db, fattura)
  const pannello = await completaUnita(db, fattura, righe)
  assert.equal(pannello.length, 501)
  assert.notEqual(pannello[0], righe[0])
  assert.deepEqual(db.chiamate.map(q => q.limiti), [[0, 499], [500, 999]])
  for (const q of db.chiamate) {
    assert.equal(q.tabella, 'fatture_fornitori_righe')
    assert.deepEqual(q.filtro, ['fattura_id', fattura])
    assert.deepEqual(q.ordine, ['numero_riga', 'id'])
    assert.equal(q.opzioni.count, 'exact')
    assert.match(q.campi, /categoria_economica,cantiere,cantiere_id/)
    assert.doesNotMatch(q.campi, /\*|xml_testo/)
  }
})

test('Non mostra pagine parziali, righe cambiate, duplicate o di altri documenti', async () => {
  const prima = { data: [riga(1)], count: 2 }
  for (const ultima of [{ error: {} }, { data: [], count: 2 }, { data: [riga(2)], count: 3 },
    { data: [riga(2)], count: null }, prima, { data: [{ ...riga(2), fattura_id: id(2) }], count: 2 }]) {
    await assert.rejects(leggiRigheApertura(archivio([prima, ultima]), fattura), /Riapri/)
  }
  const db = archivio([])
  await assert.rejects(leggiRigheApertura(db, ''), /valida/)
  await assert.rejects(completaUnita(db, id(10), [riga(1)]), /altro documento/)
  assert.equal(db.chiamate.length, 0)
})

test('Recupera dal solo XML selezionato le unità mancanti con numero riga, senza modificare il Registro', async t => {
  const righe = [riga(1), { ...riga(2), unita_misura: ' ' }, { ...riga(3), unita_misura: null, numero_riga: null }]
  const db = archivio([], { data: { id: fattura, xml_testo: '<esempio/>' } })
  await completaUnita(db, fattura, [righe[2]])
  assert.equal(db.chiamate.length, 0)
  const originale = globalThis.DOMParser
  t.after(() => { if (originale) globalThis.DOMParser = originale; else delete globalThis.DOMParser })
  globalThis.DOMParser = class {
    parseFromString() {
      return { getElementsByTagName: () => [], getElementsByTagNameNS: () => [1, 2].map(n => ({
        getElementsByTagNameNS: (_, campo) => [{ textContent: campo === 'NumeroLinea' ? String(n) : 'pz' }],
      })) }
    }
  }
  const dati = await completaUnita(db, fattura, righe)
  assert.deepEqual(dati.map(r => r.unita_misura), ['mq', 'pz', null])
  assert.equal(righe[1].unita_misura, ' ')
  assert.equal(db.chiamate.length, 1)
  assert.equal(db.chiamate[0].campi, 'id,xml_testo')
  assert.deepEqual(db.chiamate[0].filtro, ['id', fattura])
  await assert.rejects(completaUnita(archivio([], { data: { id: id(9) } }), fattura, righe), /unità/)
})
