/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const cache = new Map()
function modulo(nome, cartella = __dirname) {
  const base = path.resolve(cartella, nome)
  const file = fs.existsSync(base + '.ts') ? base + '.ts' : path.join(base, 'index.ts')
  if (cache.has(file)) return cache.get(file)
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports = {}
  cache.set(file, exports)
  new Function('exports', 'require', outputText)(exports,
    p => p.startsWith('.') ? modulo(p, path.dirname(file)) : require(p))
  return exports
}
/* eslint-enable @typescript-eslint/no-require-imports */
const { creaRicercaEdile } = modulo('ricerca-edile')
const { incompatibilitaPrestazione } = modulo('strategies/compatibilita')
const voce = (descrizione, prezzo_unitario = 23, unita_misura = 'm²', codice = 'L-2') =>
  ({ descrizione, prezzo_unitario, unita_misura, codice, fonte: 'ARTECNA' })
const richiesta = (descrizione, unitaMisura = 'mq') => ({ descrizione, unitaMisura, codice: 'EXT-1' })
const confronta = (a, b) => creaRicercaEdile([voce(b)])(richiesta(a))

test('Sinonimi edilizi con la stessa prestazione danno riferimenti da verificare, senza prezzo applicato', () => {
  for (const [a, b] of [
    ['Smontaggio di serramenti in PVC', 'Eliminazione infissi in PVC, compreso il carico'],
    ['Dismissione della pavimentazione in marmo', 'Rimozione pavimento in marmo'],
    ['Demolizione delle tramezzature esistenti', 'Rimozione tramezzi in laterizio'],
    ['Sola posa di zoccolino ceramico', 'Collocazione battiscopa in ceramica'],
    ['Imbiancatura con idropittura lavabile a due mani', 'Tinteggiatura interna lavabile in 2 mani'],
    ['Fornitura e montaggio di controsoffitto in cartongesso 10 mm', 'Fornitura e posa controsoffittatura in cartongesso sp. 1 cm'],
  ]) {
    const [proposta] = confronta(a, b)
    assert.ok(proposta, a)
    assert.equal(proposta.item.descrizione, b)
    assert.match(proposta.motivo, /verifica/i)
    assert.deepEqual(Object.keys(proposta).sort(), ['item', 'motivo'])
  }
})

test('Un listino generico di posa richiede la verifica del formato e del supporto indicati in computo', () => {
  const d = 'Posa in opera di pavimentazione in gres 60 x 90 cm con adesivo su sottofondo preesistente, sigillatura dei giunti'
  const generale = 'Posa di pavimento con collante e stuccatura delle fughe'
  const [proposta] = confronta(d, generale)
  assert.match(proposta.motivo, /formato e sottofondo/)
  assert.deepEqual(confronta(d, generale + ' su nuovo sottofondo'), [])
  assert.deepEqual(confronta(d, generale + ' su pavimento esistente'), [])
  assert.deepEqual(confronta(d, generale + ' in sovrapposizione'), [])
  assert.deepEqual(confronta(d, 'Fornitura e ' + generale), [])
})

test('Nessuna proposta su modifiche di prestazione, opere accessorie o richieste troppo generiche', () => {
  for (const [a, b] of [
    ['Preparazione del fondo per posa di pavimento', 'Posa di pavimento'],
    ['Sovrapprezzo per posa di pavimento', 'Posa di pavimento'],
    ['Lavaggio del pavimento dopo la posa', 'Posa del pavimento'],
    ['Rimozione di pavimento e successiva posa della nuova pavimentazione', 'Rimozione pavimento'],
    ['Posa di pavimento compresa la fornitura', 'Solo posa di pavimento'],
    ['Posa di pavimento con fornitura esclusa', 'Fornitura e posa di pavimento'],
    ['Sola posa e fornitura di serramenti', 'Fornitura e posa di serramenti'],
    ['Solo nolo ponteggio', 'Montaggio e smontaggio di ponteggio'],
    ['Realizzazione tramezzi in laterizio', 'Demolizione tramezzi in laterizio'],
    ['Posa di tubazioni per impianto a pavimento', 'Posa di pavimento'],
    ['Assistenza muraria per installazione porta', 'Posa di porta'],
    ['Posa di guaina impermeabile su pavimento', 'Posa di pavimento'],
    ['Fornitura e posa tramezzi in cartongesso', 'Fornitura e posa di controsoffitto in cartongesso'],
    ['Rasatura', 'Rasatura di intonaco a due mani'],
    ['Lavorazioni varie a corpo', 'Fornitura e posa di infissi'],
  ]) assert.deepEqual(confronta(a, b), [], a + ' / ' + b)
})

test('Il confronto tecnico protegge anche i candidati di codice uguale con caratteristiche discordanti', () => {
  for (const [a, b] of [
    ['Massetto cementizio per pavimento', 'Pavimento interno cementizio'],
    ['Posa controparete con lana di vetro', 'Posa di controparete con lana di roccia'],
    ['Fornitura e posa di tramezzi in cartongesso a doppia lastra', 'Fornitura e posa di tramezzi in cartongesso a singola lastra'],
    ['Tinteggiatura a una mano', 'Tinteggiatura con due mani'],
    ['Posa di cappotto EPS spessore 60 mm con rasatura 3 mm', 'Posa di cappotto EPS spessore 80 mm con rasatura 3 mm'],
    ['Posa di tubo in rame Ø 16 mm con isolamento 4 mm', 'Posa di tubo in rame Ø 20 mm con isolamento 4 mm'],
    ['Posa di tubazione multistrato', 'Posa di tubazione in rame'],
    ['Posa di pavimento 40x40 cm', 'Posa di pavimento 60x40 cm'],
    ['Posa di gres con collante', 'Posa di maiolica con collante'],
    ['Demolizione con trasporto compreso', 'Demolizione con trasporto escluso'],
    ['Intonaco civile con malta bastarda', 'Intonaco civile con malta premiscelata cementizia'],
    ['Massetto C 20/25', 'Massetto C16/20'],
    ['Punto di scarico acque nere', 'Punto di scarico acque bianche'],
    ['Eliminazione infissi', 'Fornitura di infissi'],
    ['Rasatura armata con rete', 'Rasatura senza rete'],
    ['Demolizione di muratura portante', 'Demolizione di muratura non portante'],
    ['Posa pavimento in porfido', 'Posa pavimento in gres'],
  ]) {
    for (const [x, y] of [[a, b], [b, a]]) {
      assert.deepEqual(confronta(x, y), [], x + ' / ' + y)
      assert.ok(incompatibilitaPrestazione(x, y), x + ' / ' + y)
    }
  }
  assert.equal(incompatibilitaPrestazione('Posa cappotto EPS spessore 60 mm', 'Posa cappotto EPS sp. cm 6'), null)
})

test('Indice isolato, nessuna conversione di U.M., nessun risultato con dati vuoti o prezzi non validi', () => {
  const d = 'Posa di battiscopa'
  const q = Object.freeze(richiesta('Sola posa zoccolino', 'ml'))
  const a = Object.freeze(voce(d, 18, 'm'))
  const b = Object.freeze(voce(d, 13, 'mt'))
  const altre = ['mq', 'm3', 'h', 'cad', 'm²/cm', '', null].map(u => voce(d, 17, u))
  const prezzi = [0, -1, NaN, Infinity].map(p => voce(d, p, 'm'))
  const listino = Object.freeze([...altre, ...prezzi, a, b, a])
  const cerca = creaRicercaEdile(listino)
  const esiti = cerca(q)
  assert.equal(esiti.length, 2)
  assert.deepEqual(esiti, creaRicercaEdile([...listino].reverse())(q))
  assert.equal(creaRicercaEdile([b])(q)[0].item, b)
  assert.deepEqual(cerca({ ...q, unitaMisura: '' }), [])
  assert.deepEqual(cerca({ ...q, descrizione: '' }), [])
  assert.deepEqual(cerca(q), esiti)
  const molte = Array.from({ length: 10 }, (_, i) => voce(d, i + 10, 'm', 'Q' + i))
  assert.equal(creaRicercaEdile(molte)(q).length, 5)
})
