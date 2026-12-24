/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con Node. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { oreRapportino, oreNelRiepilogoOperai } = require('./oreRapportino.ts')

test('ore decimali con due cifre, anche per gli interi e lo zero', () => {
  assert.equal(oreRapportino('5.0000000000000000'), '5,00')
  assert.equal(oreRapportino('7,5'), '7,50')
  assert.equal(oreRapportino(3.6666666666666665), '3,67')
  assert.equal(oreRapportino(0), '0,00')
})

test('ore mancanti e durate in ore e minuti restano distinte dallo zero', () => {
  assert.equal(oreRapportino(null), '—')
  assert.equal(oreRapportino('  ', '-'), '-')
  assert.equal(oreRapportino('05:30'), '05:30')
  assert.equal(oreRapportino('da verificare'), 'da verificare')
})

test('formatta la durata di ogni operaio senza modificare nomi e orari', () => {
  const turni = 'Operaio 1 (07:30 / 12:30 - 5.0000000000000000 h)\nOperaio 2 (08:00-10:30, 2,5h)'
  const atteso = 'Operaio 1 (07:30 / 12:30 - 5,00\u00a0h)\nOperaio 2 (08:00-10:30, 2,50\u00a0h)'
  assert.equal(oreNelRiepilogoOperai(turni), atteso)
  assert.equal(oreNelRiepilogoOperai(atteso), atteso)
  assert.equal(oreNelRiepilogoOperai('Squadra 2 · 5:30 h'), 'Squadra 2 · 5:30 h')
})
