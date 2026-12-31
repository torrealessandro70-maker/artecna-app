/* eslint-disable @typescript-eslint/no-require-imports -- test Node su TypeScript locale */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const ExcelJS = require('exceljs')

function carica(file) {
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  })
  const api = {}
  new Function('exports', 'require', outputText)(api, m =>
    m.startsWith('.') ? carica(path.resolve(path.dirname(file), m + '.ts')) : require(m))
  return api
}
/* eslint-enable @typescript-eslint/no-require-imports */

const { preparaEsportazioneVariante, datiAnteprimaVariante, stampaSingolaVariante, excelSingolaVariante } =
  carica(path.join(__dirname, 'esportaVariante.ts'))

const id = '87654321-abcd-4555-bbbb-ffffffffffff'
const righe = [
  ['Stucco', '450.0000000000', 6, 2700], ['Fissativo', 110, '2,50', 275],
  ['Pareti', 340, 10.5, 3570], ['Soffitto', 110, 8, 880],
  ['Infissi', 10, 23.14, 231.4], ['Ringhiera', 36, 23.14, 833.04]
].map(([descrizione, quantita_delta, prezzo_unitario, delta_contratto], i) => ({
  variante_id: id, numero_riga: i + 1, operazione: 'nuova', descrizione, unita_misura: 'm²',
  quantita_delta, prezzo_unitario, delta_contratto, note: 'riservato', operaio: 'riservato'
}))
const dati = { varianteId: id, titolo: 'Pittura & finiture ' + id, nome: 'Edificio <A>',
  stato: 'bozza', data: '2026-12-25', righe, totale: 8489.44, sorgenti: [] }

test('stampa solo la variante con stato, righe e importi, senza note o identificativi', () => {
  const documento = preparaEsportazioneVariante(dati)
  const html = stampaSingolaVariante(documento)
  assert.match(html, /Bozza · 25\/12\/2026/)
  assert.match(html, /Edificio &lt;A&gt;/)
  assert.match(html, /Pittura &amp; finiture/)
  assert.match(html, /8\.489,44/)
  assert.equal(documento.voci.length, 6)
  for (const r of righe) assert.ok(html.includes(r.descrizione))
  assert.doesNotMatch(html, /riservato|87654321|[Cc]ontratt|[Rr]apportino/)
  const pagina = stampaSingolaVariante(preparaEsportazioneVariante({ ...dati, titolo: '</title><script>1</script>' }))
  assert.doesNotMatch(pagina, /<script>/)
})

test('Excel si riapre con una sola variante, formule attive e importi verificati', async () => {
  const documento = preparaEsportazioneVariante({ ...dati, stato: 'proposta', numero: 12,
    righe: [{ ...righe[0], descrizione: '=1+2' }, ...righe.slice(1)] })
  assert.match(documento.nomeFile, /Variante_12_Proposta_.*\.xlsx$/)
  const libro = new ExcelJS.Workbook()
  await libro.xlsx.load(await excelSingolaVariante(documento))
  assert.equal(libro.worksheets.length, 1)
  const foglio = libro.worksheets[0]
  assert.match(foglio.getCell('A2').value, /Variante n\. 12 · Proposta/)
  assert.equal(foglio.getCell('B6').value, '=1+2')
  assert.equal(foglio.getCell('E7').value, 2.5)
  assert.equal(foglio.getCell('D11').value, 36)
  assert.deepEqual(foglio.getCell('F11').value, { formula: 'ROUND(D11*E11,2)', result: 833.04 })
  assert.deepEqual(foglio.getCell('F12').value, { formula: 'ROUND(SUM(F6:F11),2)', result: 8489.44 })
  assert.doesNotMatch(JSON.stringify(foglio.getSheetValues()), /riservato|87654321/)
})

test('blocca dati misti, sorgenti anche in caricamento, incoerenze di importo e stato', () => {
  for (const campi of [{ sorgenti: null }, { sorgenti: [{ tipo: 'raccolta_economia' }] },
    { stato: 'approvata' }, { stato: 'annullata' }, { totale: NaN }, { totale: 8489.43 },
    { data: '2026-02-31' }, { nome: id }, { numero: 0 }, { righe: [] }]) {
    assert.throws(() => preparaEsportazioneVariante({ ...dati, ...campi }))
  }
  for (const campi of [{ variante_id: 'altra' }, { variante_sorgente_id: id }, { operazione: 'aumento' },
    { descrizione: 'Prestazione Rapportino 2026-12-01' }, { riferimento_preventivo_lavorazione_id: 1 },
    { numero_riga: 2 }, { prezzo_unitario: 0 }, { quantita_delta: -1 }, { delta_contratto: 2699 }]) {
    assert.throws(() => preparaEsportazioneVariante({ ...dati, righe: [{ ...righe[0], ...campi }, ...righe.slice(1)] }))
  }
})

test('anteprima non salvata usa quantità correnti, arrotonda le singole righe ed esclude voci non valide', () => {
  const voce = { operazione: 'nuova', descrizione: 'Ripresa', unita_misura: 'm²',
    quantita: 1, prezzo_unitario: '1,005', totale: 40 }
  const anteprima = { nome: 'Edificio', titolo: 'Finiture', varianteId: id, voci: [voce, voce] }
  const documento = preparaEsportazioneVariante(datiAnteprimaVariante(anteprima))
  assert.equal(documento.totale, 2.02)
  assert.match(stampaSingolaVariante(documento), /Bozza non salvata/)
  assert.match(documento.nomeFile, /Bozza_non_salvata/)
  assert.equal(voce.totale, 40)
  for (const campi of [{ quantita: 0 }, { prezzo_unitario: '' }, { operazione: 'riduzione' },
    { operazione: undefined }, { unita_misura: '' }, { descrizione: 'Prestazione Rapportino' }]) {
    assert.equal(datiAnteprimaVariante({ ...anteprima, voci: [voce, { ...voce, ...campi }] }), null)
  }
})

test('quantità e prezzi a sei decimali coincidono in anteprima, stampa, Excel e bozza salvata', async () => {
  const voce = { operazione: 'nuova', descrizione: 'Finitura', unita_misura: 'm²',
    quantita: 100.000103, prezzo_unitario: 113.592233 }
  const anteprima = { nome: 'Edificio', titolo: 'Finiture', varianteId: id, voci: [voce] }
  const d = datiAnteprimaVariante(anteprima)
  assert.equal(d.totale, 11359.23)
  const bozza = preparaEsportazioneVariante({ ...d, anteprima: undefined })
  assert.match(stampaSingolaVariante(bozza), /11\.359,23/)
  const libro = new ExcelJS.Workbook()
  await libro.xlsx.load(await excelSingolaVariante(bozza))
  const ws = libro.worksheets[0]
  assert.equal(ws.getCell('F6').result, 11359.23)
  assert.match(ws.getCell('F6').formula, /MOD\(/)
  assert.equal(ws.getCell('F7').result, 11359.23)
  const oltre = preparaEsportazioneVariante(datiAnteprimaVariante({
    ...anteprima, voci: [{ ...voce, quantita: 1234567890.123456, prezzo_unitario: 1 }]
  }))
  assert.match(stampaSingolaVariante(oltre), /1\.234\.567\.890,12/)
  await assert.rejects(excelSingolaVariante(oltre), /precisione/)
})

test('stampa A4 con marchio aziendale e recapiti del modello pubblico, proposta numerata e IVA esclusa', async () => {
  const documento = preparaEsportazioneVariante({ ...dati, stato: 'proposta', numero: 7 }, { originale: true, modello: null })
  const html = stampaSingolaVariante(documento)
  assert.match(documento.nomeFile, /^ARTECNA_Variante_7/)
  assert.match(html, /@page\{size:A4/)
  assert.match(html, /src="\/branding\/artecna-original.png"/)
  assert.match(html, /Preventivo di variante n\. 7/)
  assert.match(html, /Proposta/)
  assert.match(html, /IVA esclusa/)
  assert.match(html, /table-header-group/)
  assert.equal(html.match(/Totale aggiuntivo della variante/g).length, 1)
  const libro = new ExcelJS.Workbook()
  await libro.xlsx.readFile(path.join(__dirname, '../../../public/templates/preventivo-template.xlsx'))
  for (const cella of ['A4', 'A5', 'A6', 'A7']) {
    const valore = libro.getWorksheet('Preventivo').getCell(cella).text
    assert.ok(valore && html.includes(valore), cella)
  }
})

test('Variante PDF, XLSX e riepilogo senza ereditare recapiti, file o marchi di altre imprese', async () => {
  const { vuoto, neutra } = carica(path.resolve(__dirname, '../../modello/tipi.ts'))
  const { documentoVariantiCliente } = carica(path.resolve(__dirname, '../economia/stampaVariantiCliente.ts'))
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAABCAIAAAB2XpiaAAAAC0lEQVR4nGNgQAIAAA0AATBGj/4AAAAASUVORK5CYII='
  const modello = { ...vuoto, nome: 'Edil <Soci>', indirizzo: 'Via "Prova" 1', email: 'impresa@example.com', png }
  for (const azienda of [neutra, { originale: false, modello }, { originale: false, modello: { ...modello, usaLogo: false } }]) {
    const d = preparaEsportazioneVariante(dati, azienda)
    const pagina = stampaSingolaVariante(d)
    const riepilogo = documentoVariantiCliente({ nome: 'Test', contrattoBase: 1 }, [], new Date(), { azienda, includiProposteBozze: false })
    const libro = new ExcelJS.Workbook()
    await libro.xlsx.load(await excelSingolaVariante(d))
    const ws = libro.worksheets[0]
    assert.doesNotMatch([d.nomeFile, pagina, riepilogo, JSON.stringify(ws.getSheetValues())].join(''),
      /ARTECNA|Bandiera|06218050877|3495268537/i)
    assert.equal(ws.getCell('F12').result, 8489.44)
    assert.equal(ws.getImages().length, azienda.modello?.usaLogo ? 1 : 0)
    for (const html of [pagina, riepilogo]) {
      assert.equal(html.includes(png), !!azienda.modello?.usaLogo)
      assert.equal(html.includes('Edil &lt;Soci&gt;'), !!azienda.modello)
      assert.doesNotMatch(html, /<Soci>/)
      if (azienda.modello) assert.match(html, /impresa@example.com/)
    }
    if (azienda.modello) assert.match(ws.getCell(azienda.modello.usaLogo ? 'C1' : 'A1').text, /Edil <Soci>/)
  }
})

test('superficie comune una sola volta e formula solo se coerente coi centesimi delle righe', () => {
  const prepara = (q, p1, p2, um = 'm²') => preparaEsportazioneVariante(datiAnteprimaVariante({
    nome: 'Edificio', titolo: 'Intervento', varianteId: id,
    voci: [p1, p2].map((prezzo_unitario, i) => ({ operazione: 'nuova', descrizione: 'Finitura',
      unita_misura: i ? um : 'm²', quantita: q, prezzo_unitario }))
  }))
  const doc = prepara(24.5, 15, 2.75)
  const info = { intervento: 'Finitura (5,00 m × 4,50 m + 2,00 m²). Esclusi ponteggi.', includiIntervento: true }
  const html = stampaSingolaVariante(doc, info)
  assert.match(html, /<strong>24,50 m²<\/strong>/)
  assert.match(html, /<span>5,00 m × 4,50 m \+ 2,00 m²<\/span>/)
  assert.match(html, /24,50 m² × 17,75 €\/m²/)
  assert.match(html, /434,88/)
  assert.match(html, /Esclusioni dalla variante/)
  assert.doesNotMatch(stampaSingolaVariante(doc, { ...info, includiIntervento: false }), /5,00 m ×|ponteggi/)
  assert.doesNotMatch(stampaSingolaVariante(prepara(30, 15, 2.75), info), /<span>5,00 m ×/)
  assert.doesNotMatch(stampaSingolaVariante(prepara(1, 1.005, 1.005)), /€\/m²/)
  assert.doesNotMatch(stampaSingolaVariante(prepara(5, 3, 4, 'cad')), /Superficie|Prezzo al m²|€\/m²/)
  assert.doesNotMatch(stampaSingolaVariante(preparaEsportazioneVariante(dati)), /Superficie|€\/m²/)
})

test('anagrafica solo del cantiere e integrativo collegati, testo facoltativo e senza note, ID o HTML attivo', () => {
  const { datiStampaVariante } = carica(path.join(__dirname, 'stampaSingolaVariante.ts'))
  const base = { cantiere_id: 'a', id: 'b', cliente_ai: 'Cliente', indirizzo_ai: 'Via <Roma>', descrizione_ai: 'privato' }
  const doc = { cantiere_id: 'a', natura: 'integrativo', variante_id: id, preventivo_contrattuale_id: 'b',
    cliente_ai: 'Cliente & Soci', descrizione_ai: 'Ripresa <script> ' + id, note: 'riservato' }
  const altri = [{ ...doc, variante_id: 'x' }, { ...doc, cantiere_id: 'x' }, { ...doc, preventivo_contrattuale_id: 'x' }]
  const scheda = (...input) => datiStampaVariante([base, ...altri, ...input], 'a', id, 'b')
  assert.equal(scheda().intervento, '')
  assert.equal(scheda(doc, doc).intervento, '')
  const d = preparaEsportazioneVariante(dati)
  assert.doesNotMatch(stampaSingolaVariante(d, scheda(doc)), /Ripresa/)
  const html = stampaSingolaVariante(d, { ...scheda(doc), includiIntervento: true })
  assert.match(html, /Cliente &amp; Soci/)
  assert.match(html, /Via &lt;Roma&gt;/)
  assert.match(html, /Ripresa &lt;script&gt;/)
  assert.doesNotMatch(html, /riservato|privato|87654321|<script>/)
})
