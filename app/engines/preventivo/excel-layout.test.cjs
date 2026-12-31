/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
const path = require('node:path')
const ExcelJS = require('exceljs')
const JSZip = require('jszip')
const { SSF } = require('xlsx')
/* eslint-enable @typescript-eslint/no-require-imports */

function modulo(file) {
  const api = {}
  const { outputText } = ts.transpileModule(fs.readFileSync(path.join(__dirname, file + '.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  new Function('exports', 'require', outputText)(api, modulo)
  return api
}
const { centesimiVariante, compilaVociExcelPreventivo, totaleVociExcel } = modulo('excel-layout')
const artecna = { originale: true, modello: null }
const modello = fs.readFileSync(path.join(__dirname, '../../../public/templates/preventivo-template.xlsx'))
const voci = n => Array.from({ length: n }, (_, i) => ({
  descrizione: 'Lavorazione ' + (i + 1), quantita: 2, prezzo_unitario: 50, unita_misura: 'mq',
}))

async function esportaERileggi(righe, integrativo = false, rapido = false) {
  const origine = new ExcelJS.Workbook()
  await origine.xlsx.load(modello)
  const foglio = origine.getWorksheet(1)
  foglio.getCell('B10').value = 'Cliente di prova'
  foglio.getCell('A15').value = 'Descrizione di prova'
  compilaVociExcelPreventivo(foglio, righe, integrativo, rapido, artecna)
  const risultato = new ExcelJS.Workbook()
  await risultato.xlsx.load(await origine.xlsx.writeBuffer())
  return risultato.getWorksheet(1)
}

for (const n of [1, 24, 25, 26, 27, 31, 32, 39, 50, 100, 1000]) {
  test(`Modello ARTECNA con ${n} ${n === 1 ? 'voce' : 'voci'}, riepilogo, condizioni e area di stampa`, async () => {
    const ws = await esportaERileggi(voci(n))
    const r = 48 + Math.max(0, n - 24)
    assert.equal(ws.getCell('A1').text, 'ARTECNA - OFFERTA TECNICO ECONOMICA')
    assert.equal(ws.getCell('A4').text, 'ARTECNA - Impresa Edile')
    assert.equal(ws.getImages().length, 0)
    assert.equal(ws.getCell('B10').value, 'Cliente di prova')
    assert.equal(ws.getCell('F18').master.value, 'Descrizione di prova')
    for (let i = 1; i <= n; i++) {
      const row = ws.getRow(21 + i)
      assert.ok(!row.hidden)
      assert.equal(row.getCell('A').value, i)
      assert.equal(row.getCell('B').value, 'Lavorazione ' + i)
      assert.equal(row.getCell('B').alignment.wrapText, true)
      assert.equal(row.getCell('C').value, 'mq')
      assert.equal(row.getCell('D').value, 2)
      assert.equal(row.getCell('E').value, 50)
      assert.deepEqual(row.getCell('F').value, { formula: `D${21 + i}*E${21 + i}`, result: 100 })
    }
    for (let i = 22 + n; i <= 45; i++) assert.equal(ws.getRow(i).hidden, true)
    assert.equal(ws.getCell('E' + r).master.value, 'TOTALE OFFERTA IVA ESCLUSA')
    assert.deepEqual(ws.getCell('F' + r).value, { formula: `ROUND(SUM(F22:F${21 + n}),2)`, result: 100 * n })
    assert.equal(ws.getCell('F' + r).font.bold, true)
    assert.equal(ws.getCell('F' + (r + 4)).master.value, 'Cronoprogramma lavori')
    assert.match(ws.getCell('F' + (r + 5)).master.value, /^Durata stimata/)
    assert.equal(ws.getCell('F' + (r + 10)).master.value, 'Schema pagamenti')
    assert.deepEqual(ws.getCell('F' + (r + 11)).value, { formula: `ROUND(F${r}*0.30,2)`, result: 30 * n })
    assert.deepEqual(ws.getCell('F' + (r + 12)).value, { formula: `ROUND(F${r}*0.65,2)`, result: 65 * n })
    assert.deepEqual(ws.getCell('F' + (r + 13)).value, { formula: `ROUND(F${r}-F${r+11}-F${r+12},2)`, result: 5 * n })
    assert.equal(ws.getCell('F' + (r + 16)).master.value, 'Garanzia')
    assert.match(ws.getCell('F' + (r + 17)).master.value, /^ARTECNA garantisce/)
    assert.equal(ws.pageSetup.printArea, `A1:F${r + 17}`)
    assert.equal(ws.pageSetup.fitToWidth, 1)
    assert.equal(ws.pageSetup.fitToHeight, 0)
  })
}

test('Importi frazionari, centesimi di arrotondamento e somma delle rate', async () => {
  const righe = voci(2).map(v => ({ ...v, quantita: 1, prezzo_unitario: 50.025 }))
  assert.equal(totaleVociExcel(righe), 100.05)
  const ws = await esportaERileggi(righe)
  assert.equal(SSF.format(ws.getCell('E22').numFmt, 50.025), '50.025 €')
  assert.equal(ws.getCell('F22').result, 50.025)
  assert.equal(ws.getCell('F48').result, 100.05)
  const rate = [59, 60, 61].map(n => Math.round(ws.getCell('F' + n).result * 100))
  assert.deepEqual(rate, [3002, 6503, 500])
  assert.equal(rate.reduce((somma, rata) => somma + rata, 0), 10005)
})

test('Integrativo, importi negativi arrotondati per riga e nessuna rata ordinaria', async () => {
  const righe = voci(39).map(v => ({ ...v, operazione: 'riduzione',
    riferimento_preventivo_lavorazione_id: '13', quantita: -1, prezzo_unitario: 1.005 }))
  assert.equal(totaleVociExcel(righe, true), -39.39)
  const ws = await esportaERileggi(righe, true)
  assert.equal(ws.getCell('B60').value, '[riduzione] Rif. contratto #13 Lavorazione 39')
  assert.deepEqual(ws.getCell('F60').value, { formula: 'ROUND(D60*E60,2)', result: -1.01 })
  assert.equal(ws.getCell('F63').result, -39.39)
  assert.match(ws.getCell('A68').value, /^Durata da definire/)
  assert.match(ws.getCell('A74').value, /da definire/)
  for (const n of [74, 75, 76]) assert.equal(ws.getCell('F' + n).value, null)
  assert.equal(ws.getCell('A80').value, 'Garanzia: da definire.')
})

test('Integrativo, arrotondamento numeric sul prodotto esatto fino a 6 decimali per fattore', async () => {
  const q = 100.000103, p = 113.592233
  assert.equal(centesimiVariante(q, p), 1135923) // prodotto 11359,234999999999
  assert.equal(centesimiVariante(-q, p), -1135923)
  assert.equal(centesimiVariante(q, 113.592234), 1135924)
  assert.equal(centesimiVariante(0.000001, 5000), 1)
  assert.equal(centesimiVariante(-0.000001, 5000), -1)
  assert.equal(centesimiVariante(-0.000001, 4999.999999), 0)
  assert.equal(centesimiVariante(0.0000001, 1), NaN)
  assert.equal(centesimiVariante(1, Infinity), NaN)
  assert.equal(centesimiVariante(1e12, 1e12), NaN)
  const righe = voci(2).map(v => ({ ...v, quantita: q, prezzo_unitario: p }))
  assert.equal(totaleVociExcel(righe, true), 22718.46)
  assert.equal(totaleVociExcel(righe, false), 22718.47)
  const ws = await esportaERileggi(righe, true)
  assert.equal(ws.getCell('F22').result, 11359.23)
  assert.equal(ws.getCell('F48').result, 22718.46)
  // Prova anche la formula attiva, oltre ai valori memorizzati nel file.
  const formula = ws.getCell('F22').formula
  assert.match(formula, /MOD\(/)
  const calcola = new Function('D22', 'E22', 'SIGN', 'INT', 'MOD', 'ROUND', 'ABS', 'return ' + formula)
  for (const [a, b] of [[q, p], [-q, p], [q, 113.592234], [0.000001, 5000], [999999999.999999, 0.000012],
    [714281.121211, 1214.191923], [9.539185, 71.011125]]) {
    assert.equal(calcola(a,b,Math.sign,Math.floor,(x,y) => x % y,Math.round,Math.abs), centesimiVariante(a,b) / 100)
  }
})

test('Rapido conserva i campi vuoti delle condizioni del modello', async () => {
  const ws = await esportaERileggi(voci(27), false, true)
  assert.equal(ws.getCell('F51').result, 2700)
  for (const n of [56, 62, 63, 64, 66, 68]) assert.equal(ws.getCell('A' + n).value, null)
})

test('Niente export senza voci o con un importo non numerico', async () => {
  await assert.rejects(esportaERileggi([]), /Nessuna voce/)
  await assert.rejects(esportaERileggi([{ quantita: '2 x 3', prezzo_unitario: 50 }]), /non valido/)
})

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAABCAIAAAB2XpiaAAAAC0lEQVR4nGNgQAIAAA0AATBGj/4AAAAASUVORK5CYII='
const profilo = { ...modulo('../../modello/tipi').vuoto, nome: 'Edil & Finiture', piva: '01234567890',
  indirizzo: 'Via delle Prove 1', telefono: '123', email: 'info@example.com', png }

async function altroModello(azienda, integrativo = false, rapido = false, originale = false) {
  const libro = new ExcelJS.Workbook()
  await libro.xlsx.load(originale ? modello :
    fs.readFileSync(path.join(__dirname, '../../../public/templates/preventivo-neutro.xlsx')))
  const foglio = libro.getWorksheet(1)
  foglio.getCell('B10').value = 'Cliente di prova'
  compilaVociExcelPreventivo(foglio, voci(31), integrativo, rapido, azienda)
  const buffer = await libro.xlsx.writeBuffer()
  const zip = await JSZip.loadAsync(buffer)
  for (const voce of zip.file(/\.xml$/)) {
    assert.doesNotMatch(await voce.async('string'), /ARTECNA|Bandiera|06218050877|3495268537/i, voce.name)
  }
  const copia = new ExcelJS.Workbook()
  await copia.xlsx.load(buffer)
  const ws = copia.getWorksheet(1)
  assert.equal(ws.getCell('B10').text, 'Cliente di prova')
  assert.equal(ws.getCell('F55').result, 3100)
  assert.equal(ws.pageSetup.printArea, 'A1:F72')
  return ws
}

test('Modello di altra impresa, logo incorporato, recapiti, garanzia e pagamenti', async () => {
  for (const originale of [false, true]) {
    const ws = await altroModello({ originale: false, modello: profilo }, false, false, originale)
    assert.equal(ws.getCell('C4').text, profilo.nome)
    assert.equal(ws.getCell('C5').text, profilo.indirizzo)
    assert.equal(ws.getCell('C6').text, 'P. IVA ' + profilo.piva)
    assert.match(ws.getCell('C7').text, /Tel\. 123 · info@example.com/)
    assert.equal(ws.getImages().length, 1)
    const immagine = ws.getImages()[0]
    assert.equal(ws.workbook.getImage(+immagine.imageId).buffer.toString('base64'), png.split(',')[1])
    assert.equal(immagine.range.tl.row, 3)
    assert.equal(immagine.range.tl.col, 1)
    assert.equal(ws.getCell('F66').result, 930)
    assert.match(ws.getCell('A72').text, /^Edil & Finiture garantisce/)
  }
})

test('Senza modello nessun dato ereditato, nessun logo, anche con foglio preesistente', async () => {
  const ws = await altroModello(undefined, false, false, true)
  assert.equal(ws.getImages().length, 0)
  assert.match(ws.getCell('A72').text, /^L’impresa garantisce/)
  for (const r of [4,5,6,7]) assert.equal(ws.getCell('A' + r).text, '')
})

test('Percorsi rapido e integrativo, logo disattivato, celle testuali e condizioni originali', async () => {
  for (const rapido of [false, true]) {
    const ws = await altroModello({ originale: false, modello: { ...profilo, usaLogo: false, nome: '=2+2' } }, !rapido, rapido)
    assert.equal(ws.getImages().length, 0)
    assert.equal(ws.getCell('A4').text, '=2+2')
    assert.equal(ws.getCell('A4').formula, undefined)
    assert.equal(ws.getCell('A72').value, rapido ? null : 'Garanzia: da definire.')
  }
})
