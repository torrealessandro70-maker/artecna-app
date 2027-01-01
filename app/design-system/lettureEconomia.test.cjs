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

const vista = 'artecna_fornitori_sintesi_v1'
function archivio(fallimenti, interrotta = vista) {
  const letture = {}, richieste = []
  const client = {
    from(nome) {
      letture[nome] = (letture[nome] ?? 0) + 1
      return {
        select(colonne) { richieste.push({nome, colonne}); return this },
        order() { return this },
        async range() {
          if (nome === interrotta && letture[nome] <= fallimenti) return { error: { code: 'TEST' } }
          return { data: [{ id: nome }], count: 1, error: null }
        },
      }
    },
  }
  return { client, letture, richieste }
}

test('Riprende il solo registro ricevute interrotto, senza doppioni', async () => {
  const { client, letture, richieste } = archivio(1)
  const fonti = await leggiDitta(client, () => true)
  assert.equal(letture[vista], 2)
  assert.equal(letture.fatture_fornitori, undefined)
  for (const { colonne } of richieste.filter(r => r.nome === vista)) {
    assert.match(colonne, /estratto_iva/)
    assert.match(colonne, /stato/)
    assert.doesNotMatch(colonne, /\*|xml_testo|pdf_testo|tipo_xml/)
  }
  assert.equal(letture.fatture_emesse, 1)
  assert.equal(letture.pagamenti_operai, 1)
  assert.equal(fonti.fatture_fornitori.stato, 'pronta')
  assert.equal(fonti.fatture_fornitori.righe.length, 1)
})

test('Un errore persistente termina in stato esplicito, non simula un archivio vuoto', async () => {
  const { client, letture } = archivio(3)
  const fonti = await leggiDitta(client, () => true)
  assert.equal(letture[vista], 2)
  assert.equal(letture.fatture_fornitori, undefined)
  assert.equal(fonti.fatture_fornitori.stato, 'errore')
  assert.ok(statoLetture(fonti, extraM1Vuoto(), false, false).problemi.includes('fatture ricevute'))
})

test('Nessuna ripetizione per una lettura superata da una nuova richiesta', async () => {
  const { client, letture } = archivio(2)
  await leggiDitta(client, () => false)
  assert.equal(letture[vista], 1)
})

test('Riprende le emesse e le fonti fiscali senza scaricare di nuovo gli altri registri', async () => {
  const { client, letture } = archivio(1, 'fatture_emesse')
  const rpc = []
  client.rpc = async nome => {
    rpc.push(nome)
    return { data: { completa: true, righe: [{ id: 'fatture_emesse', valida: true }] } }
  }
  const fonti = await leggiDitta(client, () => true)
  assert.equal(letture.fatture_emesse, 2)
  assert.equal(letture[vista], 1)
  assert.equal(letture.pagamenti_fornitori, 1)
  assert.deepEqual(rpc, ['leggi_fonti_fiscali_impresa'])
  assert.equal(fonti.fatture_emesse.righe[0].fonte_fiscale_impresa.valida, true)
})

test('Una sintesi incompleta resta parziale senza recupero massivo degli originali', async () => {
  const { client, letture } = archivio(0)
  const from = client.from
  client.from = nome => {
    const query = from(nome)
    if (nome === vista) query.range = async () => ({ data: [{ id: 'unica' }], count: 2 })
    return query
  }
  const fonti = await leggiDitta(client, () => true)
  assert.equal(letture[vista], 1)
  assert.equal(letture.fatture_fornitori, undefined)
  assert.equal(fonti.fatture_fornitori.stato, 'parziale')
  assert.ok(statoLetture(fonti, extraM1Vuoto(), false, false).problemi.includes('fatture ricevute'))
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
