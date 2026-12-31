/* eslint-disable @typescript-eslint/no-require-imports -- Test offline con TypeScript e dati fittizi. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
require('../preventivo-generation/supporto-tsx.cjs')
const { leggiQuotePersonali, indiceQuote, costiAziendali, soloAziendali, costiFornitoriAziendali } = require('./quotePersonali')
const { calcolaCostiAutomezzi } = require('./costiAutomezzi')
const { voceSpesa } = require('./speseMezzi')
const { riepilogaCostiFornitori } = require('./note-credito')

const id = n => 'afaf0123-0000-4000-8000-00000000000' + n
const decisioni = [
  { riga_id: id(1), tipo: 'personale', quota: 0 },
  { riga_id: id(2), tipo: 'da_verificare', quota: 0 },
  { riga_id: id(3), tipo: 'promiscuo', quota: 50 },
]
const indice = indiceQuote(decisioni)

test('Una sola lettura senza dati personali e nessuna scrittura', async () => {
  const chiamate = []
  const righe = await leggiQuotePersonali({ rpc: async (...args) => {
    chiamate.push(args)
    return { data: decisioni, error: null }
  } })
  assert.deepEqual(chiamate, [['quote_spese_personali', {}]])
  assert.deepEqual(righe, decisioni)
  assert.deepEqual(await leggiQuotePersonali({ rpc: async () => ({ data: [], error: null }) }), [])
})

test('Letture incomplete, UUID duplicati e percentuali non coerenti impediscono di certificare il totale', async () => {
  const mista = decisioni[2]
  for (const data of [null, {}, [null], [mista, { ...mista, riga_id: id(3).toUpperCase() }],
    [{ ...mista, riga_id: 'vecchio codice' }], [{ ...mista, tipo: 'personale' }], [{ ...mista, tipo: 'ripristina' }],
    ...[null, '33', -1, 0, 100, NaN, 33.999].map(quota => [{ ...mista, quota }])]) {
    await assert.rejects(leggiQuotePersonali({ rpc: async () => ({ data, error: null }) }), /non verificate/)
  }
  await assert.rejects(leggiQuotePersonali({ rpc: async () => ({ data: [], error: { code: '42501' } }) }), /non verificate/)
})

test('Materiali e spese usano la chiave UUID corretta. Ripristino e variazioni partono sempre dal documento', () => {
  const materiali = [id(1), id(2), id(3), id(4), null, 'legacy'].map(fattura_riga_id =>
    Object.freeze({ fattura_riga_id, descrizione: 'Identico', quantita: 2, prezzo_unitario: 5.005, totale: 10.01 }))
  const spese = materiali.map(m => ({ riga_fattura_id: m.fattura_riga_id, importo: '10.01' }))
  const costi = costiAziendali(materiali, indice, 'fattura_riga_id', 'totale')
  assert.deepEqual(costi.map(r => r.totale), [5.01, 10.01, 10.01, 10.01])
  assert.equal(costi[0].quantita, 2)
  assert.equal(costi[0].quotaUsoImpresa, 50)
  assert.deepEqual(costiAziendali(spese, indice, 'riga_fattura_id', 'importo').map(r => Number(r.importo)), [5.01, 10.01, 10.01, 10.01])
  assert.equal(costiAziendali(materiali, new Map([[id(3), 33.33]]), 'fattura_riga_id', 'totale')[2].totale, 3.34)
  assert.deepEqual(costiAziendali(materiali, new Map(), 'fattura_riga_id', 'totale'), materiali)
  assert.throws(() => costiAziendali([{ id: id(3), valore: null }], indice, 'id', 'valore'), /non verificate/)
})

test('Addebiti singoli e di gruppo non propongono neppure quote promiscue', () => {
  const quote = [1, 2, 3, 4].map(n => ({ fattura_riga_id: id(n).toUpperCase(), materiale_id: id(n + 4) }))
  assert.deepEqual(soloAziendali(quote, indice, 'fattura_riga_id'), [quote[3]])
})

test('Quote fornitori, mezzi e note di credito anche su periodi distinti seguono la stessa quota aziendale', () => {
  const perRiga = new Map([1, 2, 3, 4].map(n => [id(n), { fatturaId: 'f', voce: voceSpesa('olio'), mezzo: 'Camion ' + n }]))
  const quote = [...perRiga.keys()].map((origine_riga_id, i) => ({
    tipo: 'spesa', categoria: 'spesa_generale', id: 's' + i, origine_riga_id, costo: 12.35, documento_id: 'f', data: '2026-12-30',
  }))
  const rettifiche = quote.map((q, i) => ({
    origine_riga_id: q.origine_riga_id, spesa_impresa_id: q.id, categoria: q.categoria, id: 'n' + i,
    origine_id: 'f', nota_id: 'n', importo_costo: -1.11, data_nota: '2027-01-03',
  }))
  const dati = costiFornitoriAziendali({ quote, rettifiche }, indice)
  assert.deepEqual(riepilogaCostiFornitori(dati), { originali: 18.53, rettifiche: -1.67, netto: 16.86 })
  const mezzi = calcolaCostiAutomezzi(dati, perRiga)
  assert.equal(mezzi.totale, 1686)
  assert.equal(mezzi.mezzi.length, 2)
  const note = costiFornitoriAziendali({ quote: [], rettifiche }, indice)
  assert.equal(calcolaCostiAutomezzi(note, perRiga).totale, -167)
  assert.equal(quote[2].costo, 12.35)
  assert.equal(rettifiche[2].importo_costo, -1.11)
})

test('Ritorno alla scheda e online rileggono solo le quote. Le risposte vecchie non sovrascrivono la più recente', async () => {
  const ts = require('typescript')
  const fs = require('node:fs')
  const vm = require('node:vm')
  const script = ts.transpileModule(fs.readFileSync(require.resolve('../../hooks/useQuotePersonali.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const window = Object.assign(new EventTarget(), { setTimeout, clearTimeout })
  const document = Object.assign(new EventTarget(), { hidden: true })
  let adesso = 10000, smonta, posizione = 0
  const stato = [], chiamate = [], exports = {}
  const react = {
    createContext: x => x, useContext: x => x, useCallback: f => f,
    useEffect: f => { smonta = f() },
    useState(iniziale) {
      const i = posizione++
      stato[i] = iniziale
      return [iniziale, v => { stato[i] = typeof v === 'function' ? v(stato[i]) : v }]
    },
  }
  vm.runInNewContext(script, {
    exports, window, document, navigator: { onLine: true }, Date: { now: () => adesso },
    require: nome => nome === 'react' ? react : require('./quotePersonali'),
  })
  const rpc = nome => {
    assert.equal(nome, 'quote_spese_personali')
    return new Promise(risolvi => chiamate.push(risolvi))
  }
  const fine = () => new Promise(resolve => setImmediate(resolve))
  exports.useQuotePersonali({ rpc })
  try {
    assert.equal(chiamate.length, 1)
    document.dispatchEvent(new Event('visibilitychange'))
    assert.equal(chiamate.length, 1)
    document.hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
    assert.equal(chiamate.length, 2)
    chiamate[1]({ data: decisioni, error: null })
    await fine()
    const indiceAggiornato = stato[1].indice
    assert.equal(indiceAggiornato.get(id(3)), 50)
    chiamate[0]({ data: [], error: null })
    await fine()
    assert.equal(stato[1].indice, indiceAggiornato)
    adesso += 2000
    window.dispatchEvent(new Event('online'))
    chiamate[2]({ data: decisioni, error: null })
    await fine()
    assert.equal(stato[1].indice, indiceAggiornato)
    adesso += 2000
    window.dispatchEvent(new Event('focus'))
    chiamate[3]({ data: null, error: { code: '42501' } })
    await fine()
    assert.equal(stato[1].indice, null)
    assert.equal(stato[1].errore, true)
    window.dispatchEvent(new Event('artecna:quote-personali'))
    assert.equal(stato[0], 1)
  } finally { smonta() }
  adesso += 2000
  window.dispatchEvent(new Event('online'))
  assert.equal(chiamate.length, 4)
})
