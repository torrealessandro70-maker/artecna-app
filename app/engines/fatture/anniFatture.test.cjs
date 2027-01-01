/* eslint-disable @typescript-eslint/no-require-imports -- Esecuzione locale con node:test e TypeScript. */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
require.extensions['.ts'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, file)
const { annoCorrente, annoFattura, anniDisponibili, nelPeriodo, totaleDocumenti, acquistiArretrati } = require('./anniFatture.ts')

const f = (id, data_fattura = '2026-12-31', stato = 'da_assegnare') => ({
  id, data_fattura, stato, numero_fattura: '1', created_at: '2027-01-03T08:30:00Z',
})
const archivio = [f('gen', '2027-01-01'), f('dic'), f('feb', '2024-02-29'), f('nd', null), f('err', '2026-02-29')]
const ids = (...filtri) => archivio.filter(r => nelPeriodo(r, ...filtri)).map(r => r.id)

test('Capodanno segue la mezzanotte di Roma anche sui dispositivi in UTC', () => {
  assert.equal(annoCorrente(new Date('2026-12-31T22:59:59Z')), 2026)
  assert.equal(annoCorrente(new Date('2026-12-31T23:00:00Z')), 2027)
  assert.equal(annoCorrente(new Date('2027-12-31T23:00:00Z')), 2028)
})
test('Il nuovo anno è disponibile anche vuoto, resta raggiungibile tutto lo storico', () => {
  assert.deepEqual(anniDisponibili([], 2027), { anni: [2027, 2026, 2025], senzaData: 0 })
  assert.deepEqual(anniDisponibili(archivio, 2028), { anni: [2028, 2027, 2026, 2024], senzaData: 2 })
  assert.deepEqual(ids(2028), [])
  assert.deepEqual(ids(2024), ['feb'])
  assert.deepEqual(ids('senza-data'), ['nd','err'])
  assert.deepEqual(ids('tutti'), ['gen','dic','feb','nd','err'])
})
test('Conta solo la data documento anche se numero uguale e importazione successiva', () => {
  assert.equal(annoFattura(archivio[1]), 2026)
  assert.deepEqual(ids(2026), ['dic'])
  assert.deepEqual(ids(2027), ['gen'])
  assert.deepEqual(ids('intervallo', '2026-12-31', '2027-01-01'), ['gen','dic'])
  assert.deepEqual(ids('intervallo', '2027-01-01'), ['gen'])
  assert.deepEqual(ids('intervallo', '', '2026-12-31'), ['dic','feb'])
})
test('Totali documentali in centesimi, TD04 e TD08 sottratte una sola volta', () => {
  assert.equal(totaleDocumenti([
    { totale: 100.10, importo_incassato: 1 }, { totale: '0.20' },
    { totale: '2.30', bluenext_tipo: 'TD04' }, { totale: -1, tipo_documento: 'TD08' },
  ], 'totale'), 9700)
  assert.equal(totaleDocumenti([
    { importo_totale: '66.10', totale: 1000 }, { importo_totale: '6.10', tipo_xml: 'TD04', tipo_documento: 'fattura' },
    { importo_totale: -1, tipo_documento: 'NOTA_CREDITO' },
  ], 'importo_totale'), 5900)
  assert.equal(totaleDocumenti([], 'totale'), 0)
})
test('Un totale illeggibile o un tipo XML incerto non mostrano un totale parziale', () => {
  assert.equal(totaleDocumenti([{ totale: 2 }, { totale: null }], 'totale'), null)
  assert.equal(totaleDocumenti([{ importo_totale: 1, tipo_xml: '' }], 'importo_totale'), null)
})
test('Gli arretrati escludono anno corrente, senza data, note, spese complete, storni e righe già assegnate', () => {
  const documenti = [...archivio, { ...f('nota'), tipo_xml: 'TD04' }, { ...f('nota2'), tipo_documento: 'TD08' },
    f('ok', '2026-01-01', 'assegnata'), f('spesa'), f('storno'), f('mista'), f('parziale','2025-01-01','parzialmente_assegnata')]
  const dati = new Map([
    ['spesa', { totale: 1, righe: 1 }], ['storno', { totale: 1, righe: 1, storni: 1 }],
    ['mista', { totale: 14, righe: 2, assegnate: 12 }],
  ])
  const { aperti, daVerificare } = acquistiArretrati(documenti, 2027, dati)
  assert.deepEqual([...aperti], ['dic','feb','parziale'])
  assert.equal(daVerificare.size, 0)
  assert.deepEqual(ids('arretrati', '', '', { aperti, daVerificare }), ['dic','feb'])
})
test('Stati in verifica, sospesi e incompleti non diventano falsi arretrati', () => {
  const dati = new Map([
    ['x', { totale: 14, righe: 2, assegnate: 'verifica' }], ['y', { totale: 1, righe: 1, sospese: 1 }],
    ['z', { totale: 14, righe: 2, assegnate: null }], ['m', { totale: 14, righe: 2, assegnate: 11 }],
  ])
  const risultato = acquistiArretrati([...dati.keys()].map(id => f(id)), 2027, dati)
  assert.deepEqual([...risultato.aperti], ['m'])
  assert.equal(risultato.inVerifica, true)
  assert.deepEqual([...risultato.daVerificare], ['y','z'])
  assert.equal(nelPeriodo(f('y'), 'verifica', '', '', risultato), true)
  assert.equal(nelPeriodo(f('m'), 'verifica', '', '', risultato), false)
})
