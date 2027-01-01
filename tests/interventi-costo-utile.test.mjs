import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'
import { createElement as h } from 'react'
import { renderToStaticMarkup as render } from 'react-dom/server'

const js = buildSync({
  stdin: { resolveDir: fileURLToPath(new URL('../app', import.meta.url)), contents: `
    export { nuovoIntervento } from './engines/interventi/chiamate'
    export * from './components/InterventiChiamata'
  ` },
  write: false, bundle: true, platform: 'node', format: 'cjs', packages: 'external', jsx: 'automatic', outfile: 'test.js',
})
const modulo = { exports: {} }
new Function('module', 'require', js.outputFiles[0].text)(modulo, createRequire(import.meta.url))
const { nuovoIntervento, ModuloIntervento, InterventiChiamata } = modulo.exports
const operaio = { id: '1', nome: 'Mario Rossi', costo_orario: '20,25', stato: 'attivo' }
const base = {
  valore: { tariffa: 30, diritto: 5 }, errore: '', invio: false, personale: [operaio],
  obiettivi: { valore: { costoTitolare: 25, utile: 20 }, errore: '', invio: false },
}
const voce = { ...nuovoIntervento(), cliente: 'Cliente demo', ruolo: 'operaio', addetto: ' MARIO  Rossi ', ore: 2 }
const moduloCon = (patch = {}, preferenze = {}) =>
  render(h(ModuloIntervento, { voce: { ...voce, ...patch }, materiali: [], base: { ...base, ...preferenze } }))
const costo = html => html.match(/Costo orario \(€\)<input[^>]*value="([^"]*)"/)[1]

test('Costo automatico solo per un addetto attivo univoco. Zero e omonimi sono segnalati', () => {
  const altro = { ...operaio, id: '2', costo_orario: 35 }
  assert.equal(costo(moduloCon({}, { personale: [operaio, { ...altro, stato: 'sospeso' }] })), '20,25')
  const omonimi = moduloCon({}, { personale: [operaio, altro] })
  assert.equal(costo(omonimi), '')
  assert.match(omonimi, /Più addetti attivi/)
  assert.equal(costo(moduloCon({ addetto: 'Altro addetto' })), '')
  const zero = moduloCon({}, { personale: [{ ...operaio, costo_orario: 0 }] })
  assert.equal(costo(zero), '0')
  assert.match(zero, /Verifica il valore a zero/)
})

test('Costo salvato, zero storico ed eccezioni locali hanno la precedenza', () => {
  for (const [revisione, costo_ora] of [[1, 0], [1, 16], [0, 17]]) {
    const testo = moduloCon({ revisione, costo_ora })
    assert.equal(costo(testo), String(costo_ora))
    assert.match(testo, /Usa costo da anagrafica/)
  }
})

test('Bozza da manutenzione con titolare e riepilogo del pagamento separato', () => {
  const iniziale = { ...voce, ruolo: 'tecnico', addetto: 'Titolare', descrizione: 'Controllo caldaia' }
  const props = { iniziale, base, materiali: [], interventi: [iniziale] }
  const nuovo = render(h(InterventiChiamata, { ...props, apri: 'nuovo' }))
  assert.match(nuovo, /Controllo caldaia/)
  assert.equal(costo(nuovo), '25')
  assert.match(nuovo, /Registro → Fatture emesse/)
  for (const apri of [undefined, iniziale.id]) {
    const testo = render(h(InterventiChiamata, { ...props, apri }))
    assert.match(testo, /Titolare/)
    assert.doesNotMatch(testo, /Tecnico · Titolare/)
  }
})

test('Obiettivo sui soli costi. Diritto, ricarico materiali e tariffa concorrono una volta sola', () => {
  const dati = { costo_ora: 20, documenti: [{ id: '1', descrizione: 'Ricambio', costo: 10, ricarico: 50, quantita: 1 }] }
  const coperto = moduloCon(dati)
  assert.match(coperto, /Prezzo calcolato<\/dt><dd>80,00/)
  assert.match(coperto, /Prezzo minimo <strong>60,00/)
  assert.match(coperto, /copre già l’obiettivo/)
  assert.doesNotMatch(coperto, /come prezzo concordato/)
  const ridotto = moduloCon({ ...dati, prezzo: 55 })
  assert.match(ridotto, /Prezzo concordato<\/dt><dd>55,00/)
  assert.match(ridotto, /Mancano 5,00/)
  assert.match(ridotto, /Imposta 60,00/)
  assert.doesNotMatch(moduloCon({ ...dati, prezzo: 55, stato: 'incassato' }), /come prezzo concordato/)
  assert.doesNotMatch(moduloCon(dati, { obiettivi: { valore: { utile: null } } }), /Prezzo minimo/)
})

test('Registro in pagina con elenco filtrabile e dettagli nel dialogo', () => {
  const intervento = { ...voce, numero: 'INT-027', revisione: 1, descrizione: 'Ripristino pompa' }
  const elenco = render(h(InterventiChiamata, { interventi: [intervento], materiali: [], onApriScheda() {} }))
  assert.match(elenco, /Cerca nell’elenco/)
  assert.match(elenco, /Apri INT-027 · Cliente demo/)
  assert.match(elenco, /Ripristino pompa/)
  assert.doesNotMatch(elenco, /Costo orario \(€\)<input/)
})
