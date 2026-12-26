/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con Node. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { esitoSpostamento } = require('./esitoSpostamento.ts')

test('Galleria: comando concluso e rilettura negata non sono un errore né una conferma', () => {
  const esito = esitoSpostamento('1 foto salvata', ['uno.png'], 1, false, {
    eliminati: [], daVerificare: ['uno.png'],
  })
  assert.equal(esito.interrotto, false)
  assert.equal(esito.testo, '1 foto salvata')
  assert.match(esito.istruzioni, /senza segnalare errori.*se il file è ancora presente.*Galleria.*F5/)
  assert.doesNotMatch(esito.istruzioni, /Rimozione non verificabile|0 su 1|file eliminato/i)
  assert.deepEqual(esito.daVerificare, ['uno.png'])
  assert.deepEqual(esito.restanti, [])
})

test('Da cartella: il riepilogo distingue conferme e verifiche manuali anche dopo una ripresa', () => {
  const esito = esitoSpostamento('4 foto già salvate e verificate', ['due.png', 'tre.png', 'quattro.png'], 4, true, {
    eliminati: ['due.png'], daVerificare: ['tre.png', 'quattro.png'],
  })
  assert.equal(esito.interrotto, false)
  assert.equal(esito.testo, '4 foto già salvate e verificate · File eliminati e verificati · 2')
  assert.match(esito.istruzioni, /se i file sono ancora presenti.*cartella di origine.*F5/)
  assert.deepEqual(esito.daVerificare, ['tre.png', 'quattro.png'])
  assert.deepEqual(esito.restanti, [])
})

test('Esito misto: errore e file non tentati rimangono separati dalla verifica manuale', () => {
  const esito = esitoSpostamento('3 foto salvate', ['uno.png', 'due.png', 'tre.png'], 3, false, {
    eliminati: [], daVerificare: ['uno.png'], motivo: 'File ancora presente.',
  })
  assert.equal(esito.interrotto, true)
  assert.equal(esito.testo, '3 foto salvate · File ancora presente.')
  assert.deepEqual(esito.daVerificare, ['uno.png'])
  assert.deepEqual(esito.restanti, ['due.png', 'tre.png'])
})

test('Le rimozioni verificate e gli errori effettivi mantengono il conteggio e il motivo', () => {
  const successo = esitoSpostamento('1 foto salvata', ['uno.png'], 1, false, { eliminati: ['uno.png'] })
  assert.equal(successo.testo, '1 foto salvata · File eliminati e verificati · 1 su 1')
  assert.equal(successo.interrotto, false)
  assert.equal(successo.istruzioni, '')
  const blocco = esitoSpostamento('1 foto salvata', ['uno.png'], 1, false, {
    eliminati: [], motivo: 'Accesso negato.',
  })
  assert.equal(blocco.testo, '1 foto salvata · File eliminati e verificati · 0 su 1 · Accesso negato.')
  assert.equal(blocco.interrotto, true)
  assert.equal(blocco.istruzioni, '')
  assert.deepEqual(blocco.restanti, ['uno.png'])
})
