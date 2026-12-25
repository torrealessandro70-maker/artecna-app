/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const XLSX = require('xlsx')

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

const { parseExcelDocument } = modulo('excel')
const { parsePreventivoItems } = modulo('../document-intelligence/preventivo-items')
const { creaVoceAnalizzataExcel } = modulo('voci-analizzate')
const { createPreventivoRevisionFromDocument: prepara } = modulo('../preventivo/document-adapter')
const { preparaInputStimeDocumento, validaInputStimeDocumento } = modulo('../price-resolution/stima-documento-ai')
const { confermaMisura, controlloRichiesto, fogliRipetuti, origineComputo, quantitaInserita, sommaComputo, totaleFogliComputo } = modulo('controllo-computo')

const file = (fogli) => {
  const wb = XLSX.utils.book_new()
  for (const [nome, rows] of Object.entries(fogli)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), nome)
  return new File([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })], 'Computo.xlsx')
}
const colonne = ['Tariffa', 'Descrizione lavori', 'U.M.', 'Quantità', 'Prezzo unitario', 'Importo']
const analizza = rows => rows.filter(r => r.rowType === 'voce').map(r => creaVoceAnalizzataExcel(r))

test('Due fogli distinti, una voce con SOMMANO ripetuto e una voce da 50 euro', async () => {
  const x = file({
    Opere: [colonne, ['A', 'Posa', 'mq', 10, 20, 200], ['', 'SOMMANO', 'mq', 10, 20, 200]],
    Finiture: [colonne, ['B', 'Pittura', 'mq', 5, 10, 50]],
  })
  for (const [fogli, totale] of [[['Opere'], 200], [['Finiture'], 50], [['Opere', 'Finiture'], 250]]) {
    const { rows } = await parseExcelDocument(x, fogli)
    const voci = analizza(rows)
    assert.equal(voci.length, fogli.length)
    assert.equal(sommaComputo(voci), totale)
    assert.equal(totaleFogliComputo(rows, fogli, () => null), totale)
    assert.equal(prepara({ voci }).totals.imponibile, totale)
    assert.deepEqual(fogliRipetuti(rows), [])
  }
})

test('Un computo e la sua base prezzi duplicata restano distinguibili', async () => {
  const riga = ['A', 'Porta', 'c.u.', 2]
  const x = file({
    Computo: [colonne, riga],
    Base: [['Tariffa', 'Descrizione sintetica', 'U.M.', 'Quantità', 'Prezzo unitario €', 'Totale €'], [...riga, 200, 400]],
  })
  const { rows } = await parseExcelDocument(x, ['Computo', 'Base'])
  assert.match(fogliRipetuti(rows).join(' '), /Computo.*Base/)
  assert.equal(analizza(rows).length, 2)
  assert.equal(totaleFogliComputo(rows, ['Computo', 'Base'], () => null), null)
})

test('Prodotto di misure e quantità mancante restano da confermare e non diventano 23 o 1', async () => {
  const { rows } = await parseExcelDocument(file({ Opere: [
    colonne, ['A', 'Pittura', 'mq', '2 x 3', 10], ['B', 'Posa', 'mq', '', 20, 200],
  ] }))
  const voci = analizza(rows)
  assert.deepEqual(voci.map(controlloRichiesto), [true, true])
  assert.equal(totaleFogliComputo(rows, ['Opere'], () => 260), null)
  const prima = prepara({ voci })
  assert.equal(prima.voci[1].quantita, 0)
  assert.ok(prima.issues.some(i => i.title === 'Quantità da verificare'))
  const verificate = [confermaMisura(voci[0], 6, 'mq'), confermaMisura(voci[1], 10, 'm²')]
  assert.ok(!verificate.some(controlloRichiesto))
  const dopo = prepara({ voci: verificate })
  assert.equal(dopo.totals.imponibile, 260)
  assert.equal(dopo.voci[0].contestoTecnicoDocumento.quantitaOriginale, '2 x 3')
  assert.equal(origineComputo(dopo.voci[1].contestoTecnicoDocumento), 'Foglio «Opere» · Riga 3')
  assert.equal(dopo.voci[1].unitaMisura, 'm²')
  assert.equal(voci[1].quantita, undefined)
})

test('Il PDF conserva mq, cad, numerazione discontinua, pagina e quantità senza prezzo in bozza', () => {
  const voci = parsePreventivoItems('1 Pareti mq 10 20 200\f3 Porte cad 2', Number, true)
  const bozza = prepara({ voci })
  assert.deepEqual(bozza.voci.map(v => [v.quantita, v.unitaMisura, v.prezzoUnitario]), [[10, 'mq', 20], [2, 'cad', 0]])
  assert.equal(origineComputo(bozza.voci[1].contestoTecnicoDocumento), 'Pagina 2 · Voce 3')
  assert.equal(bozza.totals.imponibile, 200)
  assert.equal(bozza.voci[1].testoOrigine, '3 Porte cad 2')
})

test('Dati di controllo conservati in bozza e separati dal contratto delle stime', () => {
  const riga = { descrizione: 'Rivestimento di pavimenti', unita_misura: 'mq', quantita: 10, prezzo_unitario: 0,
    bozzaDocumento: true, priceResolution: { strategy: 'no_match', matched: false },
    contestoTecnicoDocumento: { foglioExcel: 'Opere', rigaExcel: '7', quantitaConfermata: true, totaleDocumento: 30,
      numeroVoce: '4', paginaPdf: '5', ubicazioneDimensioni: '2 x 5' } }
  const input = preparaInputStimeDocumento([riga], [])
  assert.deepEqual(input.righe[0].contesto_tecnico, { numeroVoce: '4', paginaPdf: '5', ubicazioneDimensioni: '2 x 5' })
  assert.doesNotThrow(() => validaInputStimeDocumento(JSON.parse(JSON.stringify(input))))
})

test('Il controllo conserva l’importo originale, ricalcola con la quantità confermata e distingue zero da vuoto', () => {
  const v = { descrizione: 'Posa', unita: 'mq', quantita: 2, prezzo: 20, totale: 200 }
  assert.ok(controlloRichiesto(v))
  const corretta = confermaMisura(v, 5, 'mq')
  assert.equal(corretta.totale, 100)
  assert.equal(confermaMisura(corretta, 7, 'mq').contestoTecnicoDocumento.totaleDocumento, 200)
  for (const testo of ['0', '-2,5']) {
    const q = quantitaInserita(testo)
    assert.ok(controlloRichiesto({ ...v, quantita: q }))
    assert.equal(controlloRichiesto(confermaMisura(v, q, 'mq')), false)
  }
  for (const testo of ['', ' ', '2 x 3', '2abc', '1e100', 'Infinity', '1.2.3']) assert.equal(quantitaInserita(testo), undefined)
  assert.throws(() => confermaMisura(v, Infinity, 'mq'))
  assert.throws(() => confermaMisura(v, 3, '  '))
})
