/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
const path = require('node:path')
/* eslint-enable @typescript-eslint/no-require-imports */

function modulo(nome) {
  const exports = {}
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(__dirname, nome + '.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  new Function('exports', 'require', outputText)(exports, modulo)
  return exports
}
const { calcolaCostiAutomezzi, VOCI_MEZZI } = modulo('costiAutomezzi')
const { voceSpesa } = modulo('speseMezzi')
const classificazione = (tipo, mezzo, fatturaId = 'f1') => ({
  voce: voceSpesa(tipo), mezzo, fatturaId, descrizione: 'Olio di prova',
})
const quota = (id, costo, extra) => ({
  tipo: 'spesa', categoria: 'spesa_generale', id: 's' + id, origine_riga_id: id,
  documento_id: 'f1', data: '2026-03-20', cantiere_id: null, netto: 12.00, costo, ...extra,
})
const nota = {
  id: 'n1', spesa_impresa_id: 'sr1', origine_id: 'f1', origine_riga_id: 'r1',
  nota_id: 'f2', categoria: 'spesa_generale', data_nota: '2026-04-04', importo_costo: -2.44, importo_netto: -2,
}
const fatture = [
  { id: 'f1', numero_fattura: '12/A', fornitore: 'Officina', importo_totale: 72.14 },
  { id: 'f2', numero_fattura: 'NC/1', fornitore: 'Officina', tipo_documento: 'TD04', importo_totale: 40 },
]

test('Fattura mista: solo costi registrati dei mezzi, senza testate, imponibile o materiali', () => {
  const righe = new Map([
    ['r1', classificazione('olio', ' ab-123 Cd ')],
    ['r2', classificazione('manutenzione_generale', '')],
    ['r3', classificazione('manutenzione_attrezzature', '')],
  ])
  const quote = [
    quota('r1', 14.6396), quota('r2', 17), quota('r3', 18), quota('r4', 15),
    quota('r5', 50, { tipo: 'cantiere' }), quota('r6', 20, { tipo: 'impresa' }),
  ]
  const risultato = calcolaCostiAutomezzi({ quote, rettifiche: [] }, righe, fatture)
  assert.equal(risultato.totale, 1464)
  assert.equal(risultato.perTipo.olio, 1464)
  assert.equal(risultato.mezzi.length, 1)
  assert.deepEqual(risultato.mezzi[0].dettagli, [{
    id: 'spesa:sr1', documentoId: 'f1', numero: '12/A', data: '2026-03-20', fornitore: 'Officina',
    descrizione: 'Olio di prova', rettifica: false, tipo: 'olio', importo: 1464,
  }])
})

test('Ogni voce dei mezzi ha il proprio subtotale e contribuisce al singolo mezzo e al totale', () => {
  const righe = new Map()
  const quote = VOCI_MEZZI.map(({ id }, i) => {
    righe.set(id, classificazione(id, i % 2 ? 'AB123CD' : 'ab-123 cd'))
    return quota(id, (i + 1) / 100)
  })
  righe.set('extra', classificazione('carburante', 'ZY 678 XY'))
  quote.push(quota('extra', 1.99))
  const { mezzi, totale, perTipo } = calcolaCostiAutomezzi({ quote, rettifiche: [] }, righe)
  assert.deepEqual(mezzi.map(m => m.mezzo), ['AB123CD', 'ZY678XY'])
  assert.deepEqual(mezzi[0].perTipo, {
    carburante: 1, olio: 2, additivi: 3, manutenzione_mezzi: 4, ricambi: 5, pneumatici: 6,
    revisione: 7, lavaggio: 8, pedaggi: 9, altro_mezzo: 10,
  })
  assert.equal(mezzi[0].totale, 55)
  assert.equal(mezzi[1].perTipo.olio, 0)
  assert.equal(perTipo.carburante, 200)
  assert.equal(totale, 254)
  assert.equal(Object.values(perTipo).reduce((a, b) => a + b), totale)
})

test('Nomi, spazi, trattini e riferimenti vuoti non mescolano mezzi distinti', () => {
  const nomi = ['Furgone A', '  furgone   A ', 'Furgone-A', ' ', '', 'Mezzo da identificare']
  const righe = new Map(nomi.map((nome, i) => [String(i), classificazione('carburante', nome)]))
  const quote = nomi.map((_, i) => quota(String(i), 1))
  const { mezzi } = calcolaCostiAutomezzi({ quote, rettifiche: [] }, righe)
  assert.equal(mezzi.length, 4)
  assert.equal(mezzi.find(m => m.mezzo === 'Furgone A').totale, 200)
  assert.equal(mezzi.find(m => m.mezzo === 'Furgone-A').totale, 100)
  assert.equal(mezzi.at(-1).chiave, '')
  assert.equal(mezzi.at(-1).totale, 200)
  assert.equal(mezzi.find(m => m.chiave && m.mezzo === 'Mezzo da identificare').totale, 100)
})

test('TD04: somma solo le rettifiche applicate alla spesa e apre la nota alla sua data', () => {
  const righe = new Map([['r1', classificazione('olio', 'Ducato')]])
  const quote = [quota('r1', 14.64, { descrizione: 'Lubrificante' })]
  const rettifiche = [nota, { ...nota, id: 'n2', importo_costo: -1.05 }, { ...nota, id: 'n3', spesa_impresa_id: null }]
  const { totale, perTipo, mezzi } = calcolaCostiAutomezzi({ quote, rettifiche }, righe, fatture)
  assert.equal(totale, 1115)
  assert.equal(perTipo.olio, 1115)
  assert.deepEqual(mezzi[0].dettagli.map(d => d.importo), [-244, -105, 1464])
  assert.deepEqual(mezzi[0].dettagli[0], {
    id: 'rettifica:n1', documentoId: 'f2', numero: 'NC/1', data: '2026-04-04', fornitore: 'Officina',
    descrizione: 'Fattura 12/A · Lubrificante', rettifica: true, tipo: 'olio', importo: -244,
  })
})

test('Nota nel periodo con fattura di origine fuori periodo e testata nota non disponibile', () => {
  const righe = new Map([['r1', classificazione('olio', 'Ducato')]])
  const { totale, mezzi } = calcolaCostiAutomezzi({ quote: [], rettifiche: [nota] }, righe, [fatture[0]])
  assert.equal(totale, -244)
  assert.equal(mezzi[0].perTipo.olio, -244)
  assert.equal(mezzi[0].dettagli[0].descrizione, 'Fattura 12/A · Olio di prova')
  assert.equal(mezzi[0].dettagli[0].fornitore, 'Officina')
  assert.equal(mezzi[0].dettagli[0].numero, '')
  assert.equal(mezzi[0].dettagli[0].documentoId, 'f2')
})

test('Blocca duplicati, importi mancanti, date o collegamenti incoerenti', () => {
  const righe = new Map([['r1', classificazione('olio', 'AB123CD')]])
  const q = quota('r1', 14.64)
  const calcola = (quote, rettifiche = []) => calcolaCostiAutomezzi({ quote, rettifiche }, righe)
  assert.throws(() => calcola([q, q]), /duplicata/)
  assert.throws(() => calcola([q, { ...q, id: 'altra' }]), /stessa riga/)
  assert.throws(() => calcola([q], [nota, nota]), /duplicata/)
  assert.throws(() => calcola([{ ...q, costo: null }]), /Importo/)
  assert.throws(() => calcola([{ ...q, data: '2026-02-31' }]), /data valida/)
  assert.throws(() => calcola([{ ...q, documento_id: 'errato' }]), /incoerente/)
  assert.throws(() => calcola([q], [{ ...nota, spesa_impresa_id: 'altra' }]), /non coerente/)
  assert.throws(() => calcola([q], [{ ...nota, importo_costo: 2.44 }]), /segno/)
  assert.equal(calcola([]).mezzi.length, 0)
})
