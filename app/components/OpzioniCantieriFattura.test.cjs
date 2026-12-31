/* eslint-disable @typescript-eslint/no-require-imports -- Test React offline con node:test */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')

function carica(modulo, fileName) {
  const { outputText } = ts.transpileModule(fs.readFileSync(fileName, 'utf8'), {
    fileName, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  })
  modulo._compile(outputText, fileName)
}
require.extensions['.ts'] = carica
require.extensions['.tsx'] = carica
const { opzioniCantieriFattura } = require('./OpzioniCantieriFattura.tsx')

const attivo = { destinazione_amministrativa: 'cantiere_lavori', fase_lavori: 'in_corso', lavori_conclusi: false }
const cantieri = Object.freeze([
  { ...attivo, id: '1', nome: 'Alfa', lavori_conclusi: true },
  { ...attivo, id: '2', nome: 'Zeta' },
  { ...attivo, id: '3', nome: 'Beta', fase_lavori: 'in_programma' },
  { ...attivo, id: '4', nome: 'Via 10' },
  { ...attivo, id: '5', nome: 'via 2' },
  { ...attivo, id: '6', nome: 'Archivio', destinazione_amministrativa: 'archivio_acquisti_personali' },
  { id: '7', nome: 'da classificare' },
].map(c => Object.freeze(c)))
const render = (elenco, tipo, value) => renderToStaticMarkup(
  React.createElement('select', { value, onChange() {} }, opzioniCantieriFattura(elenco, tipo))
)

test('In corso come in Home, poi tutti gli altri. Ordine italiano e numerico senza modificare i dati', () => {
  const html = render(cantieri, 'id', '1')
  assert.deepEqual([...html.matchAll(/<optgroup label="([^"]+)"/g)].map(m => m[1]), ['Cantieri in corso', 'Altri cantieri'])
  const gruppi = html.split('</optgroup>').slice(0, 2)
  assert.deepEqual(gruppi.map(s => [...s.matchAll(/<option value="([^"]+)"/g)].map(m => m[1])),
    [['5', '4', '2'], ['1', '6', '3', '7']])
  assert.match(html, /value="1" selected="">Alfa/)
})
test('I riferimenti per nome conservano il valore originale e la selezione', () => {
  const html = render(cantieri, 'nome', 'via 2')
  assert.match(html, /value="via 2" selected="">via 2/)
  assert.equal((html.match(/<option /g) || []).length, cantieri.length)
})
test('Nessuna intestazione vuota. Due cantieri omonimi rimangono distinguibili per ID', () => {
  const html = render([cantieri[1], { ...cantieri[1], id: '8' }], 'id', '8')
  assert.doesNotMatch(html, /Altri cantieri/)
  assert.match(html, /value="8" selected="">Zeta/)
  assert.match(html, /value="2">Zeta/)
  assert.equal(opzioniCantieriFattura([], 'id').length, 0)
  assert.doesNotMatch(render([cantieri[0]], 'id', '1'), /Cantieri in corso/)
})
