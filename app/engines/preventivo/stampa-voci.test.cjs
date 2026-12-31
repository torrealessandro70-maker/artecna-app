/* eslint-disable @typescript-eslint/no-require-imports -- test Node su TypeScript locale */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
/* eslint-enable @typescript-eslint/no-require-imports */

function carica(file, finestra) {
  const { outputText } = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, file + '.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  })
  const api = {}
  new Function('exports', 'require', 'window', outputText)(api, carica, finestra)
  return api
}
const { preparaStampaBozza, stampaLavorazioni } = carica('stampa-voci')
const id = '87654321-abcd-4555-bbbb-ffffffffffff'
const voce = Object.freeze({ descrizione: 'Finitura <intonaco>', unita_misura: 'm²', quantita: 1, prezzo_unitario: 1.005,
  fonte_prezzo: 'interno', note: 'riservato', riferimento_scelto: { id }, totale: 400 })
const bozza = Object.freeze({ nome: 'Edificio & figli', titolo: 'Pittura ' + id, data: '2026-12-25',
  voci: Object.freeze([voce, voce]), totale: 900, nota: 'privata' })

test('stampa le sole voci attuali e arrotonda il totale come Registro ed Excel ordinario', () => {
  const d = preparaStampaBozza(bozza)
  assert.equal(d.totale, 2.01)
  assert.deepEqual(d.voci.map(v => v.importo), [1.01, 1.01])
  const html = stampaLavorazioni(d)
  assert.match(html, /Preventivo · Bozza · 25\/12\/2026/)
  assert.match(html, /Cliente <strong>Edificio &amp; figli/)
  assert.match(html, /Finitura &lt;intonaco&gt;/)
  assert.match(html, /Totale offerta IVA esclusa<\/th><th>2,01/)
  assert.match(html, /prima di arrotondare/)
  assert.doesNotMatch(html, /interno|riservato|privata|87654321|variante|contratto/i)
  const corretto = preparaStampaBozza({ ...bozza, voci: [{ ...voce, quantita: 12.345678, prezzo_unitario: 20 }] })
  assert.equal(corretto.totale, 246.91)
  assert.equal(corretto.nota, undefined)
  assert.match(stampaLavorazioni(corretto), /12,345678/)
})

test('in presenza di una voce incompleta indica la riga senza emettere un documento parziale', () => {
  for (const campi of [{ prezzo_unitario: 0 }, { prezzo_unitario: -2 }, { prezzo_unitario: NaN }, { quantita: 0 },
    { quantita: Infinity }, { descrizione: ' ' }, { descrizione: id }, { unita_misura: '' }]) {
    const esito = preparaStampaBozza({ ...bozza, voci: [voce, { ...voce, ...campi }] })
    assert.match(esito, /voce 2/)
  }
  for (const dati of [{ nome: '' }, { titolo: id }, { data: '2026-02-29' }, { data: '' }, { voci: [] }]) {
    assert.equal(typeof preparaStampaBozza({ ...bozza, ...dati }), 'string')
  }
})

test('stampa solo su richiesta, isola la finestra e gestisce i popup bloccati', () => {
  const chiamate = []
  const popup = { document: { open() {}, write(html) { chiamate.push(html) }, close() {} },
    focus() {}, print() { chiamate.push('stampa') } }
  const api = carica('stampa-voci', { open: () => popup })
  assert.deepEqual(chiamate, [])
  assert.equal(api.apriStampa('pagina'), true)
  assert.equal(popup.opener, null)
  assert.deepEqual(chiamate, ['pagina', 'stampa'])
  assert.equal(carica('stampa-voci', { open: () => null }).apriStampa('pagina'), false)
})

test('Intestazione PDF per impresa o neutra, con dati testuali codificati', () => {
  const d = preparaStampaBozza(bozza)
  const modello = { ...carica('../../modello/tipi').vuoto, nome: 'Ditta & C.', indirizzo: '<script>2</script>',
    telefono: '32400000', png: 'x" onerror="alert(1)' }
  assert.doesNotMatch(stampaLavorazioni(d), /ARTECNA/)
  assert.match(stampaLavorazioni(d, { originale: true, modello: null }), /ARTECNA Lavori edili/)
  const pagina = stampaLavorazioni(d, { originale: false, modello })
  assert.match(pagina, /Ditta &amp; C\./)
  assert.match(pagina, /&lt;script&gt;2/)
  assert.match(pagina, /32400000/)
  assert.doesNotMatch(pagina, /ARTECNA|<script>|onerror|<img/)
})
