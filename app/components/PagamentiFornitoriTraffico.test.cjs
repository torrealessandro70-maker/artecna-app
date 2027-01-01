/* eslint-disable @typescript-eslint/no-require-imports -- Componenti e registri simulati senza rete. */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const compila = source => ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
} }).outputText
require.extensions['.ts'] = (m, f) => m._compile(compila(fs.readFileSync(f, 'utf8')), f)
const { leggiFonte } = require('../engines/contabilita-ditta/lettura.ts')
const { quadroFornitori, operazioneFornitore } = require('../engines/contabilita-ditta/pagamentiSemplici.ts')
const vista = 'artecna_fornitori_sintesi_v1'
const id = '00000000-0000-4000-8000-000000000001'
const altra = '00000000-0000-4000-8000-000000000002'
const fattura = {id, fornitore: 'Studio', numero_fattura: 'A', data_fattura: '2026-03-01', tipo_documento: 'fattura', importo_totale: 100, tipo_xml: 'TD01'}
const debito = {id: 'p', fattura_id: id, importo_totale: 100, importo_pagato: 20, revisione_debito: 4, dichiarazione_titolare: {stato: 'parzialmente_pagata', cumulativo: 60}}
function archivio(documento = fattura, pagamento = debito) {
  const richieste = []
  const dati = {
    [vista]: [documento, {...fattura, id: altra, tipo_xml: 'TD04'}],
    pagamenti_fornitori: [pagamento, {id: 'p2', fattura_id: altra, importo_totale: 100}, {id: 'p3', fattura_id: null, fornitore_nome: 'Manuale'}],
  }
  const client = { from(tabella) {
    const richiesta = {tabella}
    richieste.push(richiesta)
    let rows = dati[tabella]
    return {
      select(campi) { richiesta.campi = campi; return this },
      eq(k, v) { richiesta.eq = [k, v]; rows = rows.filter(r => r[k] === v); return this },
      or(filtro) { richiesta.or = filtro; rows = rows.filter(r => !r.fattura_id || filtro.includes(r.fattura_id)); return this },
      order() { return this },
      abortSignal(signal) { richiesta.signal = signal; return this },
      range() {
        const data = rows.map(r => Object.fromEntries(richiesta.campi.split(',').map(k => [k, r[k]])))
        return {count: data.length, data}
      },
    }
  } }
  return { client, richieste }
}

test('Il dettaglio legge una sola fattura, il debito collegato e gli orfani. Conserva revisioni e cumulativi', async () => {
  const {client, richieste} = archivio()
  const richiesta = {fatturaId: id}
  const ff = await leggiFonte(client, 'fatture_fornitori', 'pagamenti', richiesta)
  const pp = await leggiFonte(client, 'pagamenti_fornitori', 'pagamenti', richiesta)
  assert.equal(ff.stato, 'pronta')
  assert.equal(pp.stato, 'pronta')
  assert.equal(ff.righe.length, 1)
  assert.equal(richieste[0].tabella, vista)
  assert.deepEqual(richieste[0].eq, ['id', id])
  assert.equal(richieste[1].or, 'fattura_id.eq.' + id + ',fattura_id.is.null')
  for (const r of richieste) assert.doesNotMatch(r.campi, /\*|estratto_iva|xml_testo|pdf_testo/)
  const q = quadroFornitori(ff.righe, pp.righe)
  assert.deepEqual([q.pagato, q.storico, q.dichiarato, q.residuo], [6000, 2000, 4000, 4000])
  assert.deepEqual(q.orfani.map(r => r.fornitore_nome), ['Manuale'])
  assert.equal(operazioneFornitore(q.righe[0], 'interamente_pagata').revisione, 4)
})

test('La lista generale include i crediti XML ed esclude dai saldi debiti annullati e tipi non verificabili', async () => {
  for (const [tipo_xml, problema] of [['TD01', /annullato/], ['', /XML non verificabile/]]) {
    const {client, richieste} = archivio({...fattura, tipo_xml}, {...debito, annullato_at: '2026-05-01'})
    const ff = await leggiFonte(client, 'fatture_fornitori', 'pagamenti')
    const pp = await leggiFonte(client, 'pagamenti_fornitori', 'pagamenti')
    const q = quadroFornitori(ff.righe, pp.righe)
    assert.ok(richieste.every(r => !r.or && !r.eq))
    assert.match(q.righe[0].problema, problema)
    assert.match(q.righe[1].problema, /Nota di credito/)
    assert.equal(q.residuo, null)
    assert.equal(q.pagato, 0)
    assert.throws(() => operazioneFornitore(q.righe[0], 'interamente_pagata'), problema)
  }
})

test('Identificativo non valido e richiesta annullata non avviano letture più ampie', async () => {
  const {client, richieste} = archivio()
  for (const opzioni of [{fatturaId: id + ',id.not.is.null'}, {fatturaId: id, signal: AbortSignal.abort()}]) {
    const pp = await leggiFonte(client, 'pagamenti_fornitori', 'pagamenti', opzioni)
    assert.equal(pp.stato, 'errore')
  }
  assert.equal(richieste.length, 0)
})

test('Cambiare fattura annulla entrambe le letture senza mostrare il saldo della precedente', async () => {
  const {client, richieste} = archivio()
  let effetto
  const risultati = [], exports = {}
  const mock = {
    react: {
      useState: v => [typeof v === 'function' ? v() : v, val => risultati.push(val)],
      useEffect: fn => { effetto = fn },
    },
    'react/jsx-runtime': {jsx: (_, props) => props},
    '../../lib/supabaseClient': {supabase: client},
    '../engines/contabilita-ditta/lettura': {leggiFonte},
    '../engines/contabilita-ditta/riepilogo': require('../engines/contabilita-ditta/riepilogo.ts'),
  }
  const source = fs.readFileSync(path.join(__dirname, 'PagamentiFornitoriDichiarazioni.tsx'), 'utf8')
  new Function('require', 'exports', compila(source))(k => mock[k] ?? {}, exports)
  exports.default({fatturaId: id})
  const annulla = effetto()
  annulla()
  exports.default({fatturaId: altra})
  effetto()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(richieste.map(r => r.signal.aborted), [true, true, false, false])
  assert.equal(risultati.length, 1)
  assert.deepEqual(risultati[0].fatture_fornitori.righe.map(r => r.id), [altra])
  assert.deepEqual(risultati[0].pagamenti_fornitori.righe.map(r => r.id), ['p2', 'p3'])
})

test('Il registro attiva i pagamenti solo alla prima apertura e conserva la bozza quando si richiude', () => {
  const source = fs.readFileSync(path.join(__dirname, 'RegistroFattureFornitoriPanel.tsx'), 'utf8')
  const jsx = (type, props) => ({type, props})
  const exports = {}
  let attivo = false
  const mock = {
    react: {useState: () => [attivo, v => { attivo = v }]},
    'react/jsx-runtime': {jsx, jsxs: jsx}, './PagamentiFornitoriPanel': {default: 'pagamenti'},
  }
  new Function('require', 'exports', compila(source + '\nexport { DebitoFattura }'))(k => mock[k] ?? {}, exports)
  const render = () => exports.DebitoFattura({fatturaId: id}).props
  assert.equal(render().children[1], false)
  render().onToggle({currentTarget: {open: true}})
  assert.equal(render().children[1].type, 'pagamenti')
  render().onToggle({currentTarget: {open: false}})
  assert.equal(render().children[1].props.fatturaId, id)
  assert.match(source, /testataAperta && !notaAperta && <DebitoFattura key=\{fatturaApertaId\}/)
})
