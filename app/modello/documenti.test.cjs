/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const JSZip = require('jszip')
const { jsPDF } = require('jspdf')
const ExcelJS = require('exceljs')
require('../engines/preventivo-generation/supporto-tsx.cjs')
const { vuoto, neutra } = require('./tipi.ts')
const { testataPdf } = require('./documenti.ts')
const { documentoSalCliente } = require('../utils/stampaSalCliente.ts')
const { documentoAggiornamentiContrattuali, excelAggiornamentiContrattuali, preparaAggiornamentiContrattuali } = require('../utils/exportAggiornamentiContrattuali.ts')
const { stampaPiano, scaricaWord } = require('../engines/piani-sicurezza/esporta.ts')
const { leggiFonti } = require('../engines/piani-sicurezza/fonti.ts')

const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const originale = { originale: true, modello: null }
const modello = { ...vuoto, nome: 'Edil & <Test>', indirizzo: 'Via delle prove 12', piva: '00000000000', telefono: '12345', email: 'impresa@example.org', png }
const personalizzata = { originale: false, modello }
const soloTesto = { originale: false, modello: { ...modello, usaLogo: false } }
const sal = {
  cantiere: 'Cantiere di prova', preventivoContrattuale: { nome: 'Preventivo', importo: 2000 }, accontiRicevuti: 200,
  contratto: { incrementi: 0, riduzioni: 0, aggiornamenti: [] },
  righe: [{ descrizione: 'Lavori', importoContrattuale: 2000, percentuale: 50, importoMaturato: 1000 }],
}
const opzioni = { detrazioneAccontoPercentuale: 50, ivaPercentuale: 10 }
const aggiornamenti = preparaAggiornamentiContrattuali('Cantiere di prova', [
  { id: '1', descrizione: 'Nuovo', operazione: 'nuova', delta_contratto: 12.34, variante: { titolo: 'Lavori' } },
  { id: '2', descrizione: 'Riduzione', operazione: 'riduzione_residua', delta_contratto: -2.34, variante: { titolo: 'Rettifica' } },
], [], true)
const piano = { tipo: 'pos', cantiere: 'Prova', revisione: '01', sezioni: [{ titolo: 'Scheda', righe: [{ etichetta: 'Impresa', valore: 'Dato compilato a mano' }] }] }

test('Stampa SAL e aggiornamenti contrattuali conservano i calcoli e isolano le intestazioni', () => {
  const data = new Date('2026-01-01T12:00Z')
  const stampa = i => documentoSalCliente(sal, opzioni, data, i)
  assert.equal(stampa(originale), stampa())
  assert.match(stampa(originale), /<h1>ARTECNA<\/h1>/)
  for (const i of [personalizzata, soloTesto, neutra]) {
    const a = stampa(i), b = documentoAggiornamentiContrattuali(aggiornamenti, i)
    assert.equal(a.slice(a.indexOf('<h2>')), stampa(originale).slice(stampa(originale).indexOf('<h2>')))
    for (const html of [a, b]) {
      assert.doesNotMatch(html, /ARTECNA|<Test>/)
      assert.equal(html.includes(png), i === personalizzata)
      assert.equal(html.includes('Edil &amp; &lt;Test&gt;'), i !== neutra)
    }
  }
})

test('Excel aggiornamenti contrattuali mantiene importi, formule, filtri e riconciliazioni', async () => {
  const leggi = async i => {
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(await excelAggiornamentiContrattuali(aggiornamenti, i))
    return wb.worksheets
  }
  const [iniziale, audit] = await leggi(originale)
  for (const i of [personalizzata, soloTesto, neutra]) {
    const [foglio, origini] = await leggi(i)
    assert.equal(foglio.getImages().length, i === personalizzata ? 1 : 0)
    assert.equal(foglio.getCell('A1').text.includes(modello.nome), i !== neutra)
    assert.equal(foglio.getCell('A3').text.includes(modello.email), i !== neutra)
    assert.equal(foglio.autoFilter, iniziale.autoFilter)
    assert.deepEqual(foglio.getSheetValues().slice(4), iniziale.getSheetValues().slice(4))
    assert.deepEqual(origini.getSheetValues(), audit.getSheetValues())
  }
})

test('PDF cantiere con logo, senza logo o neutro, originale delegato senza disegnare', () => {
  const immutato = new jsPDF()
  assert.equal(testataPdf(immutato, originale, 'Titolo'), false)
  assert.doesNotMatch(immutato.output(), /Titolo|\/Subtype \/Image/)
  for (const i of [personalizzata, soloTesto, neutra]) {
    const doc = new jsPDF()
    assert.equal(testataPdf(doc, i, 'Titolo'), true)
    const pdf = doc.output()
    assert.ok(pdf.includes('Titolo'))
    assert.equal(pdf.includes('/Subtype /Image'), i === personalizzata)
    assert.equal(pdf.includes(modello.email), i !== neutra)
    assert.doesNotMatch(pdf, /ARTECNA/)
  }
})

test('POS e PiMUS iniziano con i dati della ditta o campi vuoti senza inviarli al testo tecnico', async () => {
  for (const i of [personalizzata, neutra]) {
    const dati = await leggiFonti({}, { id: 'impresa', nome: 'Prova' }, i)
    assert.doesNotMatch(JSON.stringify(dati), /ARTECNA|Bandiera|06218050877|3495268537/)
    assert.equal(dati.campi.impresa, i === neutra ? '' : modello.nome + ' · P. IVA ' + modello.piva)
    assert.equal(dati.campi.sede.includes(modello.indirizzo), i !== neutra)
    assert.doesNotMatch(dati.tecnico, /Edil|Via delle prove|impresa@example.org/)
  }
})

test('Stampa e Word POS/PiMUS con logo privato incorporato, senza consultare il logo originale', async t => {
  let html, blob
  const link = { click() {}, remove() {} }
  global.window = { setTimeout() {}, open: () => ({ document: { open() {}, write(s) { html = s }, close() {} }, focus() {}, print() {} }) }
  global.document = { createElement: () => link, body: { append() {} } }
  t.after(() => { delete global.window; delete global.document })
  t.mock.method(URL, 'createObjectURL', file => { blob = file; return 'blob:prova' })
  const fetch = t.mock.method(global, 'fetch', () => { throw Error('Rete disattivata') })
  for (const i of [personalizzata, soloTesto, neutra]) {
    stampaPiano(piano, i)
    await scaricaWord({ ...piano, tipo: 'pimus' }, i)
    const zip = await JSZip.loadAsync(await blob.arrayBuffer(), { checkCRC32: true })
    const xml = await zip.file('word/document.xml').async('string')
    const rel = await zip.file('word/_rels/document.xml.rels').async('string')
    assert.doesNotMatch(link.download + rel, /artecna/i)
    assert.equal(html.includes(png), i === personalizzata)
    assert.equal(!!zip.file('word/media/logo.png'), i === personalizzata)
    for (const testo of [html, xml]) {
      assert.equal(testo.includes('Edil &amp; &lt;Test&gt;'), i !== neutra)
      assert.equal(testo.includes(modello.email), i !== neutra)
      assert.match(testo, /Dato compilato a mano/)
      assert.doesNotMatch(testo, /ARTECNA|<Test>/)
      assert.match(testo, /IN PREPARAZIONE/)
    }
  }
  assert.equal(fetch.mock.callCount(), 0)
})
