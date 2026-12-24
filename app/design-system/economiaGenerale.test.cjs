/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con Node e TypeScript. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

// Stessi moduli TypeScript dell'app senza server, rete o credenziali.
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
const { incassiDashboard, selezionaIncassi } = load('./incassiDashboard')
const { saldoCassa } = load('./saldoCassa')
const { FONTI } = load('../engines/contabilita-ditta/riepilogo')
const { contabilitaGenerale, FONTI_M1 } = load('../engines/contabilita-ditta/contabilitaGenerale')
const { leggiFontiDitta } = load('../engines/contabilita-ditta/lettura')
const periodo = { da: '2026-01-01', a: '2026-12-31' }
const data = '2026-03-01'
const autore = '00000000-0000-4000-8000-000000000001'
const impresa = '00000000-0000-4000-8000-000000000002'
function lettura() {
  const quote = [{ id: 'q', importo: '65.00' }, { id: 'annullata', importo: '30.00', revocata: true }]
  return { ...periodo, autore, errore: '', dati: {
    totale: 11000, fatturato: 0, senzaFattura: 1000, riconciliare: 10000,
    righe: [
      { id: 'a', data, totale: 10000, fatturato: 0, senzaFattura: 0, quote },
      { id: 'b', data: periodo.a, totale: 1000, fatturato: 0, senzaFattura: 1000, quote: [] },
    ],
  } }
}
test('Incasso parzialmente collegato, senza fattura e residuo compongono il totale', () => {
  const incassi = incassiDashboard(lettura(), periodo)
  assert.deepEqual([incassi.totale, incassi.collegato, incassi.senzaFattura, incassi.residuo], [11000, 6500, 1000, 3500])
  assert.equal(incassi.verifica, 6500)
  assert.equal(selezionaIncassi(incassi, 'residuo', '2026-03').righe[0].importo, 3500)
  assert.equal(selezionaIncassi(incassi, 'senzaFattura', '2026-03').centesimi, 0)
  assert.equal(selezionaIncassi(incassi, 'totale', '2026').centesimi, 11000)
})
test('Cambio intervallo, lettura assente e pagamenti ripetuti non producono falsi zeri', () => {
  const incassi = lettura()
  assert.equal(incassiDashboard(incassi, { ...periodo, da: data }), null)
  assert.equal(selezionaIncassi(null, 'totale').centesimi, null)
  incassi.dati.righe[1].id = 'a'
  assert.equal(incassiDashboard(incassi, periodo), null)
})

function esempio() {
  const pronte = fonti => Object.fromEntries(fonti.map(f => [f, { stato: 'pronta', righe: [] }]))
  const fonti = pronte(FONTI)
  const movimenti = [{ id: 'r', data, centesimi: 123 }, { id: 'fuori', data: '2025-12-31', centesimi: 300 }]
  fonti.fatture_emesse.rimborsi = { autore, impresa, movimenti }
  fonti.pagamenti_operai.righe.push({ id: 'persona', data_pagamento: data, importo: '41.60' })
  fonti.fatture_fornitori.righe.push({ id: 'f', data_fattura: data, importo_totale: '40.00' })
  fonti.pagamenti_fornitori.righe.push({ id: 'p', fattura_id: 'f', importo_pagato: '35.00', importo_totale: '40.00' })
  const campo = valore => ({ affidabilita: 'alta', valore, evidenze: ['dato'] })
  const f24 = { tipo: 'quietanza', debiti: 3200, crediti: 700, saldo: 2500, versato: 2500, componenti: [{ debito: 3200, credito: 700 }] }
  const spesa = {
    id: 's', categoria: 'INAIL', importo: 2500, pagato: 2500, dataPagamento: data, dal: data, al: data,
    fonte: 'autonoma', documenti: ['doc'], documentale: { sha256: 'a'.repeat(64), f24,
      campi: { dataPagamento: campo(data), stato: campo('Interamente pagata') } },
  }
  const spese = [spesa, { ...spesa, id: 'collegamento', fonte: 'scadenza' }, { ...spesa, id: 'vecchia', archiviata: true }]
  const scadenza = { id: 'sc', stato: 'Pagato', includiNeiTotali: true, importoPagato: '25.00', dataPagamento: data, dataScadenza: data, importoCentesimi: 2500 }
  const extra = { ...pronte(FONTI_M1), scadenze: { righe: [scadenza], errore: '' }, spese: { archivio: { impresa, spese }, errore: '' } }
  function calcola() {
    const d = contabilitaGenerale(fonti, extra, periodo, lettura())
    return saldoCassa({ ...d, incassiClienti: incassiDashboard(lettura(), periodo) }, fonti, extra, periodo, autore)
  }
  return { fonti, movimenti, spesa, extra, calcola }
}
test('F24 netto una volta sola, personale, rimborso effettivo e stima fornitori separata', () => {
  const r = esempio().calcola()
  assert.deepEqual([r.f24, r.numeroF24, r.altriTributi, r.rimborsi, r.personale], [2500, 1, 0, 123, 4160])
  assert.deepEqual([r.uscite, r.saldo, r.fornitori, r.stima], [6783, 4217, 3500, 717])
})
test('Se mancano pagamenti o ci sono duplicati il saldo resta indeterminato', () => {
  for (const cambia of [
    e => { e.fonti.pagamenti_operai.stato = 'parziale' },
    e => { e.extra.spese.errore = 'incompleta' },
    e => { e.extra.spese.archivio.impresa = 'altra' },
    e => { e.extra.spese.archivio.spese.push({ ...e.spesa, id: 'copia' }) },
    e => { e.movimenti.push(e.movimenti[0]) },
    e => { e.movimenti[0].id = 'a' },
  ]) {
    const e = esempio()
    cambia(e)
    assert.equal(e.calcola().saldo, null)
    assert.equal(e.calcola().stima, null)
  }
})
test('Deleghe e scadenze non sostituiscono le quietanze, i saldi negativi restano visibili', () => {
  const e = esempio()
  e.spesa.documentale.f24.tipo = 'delega'
  e.fonti.pagamenti_operai.righe[0].importo = '120.00'
  assert.equal(e.calcola().f24, 0)
  assert.equal(e.calcola().saldo, -1123)
})
test('Il lettore conserva solo ID, data e importo dei rimborsi della stessa impresa', async () => {
  const pagamenti = ['rimborso', 'incasso'].map((direzione,i) => ({
    id: '00000000-0000-4000-8000-00000000000' + (i + 3), data, direzione, disponibile: 0, importo: 1.23,
  }))
  const fonti = await leggiFontiDitta({
    from(f) {
      const righe = f === 'fatture_emesse' ? [{ id: 'f', contabilita_impresa_id: impresa, data_fattura: data }] : []
      return { select: () => ({ order: () => ({ range: () => ({ data: righe, count: righe.length }) }) }) }
    },
    rpc(nome) {
      if (nome === 'leggi_fonti_fiscali_impresa') return { data: null }
      return { data: { versione: 1, autore, impresa, impronta: 'a'.repeat(64), da: data, a: data, pagamenti, fatture: [] } }
    },
  })
  const r = fonti.fatture_emesse.rimborsi
  assert.equal(r.impresa, impresa)
  assert.equal(r.movimenti.length, 1)
  assert.equal(r.movimenti[0].centesimi, 123)
  assert.deepEqual(Object.keys(r.movimenti[0]).sort(), ['centesimi', 'data', 'id'])
})
