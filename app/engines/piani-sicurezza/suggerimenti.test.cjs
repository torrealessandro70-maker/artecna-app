/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
require('../preventivo-generation/supporto-tsx.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { domanda, suggerimenti, attivitaPreviste } = require('./suggerimenti.ts')
const { creaBozza, documento, apriCopia, salvaCopia } = require('./piano.ts')
const { estraiCampi } = require('./estrai.ts')

const fonti = {
  campi: { cantiere: 'Verdi Giovanni', impresa: 'Impresa A', presenze: 'Operaio simulato', lavorazioni: 'Rasatura\nPittura' },
  avvisi: [], fonti: ['Registro'], tecnico: 'Rasatura',
}
test('nome del cantiere come suggerimento senza assegnare ruoli o cambiare il documento', () => {
  const b = creaBozza('pos', fonti)
  const p = suggerimenti('pos', b, [])
  assert.equal(p.committente[0].valore, 'Verdi Giovanni')
  assert.equal(p.preposti, undefined)
  assert.equal(p.squadra, undefined)
  assert.equal(b.campi.committente, undefined)
  assert.equal(suggerimenti('pos', b, ['Committente discordante tra le fonti.']).committente, undefined)
  assert.match(domanda('datore', 'Datore di lavoro'), /Chi/)
  assert.match(domanda('libretto', 'Libretto'), /libretto/)
  assert.match(domanda('altro', 'Titolo'), /Titolo/)
})

test('le proposte rimangono fuori dalla stampa e dal testo AI, anche al rientro della copia', () => {
  const b = creaBozza('pimus', fonti)
  const { valori, avvisi } = estraiCampi('pimus', 'Datore di lavoro: Alfa Prova\nFabbricante e modello: Esempio 32', b.campi)
  b.letture = [{ nome: 'esempio.txt', valori, avvisi }]
  const json = salvaCopia('pimus', 'id', b, fonti)
  const copia = apriCopia(json, 'pimus', 'id', b.campi.cantiere).bozza
  assert.deepEqual(copia, b)
  const p = suggerimenti('pimus', copia, [])
  assert.equal(p.datore[0].valore, 'Alfa Prova')
  assert.equal(p.fabbricante[0].valore, 'Esempio 32')
  assert.doesNotMatch(JSON.stringify(documento('pimus', copia, fonti)), /Alfa Prova|Esempio 32|esempio.txt/)
  assert.equal(copia.tecnico, 'Rasatura')
  assert.throws(() => apriCopia(json.replace('"datore":', '"__proto__":'), 'pimus', 'id', b.campi.cantiere))
  copia.campi.datore = p.datore[0].valore
  assert.match(JSON.stringify(documento('pimus', copia, fonti)), /Alfa Prova/)
  assert.equal(suggerimenti('pimus', copia, []).datore, undefined)
})
test('conflitti separati e nessuna sostituzione del dato manuale', () => {
  const b = creaBozza('pos', fonti)
  b.campi.datore = 'Confermato'
  b.letture = ['A', 'B', 'a'].map(v => ({ nome: v, valori: { datore: [v], committente: ['Ditta'] }, avvisi: [] }))
  const p = suggerimenti('pos', b, [])
  assert.deepEqual(p.datore.map(v => v.valore), ['A', 'B'])
  assert.deepEqual(p.committente.map(v => v.valore), ['Ditta'])
  assert.equal(b.campi.datore, 'Confermato')
})
test('dall’altro piano si propongono solo dati comuni e il datore della stessa impresa', () => {
  const b = creaBozza('pimus', fonti)
  const altro = { datore: 'Datore di prova', impresa: 'Impresa B', indirizzo: 'Via prova', preposto: 'Persona', squadra: 'Persone' }
  const p = suggerimenti('pimus', b, [], altro)
  assert.equal(p.datore, undefined)
  assert.equal(p.preposto, undefined)
  assert.equal(p.squadra, undefined)
  assert.equal(p.indirizzo[0].valore, 'Via prova')
  assert.equal(suggerimenti('pimus', b, [], { ...altro, impresa: b.campi.impresa }).datore[0].valore, altro.datore)
})

test('le fasi POS derivano da voci distinte senza quelle rettificate', () => {
  const b = creaBozza('pos', fonti)
  assert.equal(suggerimenti('pos', b, []).attivita[0].valore, b.campi.lavorazioni)
  b.campi.lavorazioni += '\nDa verificare dopo rettifica — Posa\nRasatura'
  assert.deepEqual(attivitaPreviste(b.campi), ['Rasatura', 'Pittura'])
  assert.equal(suggerimenti('pos', b, []).attivita, undefined)
})

test('inserimento multiplo solo da documenti con valori univoci per campi vuoti ed esplicitamente inclusi', () => {
  const { univoci } = require('./suggerimenti.ts')
  const b = creaBozza('pos', fonti)
  b.letture = [{ nome: 'esempio.txt', valori: { indirizzo: ['Via Esempio'], datore: ['A', 'B'], ufficio: ['Ufficio 1'], impresa: ['Impresa B'] }, avvisi: [] }]
  const p = suggerimenti('pos', b, [])
  assert.deepEqual(univoci(b, p), { indirizzo: 'Via Esempio', ufficio: 'Ufficio 1' })
  assert.deepEqual(univoci(b, p, ['ufficio']), { indirizzo: 'Via Esempio' })
  assert.equal(b.campi.impresa, 'Impresa A')
  assert.equal(b.campi.ufficio, undefined)
})
