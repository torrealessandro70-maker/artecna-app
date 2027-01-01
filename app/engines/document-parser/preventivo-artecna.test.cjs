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
const { compilaVociExcelPreventivo } = modulo('../preventivo/excel-layout')
const { parseExcelDocument } = modulo('excel')
const modello = path.join(__dirname, '../../../public/templates/preventivo-template.xlsx')
const leggi = async wb => parseExcelDocument(new File([await wb.xlsx.writeBuffer()], 'Prova.xlsx'))

for (const n of [1, 24, 26, 27, 39, 100]) {
  test(`Offerta da ${n * 100} euro riletta senza rate né perdita di lavorazioni`, async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.readFile(modello)
    const voci = Array.from({ length: n }, (_, i) => ({
      descrizione: 'Lavorazione ' + (i + 1), unita_misura: 'mq', quantita: 4, prezzo_unitario: 25,
    }))
    compilaVociExcelPreventivo(wb.getWorksheet(1), voci, false)
    const { rows, warnings } = await leggi(wb)
    assert.deepEqual(warnings, [])
    const lavori = rows.filter(r => r.rowType === 'voce')
    assert.deepEqual(lavori.map(r => r.descrizione), voci.map(v => v.descrizione))
    assert.equal(lavori.reduce((sum, r) => sum + r.totale, 0), n * 100)
    assert.equal(lavori.reduce((sum, r) => sum + r.quantita * r.prezzoUnitario, 0), n * 100)
    assert.equal(rows.at(-1).codice, 'TOTALE OFFERTA IVA ESCLUSA')
    assert.equal(rows.at(-1).totale, n * 100)
    assert.equal(rows.at(-1).rowType, 'altro')
  })
}

test('Conserva testo e precisione originali anche se il foglio mostra due decimali', async () => {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(modello)
  const ws = wb.getWorksheet(1)
  const voce = { descrizione: 'SIC24_97.12 | Demolizioni', unita_misura: 'mq', quantita: 3.456, prezzo_unitario: 12.345 }
  compilaVociExcelPreventivo(ws, [voce, voce], false)
  ws.getCell('E22').numFmt = '0.00'
  const { rows } = await leggi(wb)
  assert.equal(rows[0].descrizione, voce.descrizione)
  assert.equal(rows[0].unitaMisura, 'mq')
  assert.equal(rows[0].quantita, voce.quantita)
  assert.equal(rows[0].prezzoUnitario, voce.prezzo_unitario)
  assert.equal(rows[0].totale, voce.quantita * voce.prezzo_unitario)
  assert.equal(rows[2].totale, 85.33) // arrotondato dopo la somma
})

test('Un preventivo integrativo conserva quantità e importi con segno', async () => {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(modello)
  const voce = { operazione: 'riduzione', descrizione: 'Lavoro', unita_misura: 'mq', quantita: -3, prezzo_unitario: 12.345 }
  compilaVociExcelPreventivo(wb.getWorksheet(1), [voce, voce], true)
  const { rows } = await leggi(wb)
  assert.equal(rows[0].descrizione, '[riduzione] Lavoro')
  assert.equal(rows[0].quantita, -3)
  assert.equal(rows[0].totale, -37.04)
  assert.equal(rows.at(-1).totale, -74.08)
})

for (const titolo of ['Preventivo esterno', 'OFFERTA TECNICO ECONOMICA']) {
  test('Il totale intermedio di un foglio di terzi non tronca le voci successive · ' + titolo, async () => {
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('Preventivo')
    ws.getCell('A1').value = titolo
    ws.getRow(21).values = ['N', 'Voce di capitolato', 'UM', 'Quantità', 'Prezzo unitario', 'Importo']
    ws.getRow(22).values = [1, 'Parete', 'mq', 2, 10, 20]
    ws.getRow(23).values = ['TOTALE OFFERTA IVA ESCLUSA', '', '', '', '', 20]
    ws.getRow(24).values = [2, 'Soffitto', 'mq', 3, 10, 30]
    const { rows } = await leggi(wb)
    assert.deepEqual(rows.filter(r => r.rowType === 'voce').map(r => r.descrizione), ['Parete', 'Soffitto'])
  })
}

for (const originale of [true, false]) {
  test('Il modello ' + (originale ? 'originale' : 'neutro') + ' conserva SIC24 e si ferma prima dei pagamenti', async () => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.readFile(originale ? modello : path.join(path.dirname(modello), 'preventivo-neutro.xlsx'))
    const voce = { descrizione: 'SIC24_97.12 | Demolizioni', unita_misura: 'mq', quantita: 2, prezzo_unitario: 25 }
    compilaVociExcelPreventivo(wb.getWorksheet(1), [voce], false, false, { originale })
    const { rows } = await leggi(wb)
    assert.equal(rows[0].descrizione, voce.descrizione)
    assert.equal(rows.at(-1).codice, 'TOTALE OFFERTA IVA ESCLUSA')
    assert.equal(rows.at(-1).totale, 50)
    assert.equal(rows.length, 2)
  })
}

test('La testata personalizzata con più pagine conserva il totale senza le tre rate', async () => {
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(path.join(path.dirname(modello), 'preventivo-neutro.xlsx'))
  const foglio = wb.getWorksheet(1)
  const voci = Array.from({ length: 39 }, (_, i) => ({
    descrizione: 'Lavoro ' + (i + 1), unita_misura: 'mq', quantita: 2, prezzo_unitario: 25,
  }))
  const { vuoto, modelloValido } = modulo('../../modello/tipi')
  const profilo = { ...vuoto, usaLogo: false, nome: 'Impresa prova' }
  assert(modelloValido(profilo))
  compilaVociExcelPreventivo(foglio, voci, false, false, { originale: false, modello: profilo })
  assert.equal(foglio.getCell('A4').value, 'Impresa prova')
  const { rows } = await leggi(wb)
  assert.deepEqual(rows.filter(r => r.rowType === 'voce').map(r => r.descrizione), voci.map(v => v.descrizione))
  assert.equal(rows.at(-1).totale, 1950)
  assert.equal(rows.length, 40)
})
