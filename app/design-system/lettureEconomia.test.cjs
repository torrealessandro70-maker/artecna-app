/* eslint-disable @typescript-eslint/no-require-imports -- Verifica dei lettori in memoria. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const cache = new Map()
function load(file, base = __dirname) {
  const name = path.resolve(base, file + '.ts')
  if (cache.has(name)) return cache.get(name)
  const exports = {}
  cache.set(name, exports)
  const js = ts.transpileModule(fs.readFileSync(name, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  vm.runInNewContext(js, { exports, setTimeout, clearTimeout, require: id => id.startsWith('.') ? load(id, path.dirname(name)) : require(id) })
  return exports
}
const { dittaNonDisponibile, extraNonDisponibile, letturaEntro, leggiDitta, statoLetture } = load('./lettureEconomia')
const { fontiInCaricamento } = load('../engines/contabilita-ditta/riepilogo')
const { extraM1Vuoto } = load('../engines/contabilita-ditta/contabilitaGenerale')

function archivio(fallimenti) {
  const letture = {}
  const client = {
    from(nome) {
      letture[nome] = (letture[nome] ?? 0) + 1
      return { select: () => ({ order: () => ({ range: async () => {
        if (nome === 'fatture_fornitori' && letture[nome] <= fallimenti) return { error: { code: 'TEST' } }
        return { data: [{ id: nome }], count: 1, error: null }
      } }) }) }
    },
  }
  return { client, letture }
}

test('Riprende il solo registro ricevute interrotto, senza doppioni', async () => {
  const { client, letture } = archivio(1)
  const fonti = await leggiDitta(client, () => true)
  assert.equal(letture.fatture_fornitori, 2)
  assert.equal(letture.fatture_emesse, 1)
  assert.equal(letture.pagamenti_operai, 1)
  assert.equal(fonti.fatture_fornitori.stato, 'pronta')
  assert.equal(fonti.fatture_fornitori.righe.length, 1)
})

test('Un errore persistente termina in stato esplicito, non simula un archivio vuoto', async () => {
  const { client, letture } = archivio(3)
  const fonti = await leggiDitta(client, () => true)
  assert.equal(letture.fatture_fornitori, 2)
  assert.equal(fonti.fatture_fornitori.stato, 'errore')
  assert.ok(statoLetture(fonti, extraM1Vuoto(), false, false).problemi.includes('fatture ricevute'))
})

test('Nessuna ripetizione per una lettura superata da una nuova richiesta', async () => {
  const { client, letture } = archivio(2)
  await leggiDitta(client, () => false)
  assert.equal(letture.fatture_fornitori, 1)
})

test('Una risposta tardiva non può cambiare il risultato della richiesta scaduta', async () => {
  let fine
  const bloccata = new Promise(resolve => { fine = resolve })
  const lettura = letturaEntro(bloccata, 8)
  await assert.rejects(lettura, /Aggiorna dati/)
  fine('vecchia')
  await assert.rejects(lettura, /Aggiorna dati/)
  assert.equal(await letturaEntro(Promise.resolve('nuova')), 'nuova')
})

test('I gruppi in attesa sono distinti dai registri non disponibili', () => {
  const attesa = statoLetture(fontiInCaricamento(), extraM1Vuoto(), true, false)
  assert.equal(attesa.attesa.length, 3)
  assert.equal(attesa.problemi.length, 0)
  const errore = statoLetture(dittaNonDisponibile(), extraNonDisponibile(), false, true)
  assert.equal(errore.attesa.length, 0)
  assert.ok(errore.problemi.includes('registro spese'))
  assert.ok(errore.problemi.includes('fatture emesse'))
})
