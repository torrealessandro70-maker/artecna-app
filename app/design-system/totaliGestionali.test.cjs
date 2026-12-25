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
const { totaliGestionali, selezionaGestione } = load('./totaliGestionali')
const { costruisciQuadratura } = load('../engines/contabilita-ditta/quadratura')
const { prospetto } = load('../home/registroBluenext')
const periodo = { da: '2026-01-01', a: '2026-12-31' }

function esempio() {
  const data = '2026-01-31'
  const fattura = (numero, totale, importo_incassato, quote = []) => ({
    id: numero, numero_fattura: numero, data_fattura: data, contabilita_impresa_id: 'impresa', cliente: 'Cliente',
    totale, importo_incassato, quote_finanziarie_impresa: { impronta: 'b'.repeat(64), quote },
  })
  const fatture = [
    fattura('1', 400, 300, [{ id: 'q', importo: 200 }]),
    fattura('2', 210, 42), fattura('3', 51, 0),
    { ...fattura('4', 15, 8), tipo_documento: 'TD04' },
  ]
  const base = { nome: 'Cantiere', descrizione: 'Extra', metodo: 'contanti' }
  const extra = [
    { ...base, id: 'x', data: null, dal: '2026-02-01', al: '2026-02-06', importo: 1500 },
    { ...base, id: 'y', data: '2026-03-19', metodo: 'bonifico', importo: 500 },
  ]
  const lettura = {
    impresa: 'impresa', cantieri: [{ id: 'c', nome: 'Cantiere' }], archivio: { extra },
    docs: new Map([['1', 40000, true], ['5', 10000, true], ['6', 33000, false]].map(([numero, importo, storico]) =>
      ['2026/' + numero, { numero, importo, storico, idSdi: 'sdi' + numero, data, cliente: 'Cliente' }])),
  }
  const acconti = extra.map(e => ({
    id: e.id, data_incasso: e.data, importo: e.importo / 100, descrizione: e.descrizione, cantiere_id: 'c', metodo: e.metodo,
  }))
  const pronta = righe => ({ stato: 'pronta', righe })
  const pagamento = { id: 'p', data, totale: 20000, fatturato: 20000, senzaFattura: 0,
    quote: [{ id: 'q', fattura_id: '1', importo: 200 }] }
  const snapshot = {
    fonti: { fatture_emesse: pronta(fatture), fatture_fornitori: pronta([]), acconti_cantiere: pronta(acconti) },
    incassi: { ...periodo, dati: { righe: [pagamento], totale: 20000, fatturato: 20000, senzaFattura: 0, riconciliare: 0 } },
  }
  const modello = (p = periodo) => ({ quadratura: costruisciQuadratura(snapshot.fonti, p, snapshot.incassi) })
  const calcola = (p = periodo) => totaliGestionali(lettura, snapshot, p, modello(p))
  return { lettura, snapshot, fatture, acconti, pagamento, extra, modello, calcola }
}
test('Stessi importi della Home, storico incluso una sola volta e nota di credito con segno', () => {
  const { lettura: l, snapshot, modello, calcola } = esempio()
  const home = prospetto(l.docs, l.archivio, snapshot, periodo, modello().quadratura, l.cantieri)
  const t = calcola()
  assert.equal(t.totale, home.totale)
  assert.deepEqual([t.incassato, t.contante, t.bonifici, t.totale], [53400, 1500, 500, 55400])
  assert.deepEqual([t.numeroFatture, t.numeroAcconti], [3, 2])
  assert.equal(t.righe.find(r => r.id === '1').importo, 40000)
  assert.equal(t.righe.find(r => r.id === '4').importo, -800)
  assert.equal(t.righe.find(r => r.fonte === 'bluenext').id, 'sdi5')
  assert.equal(t.righe.some(r => r.id === '3' || r.id === 'sdi6'), false)
})
test('Gli emessi includono importi ancora da incassare e provvisorie, una volta per documento', () => {
  const { lettura: l, snapshot, modello, calcola } = esempio()
  const home = prospetto(l.docs, l.archivio, snapshot, periodo, modello().quadratura, l.cantieri)
  const t = calcola(), emessi = selezionaGestione(t, 'documenti')
  assert.equal(emessi.centesimi, home.lordo)
  assert.equal(emessi.centesimi, 107600)
  assert.equal(t.documenti.length, 6)
  assert.equal(emessi.righe.find(r => r.id === '3').importo, 5100)
  assert.equal(emessi.righe.find(r => r.id === '4').importo, -1500)
  assert.equal(emessi.righe.filter(r => r.descrizione.includes('Provvisoria')).length, 2)
  assert.equal(emessi.righe.some(r => r.fonte === 'acconti_cantiere'), false)
  assert.equal(selezionaGestione(t, 'fatture').centesimi, 53400)
})
test('Tutte le fatture saldate, compresa la storica senza XML, danno lo stesso totale dei documenti emessi', () => {
  const e = esempio()
  e.lettura.docs.delete('2026/6')
  e.fatture.splice(3, 1)
  e.fatture[1].importo_incassato = 210
  e.fatture[2].importo_incassato = 51
  const t = e.calcola()
  assert.equal(t.numeroFatture, 4)
  assert.equal(t.incassato, 76100)
  assert.equal(selezionaGestione(t, 'documenti').centesimi, t.incassato)
  assert.equal(t.totale, 78100)
})
test('Dichiarazione integrale senza incasso singolo né report storico', () => {
  const e = esempio()
  e.lettura.docs.clear()
  e.lettura.archivio.extra = []
  e.fatture.splice(0, 2)
  e.fatture.pop()
  e.fatture[0].contabilita_dichiarazione = { stato: 'interamente_incassata', documentata: false }
  e.snapshot.incassi.dati = { righe: [], totale: 0, fatturato: 0, senzaFattura: 0, riconciliare: 0 }
  const t = e.calcola()
  assert.equal(t.numeroFatture, 1)
  assert.equal(t.totale, 5100)
  assert.equal(selezionaGestione(t, 'fatture').centesimi, 5100)
  assert.equal(selezionaGestione(t, 'documenti').centesimi, 5100)
})
test('Il grafico ricompone ogni serie dai mesi, senza inventare la data degli acconti', () => {
  const t = esempio().calcola()
  for (const [quota, atteso] of [['fatture', 53400], ['extra', 2000], ['totale', 55400], ['documenti', 107600]]) {
    const n = m => selezionaGestione(t, quota, m).centesimi
    assert.equal(n(), atteso)
    assert.equal(n('2026'), atteso)
    assert.equal(n('2026-01') + n('2026-02') + n('2026-03'), atteso)
    assert.equal(n('2026-12'), 0)
  }
  const { righe } = selezionaGestione(t, 'extra', '2026-02')
  assert.equal(righe[0].data, null)
  assert.equal(righe[0].periodoGestionale.da, '2026-02-01')
  assert.equal(righe[0].periodoGestionale.a, '2026-02-06')
})
test('Un intervallo trasversale non va in un singolo mese né in un periodo parziale', () => {
  const e = esempio()
  e.extra[0].dal = '2026-01-29'
  const t = e.calcola()
  const gennaio = selezionaGestione(t, 'totale', '2026-01')
  assert.equal(gennaio.incompleti, 1)
  assert.equal(gennaio.centesimi, null)
  assert.equal(selezionaGestione(t, 'fatture', '2026-01').centesimi, 53400)
  assert.equal(selezionaGestione(t, 'totale', '2026').centesimi, 55400)
  const p = { ...periodo, a: '2026-01-31' }
  e.snapshot.incassi.a = p.a
  assert.throws(() => e.calcola(p), /intervallo/)
})
test('Letture parziali, impresa errata, duplicati e acconti già collegati bloccano il totale', () => {
  for (const cambia of [
    e => { e.fatture[0].contabilita_impresa_id = 'altra' },
    e => { e.snapshot.incassi = null },
    e => { e.snapshot.incassi.da = '2025-01-01' },
    e => { e.snapshot.fonti.fatture_emesse.stato = 'parziale' },
    e => { e.fatture[1].quote_finanziarie_impresa = undefined },
    e => { e.fatture[0].totale = 401 },
    e => { e.extra.push(e.extra[0]) },
    e => { e.acconti[0].importo = 30 },
    e => { e.pagamento.acconto_id = e.acconti[1].id },
    e => { e.lettura.cantieri = [] },
    e => { e.fatture.push(e.fatture[0]) },
  ]) {
    const e = esempio()
    cambia(e)
    assert.throws(() => e.calcola())
  }
  assert.equal(selezionaGestione(null, 'totale').centesimi, null)
  assert.equal(selezionaGestione(esempio().calcola(), 'totale', '2026-13').centesimi, null)
})
