/* eslint-disable @typescript-eslint/no-require-imports -- Test offline con node:test */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const codice = ts.transpileModule(fs.readFileSync(path.join(__dirname, 'statoRigheFattura.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText
const api = {}
new Function('exports', codice)(api)
const { contaClassificazione, statoClassificazione } = api

test('Cinque spese e un arrotondamento da classificare restano distinti fino al salvataggio', () => {
  const elenco = new Map()
  for (let i = 0; i < 5; i++) contaClassificazione(elenco, 'a', 'spesa_generale')
  contaClassificazione(elenco, 'a', null)
  const a = elenco.get('a')
  a.totale = 6
  assert.deepEqual(statoClassificazione(a), { titolo: 'Spese classificate · 5 su 6', completo: false })
  contaClassificazione(elenco, 'a', 'spesa_generale')
  assert.deepEqual(statoClassificazione(a), { titolo: 'Spese classificate · 6 su 6', completo: true })
  assert.deepEqual([...a.voci], ['Spese generali'])
})

test('Le sottovoci dei mezzi e quelle ordinarie contribuiscono una sola volta per riga', () => {
  const elenco = new Map()
  contaClassificazione(elenco, 'a', 'spesa_generale', 'Carburante · Mezzo di prova')
  contaClassificazione(elenco, 'a', 'spesa_generale')
  contaClassificazione(elenco, 'b', 'spesa_generale')
  const a = elenco.get('a')
  assert.deepEqual([...a.voci], ['Carburante · Mezzo di prova', 'Spese generali'])
  assert.equal(statoClassificazione({ ...a, totale: 2 }).completo, true)
  assert.equal(elenco.get('b').righe, 1)
})

test('Uno storno conclude la classificazione documentale ma non diventa una spesa', () => {
  const elenco = new Map()
  contaClassificazione(elenco, 'a', 'spesa_generale')
  contaClassificazione(elenco, 'a', 'storno_escluso')
  assert.deepEqual(statoClassificazione({ ...elenco.get('a'), totale: 2 }),
    { titolo: 'Righe classificate · 2 su 2', completo: true })
  assert.equal(elenco.get('a').storni, 1)
})

test('I materiali non vengono conteggiati come spese né una fattura mista indicata come completa', () => {
  const elenco = new Map()
  for (const c of ['materiale_cantiere', 'magazzino', 'attrezzo_ditta', '', undefined]) {
    contaClassificazione(elenco, 'a', c)
  }
  assert.equal(elenco.size, 0)
  contaClassificazione(elenco, 'a', 'spesa_generale')
  assert.equal(statoClassificazione({ ...elenco.get('a'), totale: 4 }).completo, false)
})

test('Un totale assente o incoerente richiede verifica', () => {
  const elenco = new Map()
  contaClassificazione(elenco, 'a', 'spesa_generale')
  for (const totale of [undefined, null, 0, -1, 0.1, NaN, '1']) {
    assert.deepEqual(statoClassificazione({ ...elenco.get('a'), totale }),
      { titolo: 'Classificazione da verificare', completo: false })
  }
})
