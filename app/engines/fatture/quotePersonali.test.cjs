/* eslint-disable @typescript-eslint/no-require-imports -- Test offline con TypeScript e dati fittizi. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
require('../preventivo-generation/supporto-tsx.cjs')
const { leggiQuotePersonali, leggiScontiMateriali, indiceQuote, costiAziendali, soloAziendali, costiFornitoriAziendali } = require('./quotePersonali')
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
const sconto = { materiale_id: id(6), riga_id: id(3), fattura_id: id(9), originale: 9.90, corretto: 8.91, unitario: 4.455 }
const indiceSconti = async (quote = []) => indiceQuote(quote, await leggiScontiMateriali({ rpc: async () => ({ data: [sconto], error: null }) }))

test('Sconti XML solo per materiale e riga univoci, importi positivi e unitario fino a otto decimali', async () => {
  const leggi = (data, error = null) => leggiScontiMateriali({ rpc: async (nome, args) => {
    assert.equal(nome, 'leggi_sconti_materiali')
    assert.deepEqual(args, {})
    return { data, error }
  } })
  assert.equal((await leggi([])).size, 0)
  const s = await leggi([{ ...sconto, riga_id: id(3).toUpperCase(), unitario: 2.12345678 }])
  assert.equal(s.get(id(3)).unitario, 2.12345678)
  for (const data of [null, {}, [null], [sconto, { ...sconto, riga_id: id(2), materiale_id: id(6).toUpperCase() }],
    [sconto, { ...sconto, materiale_id: id(7), riga_id: id(3).toUpperCase() }],
    ...[{ riga_id: '123' }, { materiale_id: null }, { fattura_id: '' }, { originale: '9.90' }, { originale: 9.901 },
      { corretto: 0 }, { corretto: 9.9 }, { corretto: 10 }, { corretto: 8.911 }, { unitario: NaN }, { unitario: 0 },
      { unitario: 2.123456789 }, { inatteso: 'x' }].map(p => [{ ...sconto, ...p }])]) {
    await assert.rejects(leggi(data), /non verificate/)
  }
  await assert.rejects(leggi([], {code:'42501'}), /non verificate/)
})

test('Sul materiale il prezzo scontato precede il riparto, sopravvive al ripristino e non si applica due volte', async () => {
  const m = Object.freeze({ id: id(6), fattura_riga_id: id(3), totale: 9.90, prezzo_unitario: 4.95, quantita: 2 })
  const calcola = (righe, indice) => costiAziendali(righe, indice, 'fattura_riga_id', 'totale')
  const ripristinato = await indiceSconti()
  const corretti = calcola([m], ripristinato)
  assert.deepEqual(corretti, [{ ...m, totale: 8.91, prezzo_unitario: 4.455 }])
  assert.deepEqual(calcola(corretti, ripristinato), corretti)
  assert.equal(calcola([m], await indiceSconti(decisioni))[0].totale, 4.46)
  assert.deepEqual(calcola([m], await indiceSconti([{ ...decisioni[0], riga_id: id(3) }])), [])
  assert.deepEqual(calcola([m], ripristinato), corretti)
  const esclusi = [{ id: id(5) }, { id: undefined }, { fattura_riga_id: id(8) }, { fattura_id: id(5) }, { totale: 9.89 },
    { totale: 9.901 }, { totale: 8.91 }, { totale: null }].map(p => Object.freeze({ ...m, ...p }))
  assert.deepEqual(calcola(esclusi, ripristinato), esclusi)
  assert.equal(calcola([{ ...m, totale: '9.9000' }], ripristinato)[0].totale, 8.91)
  assert.equal(costiAziendali([{...m, riga_fattura_id: id(3), importo: 9.90}], ripristinato, 'riga_fattura_id', 'importo')[0].importo, 9.90)
  assert.equal(m.totale, 9.90)
})

test('Fornitori applica il prezzo corretto solo alla quota Cantiere dello stesso documento e preserva le rettifiche', async () => {
  const q = Object.freeze({ tipo: 'cantiere', id: id(6), origine_riga_id: id(3), documento_id: id(9), costo: 9.9, netto: 9.9 })
  const nota = Object.freeze({ id: id(8), origine_riga_id: id(5), importo_costo: -1 })
  const dati = { quote: [q], rettifiche: [nota] }
  const ditta = await indiceSconti()
  const corrette = costiFornitoriAziendali(dati, ditta)
  assert.deepEqual(corrette.quote, [{ ...q, costo: 8.91, netto: 8.91 }])
  assert.deepEqual(riepilogaCostiFornitori(corrette), { originali: 8.91, rettifiche: -1, netto: 7.91 })
  assert.deepEqual(costiFornitoriAziendali(corrette, ditta), corrette)
  const mista = costiFornitoriAziendali(dati, await indiceSconti(decisioni))
  assert.deepEqual([mista.quote[0].costo, mista.quote[0].netto], [4.46, 4.46])
  assert.equal(costiFornitoriAziendali(dati, await indiceSconti([{ ...decisioni[0], riga_id: id(3) }])).quote.length, 0)
  for (const p of [{ tipo: 'economia' }, { tipo: 'spesa' }, { tipo: 'impresa' }, { costo: 2.20 },
    { documento_id: id(4) }, { origine_riga_id: id(1) }, { id: id(5) }]) {
    const riga = { ...q, ...p }
    assert.deepEqual(costiFornitoriAziendali({ quote: [riga], rettifiche: [] }, ditta).quote, [riga])
  }
  assert.equal(q.costo, 9.9)
})

test('Fattura aperta legge solo il contesto condiviso e somma gli sconti del documento in centesimi', async () => {
  const { createElement: h } = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const { QuotePersonali } = require('../../hooks/useQuotePersonali')
  const Sconto = require('../../components/ScontoFatturaAperta').default
  const righe = [sconto, { ...sconto, materiale_id: id(1), riga_id: id(4) },
    { ...sconto, materiale_id: id(2), riga_id: id(5), fattura_id: id(8) }]
  const indice = indiceQuote([], await leggiScontiMateriali({ rpc: async () => ({ data: righe, error: null }) }))
  const nota = (fatturaId, dati) => renderToStaticMarkup(h(QuotePersonali.Provider, { value: { indice: dati } },
    h(Sconto, { fatturaId }))).replace(/<[^>]+>/g, '').replace(/\s+/gu, ' ')
  assert.equal(nota(id(9).toUpperCase(), indice), 'Sconto già compreso in fattura · 2 righe · 19,80 € − 1,98 € = 17,82 € al netto IVA')
  assert.match(nota(id(8), indice), /1 riga · 9,90 € − 0,99 € = 8,91 €/u)
  assert.equal(nota(id(7), indice), '')
  assert.equal(nota(id(9), null), '')
  assert.equal(nota(id(9), new Map()), '')
})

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

test('Quote e sconti in parallelo, focus stabile con riuso per 60 secondi, rientro online e risposte obsolete', async () => {
  const ts = require('typescript')
  const fs = require('node:fs')
  const vm = require('node:vm')
  const script = ts.transpileModule(fs.readFileSync(require.resolve('../../hooks/useQuotePersonali.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const window = Object.assign(new EventTarget(), { setTimeout, clearTimeout })
  const document = Object.assign(new EventTarget(), { hidden: true })
  let adesso = 10000, smonta, posizione = 0
  const stato = [], chiamate = [], sconti = [], exports = {}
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
    if (nome === 'leggi_sconti_materiali') return new Promise(risolvi => sconti.push(risolvi))
    assert.equal(nome, 'quote_spese_personali')
    return new Promise(risolvi => chiamate.push(risolvi))
  }
  const fine = () => new Promise(resolve => setImmediate(resolve))
  exports.useQuotePersonali({ rpc })
  try {
    assert.equal(chiamate.length, 1)
    assert.equal(sconti.length, 1)
    document.dispatchEvent(new Event('visibilitychange'))
    assert.equal(chiamate.length, 1)
    document.hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
    assert.equal(chiamate.length, 2)
    assert.equal(sconti.length, 1)
    chiamate[1]({ data: decisioni, error: null })
    await fine()
    assert.equal(stato[1], null)
    sconti[0]({ data: [sconto], error: null })
    await fine()
    const indiceAggiornato = stato[1].indice
    assert.equal(indiceAggiornato.get(id(3)), 50)
    assert.equal(indiceAggiornato.sconti.get(id(3)).corretto, 8.91)
    chiamate[0]({ data: [], error: null })
    await fine()
    assert.equal(stato[1].indice, indiceAggiornato)
    adesso += 2000
    window.dispatchEvent(new Event('online'))
    chiamate[2]({ data: decisioni, error: null })
    sconti[1]({ data: [sconto], error: null })
    await fine()
    assert.equal(stato[1].indice, indiceAggiornato)
    adesso += 2000
    window.dispatchEvent(new Event('focus'))
    chiamate[3]({ data: decisioni, error: null })
    await fine()
    assert.equal(sconti.length, 2)
    assert.equal(stato[1].indice, indiceAggiornato)
    adesso += 60000
    window.dispatchEvent(new Event('focus'))
    chiamate[4]({ data: decisioni, error: null })
    sconti[2]({ data: [{ ...sconto, corretto: 7, unitario: 3.5 }], error: null })
    await fine()
    assert.notEqual(stato[1].indice, indiceAggiornato)
    assert.equal(stato[1].indice.sconti.get(id(3)).corretto, 7)
    adesso += 2000
    window.dispatchEvent(new Event('online'))
    chiamate[5]({ data: decisioni, error: null })
    sconti[3]({ data: null, error: { code: '42501' } })
    await fine()
    assert.equal(stato[1].indice, null)
    assert.equal(stato[1].errore, true)
    adesso += 2000
    window.dispatchEvent(new Event('focus'))
    chiamate[6]({ data: null, error: { code: '42501' } })
    sconti[4]({ data: [], error: null })
    await fine()
    assert.equal(stato[1].indice, null)
    assert.equal(stato[1].errore, true)
    window.dispatchEvent(new Event('artecna:quote-personali'))
    assert.equal(stato[0], 1)
    window.dispatchEvent(new Event('artecna:rettifiche-fornitori'))
    assert.equal(stato[0], 2)
  } finally { smonta() }
  adesso += 2000
  window.dispatchEvent(new Event('online'))
  assert.equal(chiamate.length, 7)
  assert.equal(sconti.length, 5)
})
