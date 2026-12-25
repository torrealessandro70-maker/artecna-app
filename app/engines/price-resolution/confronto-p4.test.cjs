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
const { creaMotorePrezzi } = modulo('./motore-prezzi')
const { scegliPrezzo, impostaRicarico, ricaricoSic24 } = modulo('./scelta-prezzo')
const { voceDaRiferimento } = modulo('../preventivo-generation/manuale')
const { preparaBozzaDocumento, riepilogoPrezziDocumento } = modulo('./proposte-documento')
const { preparaInputStimeDocumento } = modulo('./stima-documento-ai')
const { segnalaScansione, confermaMisura, controlloRichiesto } = modulo('../document-parser/controllo-computo')

const desc = 'Formazione di tracce per tubazioni di impianti. 1) su muri in mattoni pieni'
const voce = { codice: 'SIC24_88.1.3', descrizione: desc, unitaMisura: 'ml', quantita: 160 }
const impresa = { codice: 'ART_TR', descrizione: desc, unita_misura: 'm', fonte: 'ARTECNA', tipo_prezzo: 'artecna', prezzo_unitario: 19 }
const sic = { ...impresa, codice: 'SIC24_88.1.3.1', fonte: 'Regione Sicilia', tipo_prezzo: 'regional_price_list', prezzo_unitario: 24 }
const tufo = { ...sic, codice: 'SIC24_88.1.3.2', descrizione: desc.replace('1) su muri in mattoni pieni', '2) su muri in tufo'), prezzo_unitario: 16 }
const calcola = (righe, modifica = {}) => ({ ...voce, unita_misura: 'ml', ...creaMotorePrezzi(righe, [], [])({ ...voce, ...modifica }) })
const copia = v => JSON.parse(JSON.stringify(v))

test('Prezzo aziendale in uso, variante SIC24 pertinente a confronto e scambio ripetibile dopo rilettura', () => {
  for (const righe of [[impresa, sic, tufo], [tufo, sic, impresa]]) {
    const iniziale = calcola(righe)
    const [prima, seconda] = iniziale.priceResolution.alternative
    assert.deepEqual(iniziale.priceResolution.alternative.map(a => a.prezzo), [19, 24])
    assert.equal(iniziale.prezzo_unitario, 19)
    assert.equal(ricaricoSic24(iniziale), null)
    const scelta = scegliPrezzo(copia(iniziale), seconda)
    assert.equal(scelta.prezzo_unitario, 24)
    assert.equal(scelta.priceResolution.codiceRisolto, sic.codice)
    assert.equal(scelta.quantita * (scelta.prezzo_unitario - iniziale.prezzo_unitario), 800)
    const ricaricata = impostaRicarico(scelta, true)
    assert.equal(ricaricata.prezzo_unitario, 30)
    assert.equal(scegliPrezzo(copia(ricaricata), prima).prezzo_unitario, 19)
    assert.equal(scegliPrezzo(iniziale, { ...seconda, prezzo: 1 }), iniziale)
    assert.equal(scegliPrezzo({ ...iniziale, prezzo_unitario: 28 }, seconda).prezzo_unitario, 28)
  }
})
test('Il documento ha la precedenza e la variante sbagliata non sostituisce quella mancante', () => {
  const d = calcola([sic, impresa], { prezzoDocumento: 11 })
  assert.equal(d.prezzo_unitario, 11)
  assert.equal(d.priceResolution.confrontoFonti, undefined)
  assert.equal(scegliPrezzo(d, d.priceResolution.alternative[0]), d)
  for (const r of [tufo, { ...sic, unita_misura: 'mq' }, { ...sic, codice: 'SIC24_88.1.33.1' }]) {
    const v = calcola([impresa, r])
    assert.equal(v.priceResolution.confrontoFonti, undefined)
    assert.equal(v.prezzo_unitario, 19)
  }
  assert.equal(calcola([tufo]).priceResolution.alternative.length, 0)
  assert.equal(calcola([sic], { codice: 'SIC25_88.1.3.1' }).prezzo_unitario, 0)
})
test('Una sottovoce individuata per suffisso è una proposta fuori dal totale e dalle stime', () => {
  const [v] = preparaBozzaDocumento([calcola([tufo, sic])], [tufo,sic])
  assert.equal(v.prezzo_unitario, 0)
  assert.equal(v.priceResolution.status, 'suggested')
  assert.deepEqual(v.priceResolution.alternative.map(a => a.prezzo), [24])
  const s = riepilogoPrezziDocumento([v])
  assert.equal(s.da_confrontare, 1)
  assert.equal(s.prezzo_non_determinabile, 0)
  assert.equal(preparaInputStimeDocumento([v], [sic,tufo]).righe.length, 0)
  assert.equal(scegliPrezzo(v, v.priceResolution.alternative[0]).prezzo_unitario, 24)
  assert.equal(scegliPrezzo(v, { ...v.priceResolution.alternative[0], prezzo: 1000 }), v)
})
test('Inserimento manuale da entrambe le fonti, conservazione del riferimento scelto', () => {
  for (const item of [impresa, sic]) {
    const inserita = voceDaRiferimento(item, [impresa, sic, tufo], [], [])
    const v = scegliPrezzo(inserita, inserita.priceResolution.alternative[1])
    assert.equal(inserita.prezzo_unitario, item.prezzo_unitario)
    assert.equal(v.prezzo_unitario, item === impresa ? 24 : 19)
    assert.equal(v.riferimento_scelto.codice, item === impresa ? sic.codice : impresa.codice)
    assert.equal(!!ricaricoSic24(v), item === impresa)
  }
})
test('Scansione da verificare anche con misura positiva, prezzo correggibile e testo originale conservato', () => {
  const v = segnalaScansione({ descrizione: 'Lettura', codice: 'AB', unita: 'm', quantita: 12, prezzo: 13, testoOrigine: 'Testo letto' })
  assert.ok(controlloRichiesto(v))
  assert.throws(() => confermaMisura(v, 12, 'm'))
  assert.throws(() => confermaMisura(v, 12, 'm', { descrizione: ' ', prezzo: NaN }))
  const ok = confermaMisura(v, 12, 'm', { codice: 'AC', descrizione: 'Lavorazione', prezzo: 14.5 })
  assert.equal(ok.totale, 174)
  assert.equal(ok.testoOrigine, v.testoOrigine)
  assert.equal(ok.codice, 'AC')
  assert.equal(controlloRichiesto(ok), false)
  assert.equal(confermaMisura(v, 12, 'm', { descrizione: 'Lavorazione' }).prezzo, undefined)
})

test('Lo storico non nasconde il regionale e una variante discordante non viene offerta', () => {
  const storico = Array.from({ length: 5 }, (_, i) => ({ ...impresa, codice: 'H' + i,
    descrizione: desc + ' lavorazione speciale', prezzo_unitario: 70 + i, fonte: 'Storico ARTECNA' }))
  const conStorico = creaMotorePrezzi([impresa, sic, tufo], [], storico)(voce)
  assert.deepEqual(conStorico.priceResolution.alternative.map(a => a.prezzo), [19, 24])
  const diversa = calcola([impresa, sic, tufo], { codice: tufo.codice })
  assert.equal(diversa.priceResolution.confrontoFonti, undefined)
  const senzaNumero = calcola([impresa, sic, tufo], { descrizione: desc.replace('1) ', '') })
  assert.ok(!senzaNumero.priceResolution.alternative?.some(a => a.codice === tufo.codice))
  const compatta = calcola([sic, tufo], { descrizione: desc.replace('1) ', '01)') })
  assert.deepEqual(compatta.priceResolution.alternative.map(a => a.prezzo), [24])
})

test('Due varianti nella scheda regionale richiedono corrispondenza della specifica finale e del codice', () => {
  const scheda = { ...tufo, descrizione: tufo.descrizione.replace('2)', '1) su muri in mattoni pieni 45% (€ 8,00) 2)') }
  const esito = calcola([scheda], { descrizione: tufo.descrizione })
  assert.equal(esito.prezzo_unitario, 0)
  assert.deepEqual(esito.priceResolution.alternative.map(a => a.codice), [tufo.codice])
  assert.deepEqual(calcola([scheda]).priceResolution.alternative, [])
  assert.deepEqual(calcola([scheda], { descrizione: tufo.descrizione + ' rinforzato' }).priceResolution.alternative, [])
})
