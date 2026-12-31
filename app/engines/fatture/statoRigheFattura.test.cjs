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
const { contaClassificazione, statoClassificazione, contaAssegnate, dettaglioClassificazione } = api

test('Cinque spese e un arrotondamento da classificare restano distinti fino al salvataggio', () => {
  const elenco = new Map()
  for (let i = 0; i < 5; i++) contaClassificazione(elenco, 'a', 'spesa_generale')
  contaClassificazione(elenco, 'a', null)
  const a = elenco.get('a')
  a.totale = 6
  assert.deepEqual(statoClassificazione(a), { titolo: 'Spese classificate · 5 su 6', completo: false })
  contaClassificazione(elenco, 'a', 'spesa_generale')
  assert.deepEqual(statoClassificazione(a), { titolo: 'Completata · 6 su 6', completo: true })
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
    { titolo: 'Completata · 2 su 2', completo: true })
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

function mista() {
  const elenco = new Map()
  const dati = {}
  for (let n = 1; n <= 14; n++) {
    const id = 'r' + n
    const esclusa = n === 11 || n === 12
    if (esclusa) contaClassificazione(elenco, 'a', 'storno_escluso', undefined, id)
    dati[id] = { fattura_riga_id: id, quantita_originale: '1.000000',
      quantita_residua: esclusa ? '1.000000' : '0.000000',
      quantita_assegnata: esclusa ? '0.000000' : '1.000000' }
  }
  return { f: { ...elenco.get('a'), totale: 14 }, dati }
}

test('Dodici assegnate e due escluse chiudono tutte le quattordici posizioni', () => {
  const { f, dati } = mista()
  f.assegnate = contaAssegnate(f, dati)
  assert.equal(f.assegnate, 12)
  assert.deepEqual(statoClassificazione(f), { titolo: 'Completata · 14 su 14', completo: true })
  assert.match(dettaglioClassificazione(f), /12 assegnate · 2 escluse/)
})

test('Un residuo minimo o una riga non assegnata impedisce la chiusura', () => {
  for (const [residuo, assegnata] of [['0.000001', '0.999999'], ['1.000000', '0.000000']]) {
    const { f, dati } = mista()
    Object.assign(dati.r14, { quantita_residua: residuo, quantita_assegnata: assegnata })
    f.assegnate = contaAssegnate(f, dati)
    assert.deepEqual(statoClassificazione(f), { titolo: 'In corso · 13 su 14', completo: false })
  }
})

test('Spese e materiali conclusi si sommano senza doppio conteggio', () => {
  const elenco = new Map()
  contaClassificazione(elenco, 'a', 'spesa_generale', undefined, 'r11')
  contaClassificazione(elenco, 'a', 'spesa_generale', 'Carburante', 'r12')
  const f = { ...elenco.get('a'), totale: 14 }
  f.assegnate = contaAssegnate(f, mista().dati)
  assert.equal(statoClassificazione(f).completo, true)
  assert.match(dettaglioClassificazione(f), /12 assegnate · 2 spese/)
})

test('Dati mancanti, storno anche assegnato o identificativi discordi richiedono verifica', () => {
  for (const cambia of [
    dati => { delete dati.r2 },
    dati => { dati.r11.quantita_assegnata = '1.000000'; dati.r11.quantita_residua = '0.000000' },
    dati => { dati.rx = { ...dati.r12, fattura_riga_id: 'rx' }; delete dati.r12 },
  ]) {
    const { f, dati } = mista()
    cambia(dati)
    f.assegnate = contaAssegnate(f, dati)
    assert.equal(f.assegnate, null)
    assert.deepEqual(statoClassificazione(f), { titolo: 'Classificazione da verificare', completo: false })
  }
})

test('In attesa o in caso di errore non si dichiara completata una fattura mista', () => {
  const { f } = mista()
  for (const assegnate of ['verifica', null, 13, -1, 0.1]) {
    assert.equal(statoClassificazione({ ...f, assegnate }).completo, false)
  }
})
