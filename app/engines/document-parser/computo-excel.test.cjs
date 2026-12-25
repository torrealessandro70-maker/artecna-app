/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const ExcelJS = require('exceljs')

function modulo(nome) {
  const exports = {}
  const source = fs.readFileSync(path.join(__dirname, nome + '.ts'), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const log = { group() {}, log() {}, table() {}, groupEnd() {} }
  new Function('exports', 'require', 'console', outputText)(exports,
    id => id.startsWith('.') ? modulo(id) : require(id), log)
  return exports
}

/* eslint-enable @typescript-eslint/no-require-imports */
const { parseExcelDocument, elencoFogliExcel } = modulo('excel')
const { numeroComputo, leggiQuantitaComputo } = modulo('numeri-computo')
const intestazione = ['N°', 'Tariffa', 'Designazione dei lavori', 'Unità di misura', 'Q.tà', 'Prezzo unit.', 'Importo totale', 'Tipo']
const file = async wb => new File([await wb.xlsx.writeBuffer()], 'Computo.xlsx')
const leggi = async righe => {
  const wb = new ExcelJS.Workbook()
  wb.addWorksheet('Opere').addRows([intestazione, ...righe])
  return parseExcelDocument(await file(wb))
}
const voci = rows => rows.filter(r => r.rowType === 'voce')

test('Riconosce numeri con segno e separatori italiani o inglesi senza unire cifre isolate', () => {
  assert.deepEqual(['1.234,56 €', '€ 1,234.56', '1 234,56', '0,333', '0.333', '−2,5', 0].map(numeroComputo),
    [1234.56, 1234.56, 1234.56, 0.333, 0.333, -2.5, 0])
  for (const x of ['2 x 3', '2 3', '2/3', '1,2,3', '=2*3', NaN, Infinity, '3 m²', '']) {
    assert.equal(numeroComputo(x), undefined)
  }
  assert.ok(leggiQuantitaComputo('1.234').avvisoQuantita)
  assert.equal(leggiQuantitaComputo('2,5 × 3 * 2').quantita, 15)
})

test('Un solo importo per titolo, misure e SOMMANO. Righe di pagamento e subtotali escluse', async () => {
  const { rows, warnings } = await leggi([
    [1, 'SIC24_2.1', 'Demolizione pareti'],
    ['', '', 'Bagno', '', '7,3', '', '', 'MISURA'],
    ['', '', 'A detrarre porta', '', '-1,3'],
    ['', '', 'SOMMANO mq', '', 6, 12, 72],
    ['', 'SUBTOTALE', 'Lavori', '', 6, 12, 72],
    ['', '', 'A riportare', '', '', '', 72],
    intestazione,
    [2, 'SIC24_2.1', 'Demolizione pareti', 'mq', 3, 10, 30],
    ['', '', 'TOTALE LAVORI', '', '', '', 102],
    ['', '', 'Acconto 30%', '', 1, 30.6, 30.6],
    ['', '', 'Saldo', '', 1, 71.4, 71.4],
    ['', '', 'Imposta', '', 1, 10, 10, 'SOMMANO'],
  ])
  assert.deepEqual(warnings, [])
  assert.deepEqual(rows.map(r => r.rowType),
    ['voce', 'misura', 'misura', 'sommano', 'altro', 'altro', 'altro', 'voce', 'altro', 'altro', 'altro', 'sommano'])
  assert.deepEqual(voci(rows).map(r => [r.codice, r.descrizione, r.unitaMisura, r.quantita, r.prezzoUnitario, r.totale]),
    [['SIC24_2.1', 'Demolizione pareti', 'mq', 6, 12, 72], ['SIC24_2.1', 'Demolizione pareti', 'mq', 3, 10, 30]])
  const c = rows[0].contestoTecnicoDocumento
  assert.match(c.ubicazioneDimensioni, /Bagno.*\nA detrarre porta.*\n.*SOMMANO/)
  assert.equal(c.avvisoQuantita, undefined)
  assert.equal(c.numeroVoce, '1')
  assert.equal(c.totaleDocumento, 72)
})

test('Conserva i dati originali accanto a quantità dubbie senza introdurre valori predefiniti', async () => {
  const { rows } = await leggi([
    [1, '', 'Piastrelle', 'mq', '2 x 3', 10, 60],
    [2, '', 'Taglio', 'ml', '3+4', 9, 63],
    [3, '', 'Fornitura', 'kg', '', 15, 30],
    [4, '', 'Controllo', 'h', 0, 25, 0],
    [5, '', 'Storno', 'mq', -1.25, 100, -125],
    [6, '', 'Muratura', 'mc', 10, 100, 1200],
  ])
  assert.deepEqual(voci(rows).map(r => r.quantita), [6, undefined, undefined, 0, -1.25, 10])
  const c = rows.map(r => r.contestoTecnicoDocumento)
  assert.equal(c[0].quantitaOriginale, '2 x 3')
  assert.match(c[0].avvisoQuantita, /prodotto/)
  assert.equal(c[1].quantitaOriginale, '3+4')
  assert.ok(c[1].avvisoQuantita)
  assert.ok(c[2].avvisoQuantita)
  assert.equal(c[3].totaleDocumento, 0)
  assert.equal(c[4].avvisoQuantita, undefined)
  assert.equal(c[5].totaleDocumento, 1200)
  assert.match(c[5].avvisoQuantita, /non coincide/)
})

test('Legge solo i risultati memorizzati delle formule, conservando zero e precisione', async () => {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Misure')
  ws.addRows([intestazione,
    [1, '', 'Risultato memorizzato', 'mq', { formula: 'A2+2.456', result: 3.456 }, 1.125],
    [2, '', 'Zero memorizzato', 'mq', { formula: 'A3-A3', result: 0 }, 2],
    [3, '', 'Formula senza risultato', 'mq', { formula: 'A4*2' }, 3],
    [4, '', 'Formula in errore', 'mq', { formula: '1/0', result: { error: '#DIV/0!' } }, 4],
  ])
  ws.getCell('E2').numFmt = '0.0'
  const { rows } = await parseExcelDocument(await file(wb))
  assert.deepEqual(voci(rows).map(r => r.quantita), [3.456, 0, undefined, undefined])
  assert.equal(rows[2].contestoTecnicoDocumento.quantitaOriginale, '=A4*2')
  assert.ok(rows[2].contestoTecnicoDocumento.avvisoQuantita)
  assert.ok(rows[3].contestoTecnicoDocumento.avvisoQuantita)
})

test('La selezione fogli è esplicita, le righe Excel assolute e gli indici del listino relativi', async () => {
  const wb = new ExcelJS.Workbook()
  for (const [i, nome] of ['Piano terra', 'Piano 1'].entries()) {
    const ws = wb.addWorksheet(nome)
    ws.getRow(6).values = [null, ...intestazione]
    ws.getRow(8).values = [null, 1, 'A', 'Tinteggio', 'mq', 2 + i, 12]
  }
  const f = await file(wb)
  assert.deepEqual(await elencoFogliExcel(f), ['Piano terra', 'Piano 1'])
  const primo = await parseExcelDocument(f)
  assert.equal(primo.rows.length, 1)
  assert.match(primo.warnings.join(' '), /primo foglio/)
  const { rows, warnings } = await parseExcelDocument(f, ['Piano terra', 'Piano 1'])
  assert.deepEqual(warnings, [])
  assert.equal(new Set(rows.map(r => r.id)).size, 2)
  assert.deepEqual(rows.map(r => [r.rowIndex, r.contestoTecnicoDocumento.rigaExcel, r.contestoTecnicoDocumento.foglioExcel]),
    [[2, '8', 'Piano terra'], [2, '8', 'Piano 1']])
  assert.deepEqual((await parseExcelDocument(f, ['Piano 1'])).rows.map(r => r.quantita), [3])
  for (const scelta of [[], ['Piano 1', 'Piano 1'], ['Inesistente']]) {
    await assert.rejects(parseExcelDocument(f, scelta))
  }
})

test('Verifica differenze delle misure e segnala colonne quantità concorrenti', async () => {
  const { rows } = await leggi([
    [1, 'A', 'Demolizione'],
    ['', '', 'Zona 1', '', 3],
    ['', '', 'SOMMANO', 'mq', 5],
    [2, 'B', 'Pittura', 'mq', 10, 20, 200],
    ['', '', 'SOMMANO', 'mq', 15],
  ])
  assert.deepEqual(voci(rows).map(r => r.quantita), [5, 10])
  assert.match(rows[0].contestoTecnicoDocumento.avvisoQuantita, /misure/)
  const wb = new ExcelJS.Workbook()
  wb.addWorksheet('Opere').addRows([['Descrizione', 'Q.tà', 'Quantità'], ['Scavo', 5, 9]])
  const ambiguo = await parseExcelDocument(await file(wb))
  assert.equal(ambiguo.rows[0].quantita, undefined)
  assert.match(ambiguo.rows[0].contestoTecnicoDocumento.avvisoQuantita, /Più colonne/)
})

test('Intestazioni su due livelli, titolo di capitolo e pagamenti numerati', async () => {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Opere')
  ws.addRows([
    ['Num. Ord.\nTARIFFA', 'D E S I G N A Z I O N E  D E I  L A V O R I', 'UM', 'Quantità', 'I M P O R T I', ''],
    ['', '', '', '', 'Unitario', 'Totale'],
    ['1', 'Capitolo 1'],
    ['SIC24_01.1', 'Parete', 'mq', 2, 20, 40],
    ['', '1° SAL', '', 1, 25, 25],
    ['', '2ª rata', '', 1, 15, 15],
  ])
  ws.mergeCells('E1:F1')
  const { rows, warnings } = await parseExcelDocument(await file(wb))
  assert.deepEqual(warnings, [])
  assert.deepEqual(voci(rows).map(r => [r.codice, r.prezzoUnitario, r.totale]), [['SIC24_01.1', 20, 40]])
})
