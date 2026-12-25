/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const { jsPDF } = require('jspdf')
/* eslint-enable @typescript-eslint/no-require-imports */

function modulo(nome, cartella = __dirname) {
  const file = path.resolve(cartella, nome + '.ts')
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports = {}
  new Function('exports', 'require', outputText)(exports, p => modulo(p, path.dirname(file)))
  return exports
}

const { parsePreventivoItems } = modulo('preventivo-items')
const leggi = testo => parsePreventivoItems(testo, Number, true)

test('Offerta ARTECNA continua con intestazioni e 19 voci, con e senza simboli euro', () => {
  const prova = modulo('total-extractor-smoke-test').runArtecnaPdfRegressionTest()
  assert.deepEqual(prova, { success: true, rows: 19, total: 28405.4 })
})

test('Un PDF in memoria a due pagine conserva pagina, numero e celle distinte', async () => {
  const doc = new jsPDF()
  doc.setFontSize(10)
  doc.text('Computo metrico', 10, 8)
  doc.text('N Descrizione UM Quantità Prezzo Totale', 10, 13)
  doc.text('1 Pittura interni mq 10 20 200', 10, 18)
  doc.text('3 Sostituzione porte cad 2 300 600', 10, 23)
  doc.text('A RIPORTARE 800,00', 10, 28)
  doc.addPage()
  doc.text('N Descrizione UM Quantità Prezzo Totale', 10, 13)
  doc.text('7 Posa mensole', 10, 30)
  doc.text('cad', 90, 30)
  doc.text('10', 110, 30)
  doc.text('18,00', 130, 30)
  doc.text('180,00', 150, 30)
  doc.text('TOTALE LAVORI 980,00', 10, 36)
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const pdf = await getDocument({ data: doc.output('arraybuffer'), verbosity: 0 }).promise
  const pagine = []
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      const { items } = await (await pdf.getPage(n)).getTextContent()
      pagine.push(items.map(i => 'str' in i ? i.str + (i.hasEOL ? '\n' : ' ') : '').join(''))
    }
  } finally {
    await pdf.destroy()
  }
  const voci = leggi(pagine.join('\f'))
  assert.deepEqual(voci.map(v => [v.contestoTecnicoDocumento.paginaPdf, v.contestoTecnicoDocumento.numeroVoce,
    v.descrizione, v.quantita, v.prezzo, v.totale]), [
    ['1', '1', 'Pittura interni', 10, 20, 200],
    ['1', '3', 'Sostituzione porte', 2, 300, 600],
    ['2', '7', 'Posa mensole', 10, 18, 180],
  ])
  assert.match(voci[2].testoOrigine, /Posa mensole cad 10 18,00 180,00/)
})

test('Salti di numerazione con e senza prezzi, anche quando il testo arriva continuo', () => {
  for (const separatore of [' ', '\n']) {
    const voci = leggi(['1 Posa mq 10 € 20,00 € 200,00', '3 Demolizione mc 1,50', '11 Porte cad 2'].join(separatore))
    assert.deepEqual(voci.map(v => [v.contestoTecnicoDocumento.numeroVoce, v.quantita, v.prezzo, v.totale]), [
      ['1', 10, 20, 200], ['3', 1.5, undefined, undefined], ['11', 2, undefined, undefined],
    ])
  }
})

test('SOMMANO chiude la descrizione su più righe e le misure non diventano quantità o altre voci', () => {
  const voci = leggi([
    '1 / 1', 'SIC24_2.1 Fornitura ed applicazione spessore cm 2', 'su supporto in calcestruzzo',
    'Parete A 2,00 3,00 6,00', '2 x 3', 'SOMMANO mq 12,00', '€ 11,00', '€ 132,00',
    '3 Ripresa telo m² 1,00 10,00 € 10,00 €', 'SOMMANO m² 1,00 10,00 € 10,00 €',
  ].join('\n'))
  assert.equal(voci.length, 2)
  assert.equal(voci[0].descrizione, 'Fornitura ed applicazione spessore cm 2 su supporto in calcestruzzo')
  assert.equal(voci[0].codice, 'SIC24_2.1')
  assert.match(voci[0].contestoTecnicoDocumento.ubicazioneDimensioni, /Parete A/)
  assert.equal(voci[0].quantita, 12)
  assert.equal(voci[0].totale, 132)
  assert.equal(voci[1].totale, 10)
})

test('Quantità senza prezzi, descrizioni senza numero, metri quadri e cubi, storni e zeri', () => {
  const voci = leggi([
    'Descrizione UM Quantità', 'Pittura in 2 mani mq 1.234,56', 'Isolamento sp. 6 cm m² 20',
    'Riduzione volume m³ -1,2', 'Rubinetto cad 0', 'TOTALE LAVORI 1.255,56',
  ].join('\n'))
  assert.deepEqual(voci.map(v => [v.descrizione, v.quantita]), [
    ['Pittura in 2 mani', 1234.56], ['Isolamento sp. 6 cm', 20], ['Riduzione volume', -1.2], ['Rubinetto', 0],
  ])
  assert.ok(voci.every(v => v.prezzo === undefined && v.totale === undefined))
})

test('Celle vuote, importi in euro e placeholder conservano la voce da verificare', () => {
  for (const riga of ['1 Posa | mq || 20,00 | 200,00', '1 Posa mq € 20,00 € 200,00',
    '1 Posa mq 20,00 € 200,00 €', '1 Posa mq N.D. € 20,00 € 200,00']) {
    const [voce] = leggi(riga)
    assert.equal(voce.quantita, undefined)
    assert.ok(voce.contestoTecnicoDocumento.avvisoQuantita)
    assert.equal(voce.prezzo, 20)
    assert.equal(voce.contestoTecnicoDocumento.totaleDocumento, 200)
  }
  assert.ok(leggi('1 Posa mq')[0].contestoTecnicoDocumento.avvisoQuantita)
})

test('Prodotti e separatori ambigui conservano l’originale e richiedono conferma', () => {
  const [a, b, c] = leggi('1 Posa mq 2 × 3,5 10 70\n3 Taglio m 1.234\n5 Telo mq 7,5 10 70')
  assert.equal(a.quantita, 7)
  assert.equal(a.contestoTecnicoDocumento.quantitaOriginale, '2 × 3,5')
  assert.ok(a.contestoTecnicoDocumento.avvisoQuantita)
  assert.equal(b.contestoTecnicoDocumento.quantitaOriginale, '1.234')
  assert.ok(b.contestoTecnicoDocumento.avvisoQuantita)
  assert.equal(c.importoCoerente, false)
  assert.equal(c.contestoTecnicoDocumento.totaleDocumento, 70)
})

test('Le singole celle su righe diverse non assorbono il numero della voce successiva', () => {
  const voci = leggi('1\nPosa\nmq\n10\n3\nPorte\ncad\n2\n50\n100')
  assert.deepEqual(voci.map(v => [v.descrizione, v.quantita, v.prezzo, v.totale]), [
    ['Posa', 10, undefined, undefined], ['Porte', 2, 50, 100],
  ])
})

test('Unità c.u. e c.u nelle tabelle e nel testo continuo, espressioni non supportate da verificare', () => {
  const voci = leggi('1 Presa c.u. 2 12 24 3 Lampada c.u 3 10 30\n7 | Telaio | c.u. | 3+4 | 20 | 140')
  assert.deepEqual(voci.map(v => [v.unita, v.quantita, v.totale]), [
    ['c.u.', 2, 24], ['c.u', 3, 30], ['c.u.', undefined, 140],
  ])
  assert.ok(voci[2].contestoTecnicoDocumento.avvisoQuantita)
  assert.equal(voci[2].contestoTecnicoDocumento.quantitaOriginale, '3+4')
})

test('Le quantità parziali seguite da SOMMANO rimangono nel dettaglio delle misure', () => {
  const voci = leggi('1 Tinteggiatura\nParete A mq 7,30\nA detrarre porta mq -1,30\nSOMMANO... mq 6 12 72')
  assert.equal(voci.length, 1)
  assert.equal(voci[0].quantita, 6)
  assert.equal(voci[0].totale, 72)
  assert.match(voci[0].contestoTecnicoDocumento.ubicazioneDimensioni, /Parete A.*porta/)
})

test('Nessuna quantità o prezzo inventato se una colonna è vuota nel testo continuo', () => {
  const [v] = leggi('Descrizione UM Quantità Prezzo Totale\n1 Posa mq 20 200')
  assert.equal(v.quantita, undefined)
  assert.equal(v.prezzo, undefined)
  assert.match(v.contestoTecnicoDocumento.avvisoQuantita, /Colonna mancante/)
  assert.match(v.testoOrigine, /20 200/)
})

test('Le celle con separatori conservano anche unità personalizzate o da completare', () => {
  const righe = leggi('1 | Tubazione | | 10 | 20 | 200\nFornitura | sacchi | 4 | 5 | 20')
  assert.deepEqual(righe.map(r => [r.descrizione, r.unita, r.quantita, r.prezzo, r.totale]),
    [['Tubazione', '', 10, 20, 200], ['Fornitura', 'sacchi', 4, 5, 20]])
})
