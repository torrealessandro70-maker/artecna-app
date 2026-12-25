/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con Node e TypeScript. */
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
  vm.runInNewContext(js, { exports, require: id => id.startsWith('.') ? load(id, path.dirname(name)) : require(id) })
  return exports
}
const { irpef2026, leggiEuro, calcolaScenario, baseRisultato, suddividiSpesa, utileRettificato, ivaSulleQuote } = load('./risultatoImpresa')

test('IRPEF 2026 progressiva ai confini dei tre scaglioni, importi in centesimi', () => {
  for (const [imponibile, imposta] of [
    [0, 0], [1_000_000, 230_000],
    [2_799_900, 643_977], [2_800_000, 644_000], [2_800_100, 644_033],
    [3_800_000, 974_000],
    [4_999_900, 1_369_967], [5_000_000, 1_370_000], [5_000_100, 1_370_043],
    [6_000_000, 1_800_000], [10_000_000, 3_520_000],
  ]) assert.equal(irpef2026(imponibile), imposta, String(imponibile))
})

test('Arrotondamento al centesimo anche per le frazioni sullo scaglione marginale', () => {
  for (const [imponibile, imposta] of [
    [2, 0], [3, 1], [50, 12],
    [2_800_001, 644_000], [2_800_002, 644_001], [2_800_050, 644_017],
    [5_000_001, 1_370_000], [5_000_002, 1_370_001], [5_000_050, 1_370_022],
  ]) assert.equal(irpef2026(imponibile), imposta, String(imponibile))
})

test('Imponibile espresso in centesimi interi non negativi e rappresentabili', () => {
  for (const imponibile of [null, undefined, '12000', -1, 0.1, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(irpef2026(imponibile), null, String(imponibile))
  }
})

test('Inserimento in euro con virgola, punto decimale e separatori italiani delle migliaia', () => {
  for (const [testo, atteso] of [
    ['0', 0], ['0,00', 0], ['0.01', 1], ['0,09', 9], ['19', 1900],
    [' 7,5 ', 750], ['7.5', 750], ['12,34', 1234], ['12.34', 1234], ['0,29', 29],
    [' 1.234,56 ', 123456], ['1.234.567,89', 123456789], ['80653,30', 8065330],
  ]) assert.equal(leggiEuro(testo), atteso, testo)
})

test('Importi negativi ammessi soltanto quando il campo consente il segno', () => {
  for (const [testo, atteso] of [['-1', -100], ['-0,01', -1], [' -1.234,56 ', -123456]]) {
    assert.equal(leggiEuro(testo), null, testo)
    assert.equal(leggiEuro(testo, true), atteso, testo)
  }
  assert.equal(leggiEuro('2,50', true), 250)
})

test('Valori assenti, non numerici e formati ambigui non diventano zero o valori troncati', () => {
  for (const testo of [
    '', '   ', 'NaN', 'Infinity', '1e3', '€ 99', '12xx', '1,234.56', '1.234',
    '1.2.3', '123,456', '1.23,45', '1,2,3', '1 234,56', '--5', '-', '.', ',',
    '123456789012345678901234,00',
  ]) {
    assert.equal(leggiEuro(testo), null, testo)
    assert.equal(leggiEuro(testo, true), null, testo)
  }
})

test('Il lordo fatturato positivo è la base della simulazione e l’IRPEF netta si sottrae una volta', () => {
  const r = calcolaScenario(3_800_000, 123_456)
  assert.deepEqual([r.imponibile, r.lorda, r.netta, r.utile], [3_800_000, 974_000, 850_544, 2_949_456])
})

test('Detrazioni esplicite a zero, pari o superiori all’imposta lorda', () => {
  for (const [detrazioni, netta] of [[0, 644_000], [644_000, 0], [644_001, 0]]) {
    const r = calcolaScenario(2_800_000, detrazioni)
    assert.deepEqual([r.lorda, r.netta, r.utile], [644_000, netta, 2_800_000 - netta])
  }
})

test('La perdita rimane visibile con imponibile zero e non genera imposta negativa', () => {
  for (const lordo of [-10_000, 0]) {
    const r = calcolaScenario(lordo, 500)
    assert.deepEqual([r.imponibile, r.lorda, r.netta, r.utile], [0, 0, 0, lordo])
  }
})

test('La mancanza di lordo o detrazioni non equivale a zero', () => {
  const r = calcolaScenario(null, 0)
  assert.deepEqual([r.imponibile, r.lorda, r.netta, r.utile], [null, null, null, null])
  const parziale = calcolaScenario(1_000_000, null)
  assert.deepEqual([parziale.imponibile, parziale.lorda, parziale.netta, parziale.utile], [1_000_000, 230_000, null, null])
})

test('Importi incoerenti e valori oltre la precisione sicura bloccano il risultato', () => {
  for (const [lordo, detrazioni] of [
    [1_000_000, -1], [1_000_000, 1.5], [1_000_000, Infinity],
    [NaN, 0], [Infinity, 0], [0.2, 0], [Number.MAX_SAFE_INTEGER + 1, 0],
  ]) assert.equal(calcolaScenario(lordo, detrazioni).utile, null)
})

function quietanza(...componenti) {
  return { categoria: 'F24', documentale: { f24: { tipo: 'quietanza', componenti } } }
}

test('Versamenti IRPEF e IVA non rientrano nei costi, neppure con categoria F24 generica', () => {
  for (const codice of ['4001', '4033', '4034', '6031', '6099']) {
    const documento = quietanza(
      { sezione: 'ERARIO', codice, debito: 3_000, credito: 0 },
      { sezione: 'ERARIO', codice: '6099', debito: 0, credito: 250 },
    )
    const v = suddividiSpesa(documento, 2_750)
    assert.deepEqual([v.escluso, v.incerto], [2_750, 0], codice)
  }
  for (const categoria of ['IRPEF', 'IVA']) {
    assert.equal(suddividiSpesa({ categoria }, 400).escluso, 400)
  }
})

test('F24 contributivi inclusi una volta, versamenti misti e non classificati da ripartire', () => {
  const inps = { sezione: 'INPS', codice: '1234AD', debito: 1_000, credito: 0 }
  const inail = { sezione: 'INAIL', codice: '1234P', debito: 600, credito: 0 }
  const imposta = { sezione: 'ERARIO', codice: '4033', debito: 600, credito: 0 }
  const contributi = suddividiSpesa(quietanza(inps, inail), 1_600)
  assert.deepEqual([contributi.escluso, contributi.incerto], [0, 0])
  for (const s of [quietanza(inps, imposta), quietanza({ ...imposta, codice: '403300', debito: 1_600 }), { categoria: 'F24' }]) {
    const v = suddividiSpesa(s, 1_600)
    assert.deepEqual([v.escluso, v.incerto], [0, 1_600])
  }
})

function esempio(extra) {
  const gestione = { incassato: 4_000_000, contante: extra, bonifici: 0, totale: 4_000_000 + extra }
  const d = {
    gestione, disponibilita: { usciteSpese: true }, senzaData: [],
    movimenti: [
      { id: 'a', importo: 20_000 }, { id: 'b', importo: 30_000 }, { id: 'c', importo: 50_000 },
    ].map(r => ({ ...r, data: '2026-02-01', sommabile: true, categoria: 'Spese autonome: uscite documentate datate' })),
    somma: () => ({ importo: 100_000, incompleti: 0 }),
  }
  const spese = [{ id: 'a', categoria: 'IRPEF' }, { id: 'b', categoria: 'F24' }, { id: 'c', categoria: 'Manutenzioni' }]
  const uscite = { personale: 100_000, fornitori: 50_000, spesePagate: 100_000, rimborsi: 3_000 }
  return baseRisultato(d, { spese: { archivio: { spese } } }, uscite, null)
}

test('Nuovi acconti extra non cambiano la base sulle fatture, l’imposta simulata o il netto', () => {
  for (const extra of [0, 500_000, 2_000_000]) {
    const b = esempio(extra)
    assert.deepEqual([b.imposte, b.incerto, b.speseNette, b.uscite, b.margine], [20_000, 30_000, 50_000, 200_000, 3_800_000])
    const r = calcolaScenario(utileRettificato(b, 0, 0, 0), 0)
    assert.deepEqual([r.imponibile, r.netta, r.utile], [3_800_000, 974_000, 2_826_000])
  }
})

test('Rettifica unica per costo misto e IVA, variazioni con entrambi i segni', () => {
  const b = esempio(500_000)
  assert.equal(utileRettificato(b, 10_000, 15_000, 5_000), 3_780_000)
  assert.equal(utileRettificato(b, 30_000, 15_000, -5_000), 3_750_000)
  for (const valori of [[null, 0, 0], [0, null, 0], [0, 0, null], [-1, 0, 0], [30_001, 0, 0]]) {
    assert.equal(utileRettificato(b, ...valori), null)
  }
  assert.equal(utileRettificato(null, 0, 0, 0), null)
})

function esempioIva() {
  // Lo stesso ID su due registri va distinto per fonte.
  const cliente = { fonte: 'fatture_emesse', id: '1', importo: 12_200 }
  const fornitore = { fonte: 'fatture_fornitori', id: '1' }
  const acconto = { fonte: 'acconti_cantiere', id: '2', importo: 92_000 }
  const d = {
    gestione: { documenti: [cliente], righe: [{ ...cliente }, acconto] },
    fornitori: { righe: [{ fattura: { id: '1' }, totale: 11_000, pagato: 11_000 }] },
  }
  const iva = { documenti: [{ ...cliente, iva: 2_200 }, { ...fornitore, iva: 1_000 }] }
  return { d, iva }
}

test('IVA delle sole fatture con incassi e pagamenti, senza gli acconti extra', () => {
  const { d, iva } = esempioIva()
  const completo = ivaSulleQuote(d, iva)
  assert.deepEqual([completo.ivaDocumento, completo.ivaLimitata], [1_200, false])
  d.fornitori.righe[0].pagato = 0
  assert.equal(ivaSulleQuote(d, iva).ivaDocumento, 2_200)
  d.gestione.righe[1].importo *= 2
  assert.equal(ivaSulleQuote(d, iva).ivaDocumento, 2_200)
})

test('IVA sulle quote parziali di ciascuna fattura e arrotondamento per singola quota', () => {
  const { d, iva } = esempioIva()
  d.gestione.righe[0].importo = 6_100
  d.fornitori.righe[0].pagato = 2_750
  const r = ivaSulleQuote(d, iva)
  assert.deepEqual([r.ivaDocumento, r.ivaLimitata], [850, true])
  iva.documenti[0].iva = 2_201
  assert.equal(ivaSulleQuote(d, iva).ivaDocumento, 851)
})

test('Una nota di credito riduce la quota IVA sulla parte rimborsata', () => {
  const { d, iva } = esempioIva()
  const nota = { fonte: 'fatture_emesse', id: 'nc', importo: -6_100 }
  d.gestione.documenti.push(nota)
  d.gestione.righe.push({ ...nota, importo: -3_050 })
  iva.documenti.push({ ...nota, iva: -1_100 })
  const r = ivaSulleQuote(d, iva)
  assert.deepEqual([r.ivaDocumento, r.ivaLimitata], [650, true])
})

test('IVA sulle vendite non verificabile in caso di importi assenti o incoerenti', () => {
  for (const cambia of [
    e => { e.iva = null },
    e => { e.iva.documenti[0].iva = null },
    e => { e.iva.documenti[0].iva = -1 },
    e => { e.iva.documenti[0].iva = 12_201 },
    e => { e.d.gestione.righe[0].importo = 12_201 },
    e => { e.d.gestione.righe[0].importo = -1 },
    e => { e.d.gestione.documenti = [] },
  ]) {
    const e = esempioIva()
    cambia(e)
    const r = ivaSulleQuote(e.d, e.iva)
    assert.deepEqual([r.ivaDocumento, r.ivaLimitata], [null, true])
  }
})

test('Una copertura IVA limitata o un acquisto pagato senza IVA verificabile richiedono controllo', () => {
  const { d, iva } = esempioIva()
  iva.documenti[0].limitato = true
  assert.equal(ivaSulleQuote(d, iva).ivaLimitata, true)
  iva.documenti[0].limitato = false
  iva.documenti[1].iva = null
  assert.equal(ivaSulleQuote(d, iva).ivaLimitata, true)
})

test('Commercialista e architetto con IVA XML zero entrano una volta per il solo pagato', () => {
  const { FONTI } = load('../engines/contabilita-ditta/riepilogo')
  const { FONTI_M1, contabilitaGenerale } = load('../engines/contabilita-ditta/contabilitaGenerale')
  const { saldoCassa } = load('./saldoCassa')
  const periodo = { da: '2026-01-01', a: '2026-12-31' }
  const pronte = nomi => Object.fromEntries(nomi.map(n => [n, { stato: 'pronta', righe: [] }]))
  const fonti = pronte(FONTI)
  const fatture = [
    { id: 'commercialista', importo_totale: '500.00', pagato: '500.00' },
    { id: 'architetto', importo_totale: '1200.00', pagato: '400.00' },
    { id: 'non-pagata', importo_totale: '122.00', pagato: '0.00' },
  ]
  fonti.fatture_fornitori.righe = fatture.map(f => ({ ...f, data_fattura: '2026-01-10' }))
  fonti.pagamenti_fornitori.righe = fatture.map(f => ({
    id: 'pag-' + f.id, fattura_id: f.id, importo_totale: f.importo_totale, importo_pagato: f.pagato,
  }))
  const spese = [{
    id: 'richiamo', categoria: 'Commercialista', fonte: 'fattura_fornitore', fonteId: 'commercialista',
    dal: '2026-01-10', al: '2026-01-10', importo: 50_000, pagato: 50_000,
  }]
  const extra = { ...pronte(FONTI_M1), scadenze: { righe: [], errore: '' }, spese: { archivio: { spese }, errore: '' } }
  const vendita = { fonte: 'fatture_emesse', id: 'vendita', importo: 610_000 }
  const gestione = { incassato: vendita.importo, documenti: [vendita], righe: [vendita] }
  const d = { ...contabilitaGenerale(fonti, extra, periodo), gestione }
  // Valori documentali già estratti dai riepiloghi XML. Zero è una lettura valida.
  const iva = { documenti: [
    { ...vendita, iva: 110_000 },
    { fonte: 'fatture_fornitori', id: 'commercialista', iva: 0 },
    { fonte: 'fatture_fornitori', id: 'architetto', iva: 0 },
    { fonte: 'fatture_fornitori', id: 'non-pagata', iva: 2_200 },
  ] }
  const r = ivaSulleQuote(d, iva)
  assert.deepEqual([r.ivaDocumento, r.ivaLimitata], [110_000, true])
  const base = baseRisultato(d, extra, saldoCassa(d, fonti, extra, periodo), iva)
  assert.deepEqual([base.fornitori, base.speseNette, base.uscite, base.margine], [90_000, 0, 90_000, 520_000])
  assert.equal(utileRettificato(base, 0, base.ivaDocumento, 0), 410_000)
  // Una volta saldato l’architetto, il limite dovuto alla quota parziale scompare.
  d.fornitori.righe.find(r => r.fattura.id === 'architetto').pagato = 120_000
  assert.equal(ivaSulleQuote(d, iva).ivaLimitata, false)
  iva.documenti.find(r => r.id === 'architetto').iva = null
  assert.equal(ivaSulleQuote(d, iva).ivaLimitata, true)
})
