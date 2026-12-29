/* eslint-disable @typescript-eslint/no-require-imports -- Test Node, letture isolate senza rete. */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const opzioni = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX }
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: opzioni }).outputText, f)
const { leggiFontiDitta } = require('../engines/contabilita-ditta/lettura.ts')

test('Home: una sintesi senza originali, paginata e senza ripiego sulla tabella completa', async () => {
  const chiamate = []
  let errore = false
  const vista = 'artecna_fornitori_sintesi_v1'
  const client = { from(tabella) { return {
    select(colonne) { chiamate.push({tabella, colonne}); return this },
    order() { return this },
    range(da, a) {
      if (tabella !== vista) return { count: 0, data: [] }
      if (errore) return { error: '403' }
      return { count: 501, data: Array.from({ length: Math.min(501, a + 1) - da }, (_, i) => ({ id: String(da + i) })) }
    },
  } } }
  const fonti = await leggiFontiDitta(client, 'home')
  assert.equal(fonti.fatture_fornitori.stato, 'pronta')
  assert.equal(fonti.fatture_fornitori.righe.length, 501)
  const pagine = chiamate.filter(c => c.tabella === vista)
  assert.equal(pagine.length, 2)
  for (const { colonne } of pagine) {
    assert.match(colonne, /estratto_iva/)
    assert.doesNotMatch(colonne, /\*|xml_testo|pdf_testo|tipo_xml/)
  }
  errore = true
  const negata = await leggiFontiDitta(client, 'home')
  assert.equal(negata.fatture_fornitori.stato, 'errore')
  assert.ok(!chiamate.some(c => c.tabella === 'fatture_fornitori'))
  await leggiFontiDitta(client)
  assert.ok(chiamate.some(c => c.tabella === 'fatture_fornitori' && c.colonne === '*'))
})

function carica(file, dipendenze) {
  const codice = ts.transpileModule(fs.readFileSync(path.join(__dirname, file), 'utf8'), { compilerOptions: opzioni }).outputText
  const risultato = {}
  new Function('require', 'exports', codice)(nome => dipendenze[nome] ?? require(nome), risultato)
  return risultato
}

test('Registro: ingresso e avvio condividono la lista leggera, scrittura forza la rilettura', async () => {
  const richieste = []
  const supabase = { from(tabella) { return {
    select(colonne) { richieste.push({ tabella, colonne }); return this },
    order() { return this }, range() { return this },
    abortSignal() { return { data: [{ id:'f1', tipo_xml:'TD04' }], count: 1 } },
  } } }
  const { useRegistroFornitori } = carica('../hooks/useRegistroFornitori.ts', {
    '../../lib/supabaseClient': { supabase },
    react: { useRef: current => ({current}), useEffect() {}, useCallback: f => f, useState: v => [v, () => {}] },
  })
  const { aggiornaRegistroFornitori: leggi } = useRegistroFornitori()
  assert.deepEqual(await Promise.all([leggi('ingresso'), leggi('avvio')]), [true,true])
  await leggi('ingresso')
  assert.equal(richieste.length, 1)
  assert.equal(richieste[0].tabella, 'artecna_fornitori_sintesi_v1')
  assert.match(richieste[0].colonne, /tipo_xml/)
  assert.doesNotMatch(richieste[0].colonne, /\*|xml_testo|pdf_testo|estratto_iva/)
  await leggi('scrittura')
  assert.equal(richieste.length, 2)
})

test('Home: conferma iniziale, rinnovo e ritorno alla scheda non invalidano i dati della stessa sessione', async t => {
  const eventi = new EventTarget()
  const precedente = global.window
  global.window = eventi
  t.after(() => { global.window = precedente })
  const effetti = [], stato = []
  let sessione, letture = 0
  const client = { auth: { onAuthStateChange(fn) {
    sessione = fn
    return { data: { subscription: { unsubscribe() { sessione = null } } } }
  } } }
  const { default: HomeSource } = carica('HomeSource.tsx', {
    react: {
      useEffect: fn => effetti.push(fn),
      useState(v) {
        const i = stato.push(typeof v === 'function' ? v() : v) - 1
        return [stato[i], val => { stato[i] = typeof val === 'function' ? val(stato[i]) : val }]
      },
    },
    './HomeCockpit': { default: () => null },
    './readHome': { readHome: async () => { letture++; return {} } },
    '../engines/contabilita-ditta/modificaFattura': { EVENTO_FATTURE_AGGIORNATE: 'fatture' },
    '../engines/contabilita-ditta/contabilitaGenerale': { extraM1Vuoto: () => ({}) },
  })
  HomeSource({ client })
  const monta = () => effetti.map(fn => fn())
  monta().forEach(fn => fn())
  const pulizia = monta()
  const utente = { user: { id:'A' } }
  for (const evento of ['INITIAL_SESSION', 'SIGNED_IN', 'TOKEN_REFRESHED', 'SIGNED_IN']) sessione(evento, utente)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(letture, 1)
  assert.equal(stato[1], 0)
  eventi.dispatchEvent(new Event('fatture'))
  assert.equal(stato[1], 1)
  sessione('SIGNED_IN', { user: { id:'B' } })
  assert.equal(stato[1], 2)
  sessione('SIGNED_OUT', null)
  assert.equal(stato[2], null)
  pulizia.forEach(fn => fn())
  assert.equal(sessione, null)
  eventi.dispatchEvent(new Event('fatture'))
  assert.equal(stato[1], 2)
})
