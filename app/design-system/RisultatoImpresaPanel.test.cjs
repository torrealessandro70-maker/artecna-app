/* eslint-disable @typescript-eslint/no-require-imports -- XML sintetici, senza accesso al database. */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const { SaxesParser } = require('saxes')
const compila = source => ts.transpileModule(source, {compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
}}).outputText
require.extensions['.ts'] = (m, f) => m._compile(compila(fs.readFileSync(f, 'utf8')), f)
const letture = require('./lettureEconomia.ts')
const { preparaArchivioIva } = require('../engines/contabilita-ditta/prospettoIva.ts')
global.DOMParser = class {
  parseFromString(raw) {
    const nodo = nome => ({nome, children: [], textContent: '', getElementsByTagNameNS(ns, k) {
      return this.children.flatMap(n => [...(n.nome === k ? [n] : []), ...n.getElementsByTagNameNS(ns, k)])
    }})
    const pila = [nodo('')], parser = new SaxesParser({xmlns: true})
    parser.on('opentag', t => { const n = nodo(t.local); pila.at(-1).children.push(n); pila.push(n) })
    parser.on('text', v => { pila.at(-1).textContent += v })
    parser.on('closetag', () => pila.pop())
    parser.write(raw).close()
    return pila[0]
  }
}
const data = '2026-03-26'
const xml = (id, nome, codice = 'AB') => `<Fattura>
  <CedentePrestatore><CodiceFiscale>${codice}</CodiceFiscale><Anagrafica>${nome}</Anagrafica></CedentePrestatore>
  <FatturaElettronicaBody>
    <DatiGeneraliDocumento><TipoDocumento>TD01</TipoDocumento><Numero>${id}</Numero><Data>${data}</Data><Divisa>EUR</Divisa></DatiGeneraliDocumento>
    <DatiBeniServizi><DatiRiepilogo><ImponibileImporto>100</ImponibileImporto><Imposta>0</Imposta><AliquotaIVA>0</AliquotaIVA><Natura>N2.2</Natura></DatiRiepilogo></DatiBeniServizi>
  </FatturaElettronicaBody></Fattura>`
function sintesi(id, aliquota = '0') {
  return {id, numero_fattura: id, data_fattura: data, fornitore: 'Mario', estratto_iva: {
    tipo: 'TD01', generali: {TipoDocumento: ['TD01'], Numero: [id], Data: [data], Divisa: ['EUR']},
    cedente: {CodiceFiscale: ['AB']}, gruppi: [{Natura: aliquota === '0' ? ['N2.2'] : [], AliquotaIVA: [aliquota], Imposta: [aliquota], ImponibileImporto: ['100']}],
  }}
}
const fiscale = righe => preparaArchivioIva({fatture_emesse: {stato: 'pronta', righe: []}, fatture_fornitori: {stato: 'pronta', righe}})
const persona = '<Nome>Mario</Nome><Cognome>Rossi</Cognome>'
function archivio(risposta) {
  const chiamate = []
  const client = { from(tabella) {
    const q = {tabella}
    chiamate.push(q)
    return {
      select(campi) { q.campi = campi; return this },
      in(k, ids) { q.filtro = k; q.ids = ids; return this },
      abortSignal(signal) { return risposta(q.ids, signal) },
    }
  }}
  return {client, chiamate}
}

test('IVA zero richiede esclusivamente i nomi delle fatture visibili al primo clic, mantenendo Natura e pagato', async () => {
  const righe = [sintesi('a'), sintesi('b'), sintesi('ordinaria', '22'), sintesi('storno')]
  const iva = fiscale([...righe, sintesi('fuori-periodo')])
  const modello = {fornitori: {righe: righe.map(fattura => ({fattura, totale: fattura.id === 'storno' ? -10000 : 10000, pagato: 5000}))}}
  const {client, chiamate} = archivio(() => ({data: [
    {id: 'b', xml_testo: xml('b', '<Denominazione>Studio Alfa</Denominazione>')},
    {id: 'a', xml_testo: xml('a', persona)},
  ]}))
  let i, effetto
  const stati = [], react = {
    useState(v) { const j = i++; return [stati[j] ?? v, val => { stati[j] = val }] },
    useMemo: fn => fn(), useEffect: fn => { effetto = fn },
  }
  const jsx = (type, props) => ({type, props})
  const mock = {react, 'react/jsx-runtime': {jsx, jsxs: jsx}, './lettureEconomia': letture, './contratti': {euro: n => n},
    '../engines/contabilita-ditta/riepilogo': require('../engines/contabilita-ditta/riepilogo.ts')}
  const source = fs.readFileSync(path.join(__dirname, 'RisultatoImpresaPanel.tsx'), 'utf8')
  const exports = {}
  new Function('require', 'exports', compila(source + '\nexport { CostiSenzaIva }'))(k => mock[k] ?? {}, exports)
  const render = () => { i = 0; const p = exports.CostiSenzaIva({client, modello, iva}).props; effetto(); return p }
  const p = render()
  assert.equal(chiamate.length, 0)
  p.onToggle({currentTarget: {open: true}})
  render()
  await new Promise(resolve => setImmediate(resolve))
  const contenuto = JSON.stringify(render().children)
  assert.deepEqual(chiamate, [{tabella: 'fatture_fornitori', campi: 'id,xml_testo', filtro: 'id', ids: ['a','b']}])
  for (const v of ['Rossi Mario', 'Studio Alfa', 'N2.2', '5000']) assert.ok(contenuto.includes(v))
  assert.ok(!JSON.stringify(iva).includes('xml_testo'))
})

test('Un XML di altra identità, un diniego o una risposta incompleta lasciano invariati i dati fiscali', async () => {
  const {documenti} = fiscale([sintesi('a'), sintesi('b')])
  for (const esito of [{data: [{id: 'a', xml_testo: xml('a', persona, 'ALTRO')}]}, {error: '403'}, {data: []}]) {
    const {client, chiamate} = archivio(() => esito)
    const dati = await letture.leggiProfessionisti(client, documenti, new AbortController().signal)
    assert.equal(dati.size, 0)
    assert.equal(chiamate.length, 1)
    assert.ok(documenti.every(d => d.iva === 0))
  }
})

test('Annullare il dettaglio interrompe anche i blocchi di originali successivi', async () => {
  const {documenti} = fiscale(Array.from({length: 42}, (_, i) => sintesi(String(i))))
  const controller = new AbortController()
  const {client, chiamate} = archivio(() => { controller.abort(); return {data: [{id: '0', xml_testo: xml('0', persona)}]} })
  const dati = await letture.leggiProfessionisti(client, documenti, controller.signal)
  assert.equal(dati.size, 0)
  assert.equal(chiamate.length, 1)
  assert.equal(chiamate[0].ids.length, 40)
})
