/* eslint-disable @typescript-eslint/no-require-imports -- Test offline con node:test */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const codice = ts.transpileModule(fs.readFileSync(path.join(__dirname, 'ordineFattureFornitori.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText

function apri(window) {
  const api = {}
  new Function('exports', 'window', codice)(api, window)
  return api
}

function browser() {
  const dati = new Map()
  return { dati, localStorage: { getItem: k => dati.get(k) ?? null, setItem: (k, v) => dati.set(k, v) } }
}

const iniziale = { campo: 'data_fattura', direzione: 'desc' }
test('Data dalla più recente resta selezionata dopo la riapertura, senza scritture iniziali', () => {
  const finestra = browser()
  const app = apri(finestra)
  const partenza = app.leggiOrdineFatture('A')
  assert.deepEqual(partenza, iniziale)
  assert.equal(finestra.dati.size, 0)
  const crescente = app.cambiaOrdineFatture('A', partenza, 'data_fattura')
  assert.deepEqual(crescente, { campo: 'data_fattura', direzione: 'asc' })
  app.cambiaOrdineFatture('A', crescente, 'data_fattura')
  const atteso = { campo: 'data_fattura', direzione: 'desc' }
  assert.deepEqual(apri(finestra).leggiOrdineFatture('A'), atteso)
  assert.deepEqual([...finestra.dati.values()].map(s => JSON.parse(s)), [atteso])
})

test('Tutte le colonne conservano entrambi i versi e il cambio di colonna riparte in ordine crescente', () => {
  const finestra = browser()
  const app = apri(finestra)
  const campi = ['data_fattura', 'numero_fattura', 'fornitore', 'importo_totale', 'stato', 'nome_file']
  assert.deepEqual(app.colonneFatture.map(([campo]) => campo), campi)
  for (const campo of campi) {
    for (const direzione of ['asc', 'desc']) {
      app.cambiaOrdineFatture('A', app.leggiOrdineFatture('A'), campo)
      assert.deepEqual(apri(finestra).leggiOrdineFatture('A'), { campo, direzione })
    }
  }
})

test('Stesso browser, preferenze indipendenti tra account', () => {
  const app = apri(browser())
  const a = app.cambiaOrdineFatture('A', iniziale, 'data_fattura')
  assert.deepEqual(app.leggiOrdineFatture('B'), iniziale)
  const b = app.cambiaOrdineFatture('B', iniziale, 'fornitore')
  assert.deepEqual(app.leggiOrdineFatture('A'), a)
  assert.deepEqual(app.leggiOrdineFatture('B'), b)
  assert.deepEqual(apri(browser()).leggiOrdineFatture('A'), iniziale)
})

test('Preferenza corrotta, colonna sconosciuta o verso non valido conservano il comportamento iniziale', () => {
  for (const testo of ['{', 'null', '{}', '{"campo":"__proto__","direzione":"asc"}',
    '{"campo":"data_fattura","direzione":"x"}']) {
    const app = apri({ localStorage: { getItem: () => testo } })
    assert.deepEqual(app.leggiOrdineFatture('A'), iniziale)
  }
})

test('Memoria bloccata o non disponibile non impedisce di ordinare la lista', () => {
  const blocco = () => { throw Error('Memoria non disponibile') }
  for (const finestra of [undefined, { get localStorage() { return blocco() } },
    { localStorage: { getItem: blocco, setItem: blocco } }]) {
    const app = apri(finestra)
    const ordine = app.leggiOrdineFatture('A')
    assert.deepEqual(ordine, iniziale)
    assert.deepEqual(app.cambiaOrdineFatture('A', ordine, 'fornitore'), { campo: 'fornitore', direzione: 'asc' })
  }
})
