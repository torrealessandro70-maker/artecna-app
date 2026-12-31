/* eslint-disable @typescript-eslint/no-require-imports -- Prove Node del menu di condivisione. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { condividiVariante } = require('./condividiVariante.ts')

const pdf = new File(['%PDF-1.4'], 'ARTECNA_Variante_Bozza.pdf', { type: 'application/pdf' })
const vietato = () => assert.fail('Azione non richiesta')

test('condivide il solo file PDF con il titolo del documento, senza link o appunti', async () => {
  const chiamate = []
  const sistema = {
    canShare: dati => { assert.deepEqual(dati, { files: [pdf] }); return true },
    share: async dati => chiamate.push(dati)
  }
  assert.equal(await condividiVariante(pdf, sistema, vietato), 'condiviso')
  assert.deepEqual(chiamate, [{ files: [pdf], title: 'Preventivo di variante ARTECNA' }])
  assert.equal(chiamate[0].files[0], pdf)
})

test('scarica lo stesso allegato una sola volta se il dispositivo non condivide file', async () => {
  for (const sistema of [{}, { share: vietato }, { share: vietato, canShare: () => false }]) {
    const download = []
    assert.equal(await condividiVariante(pdf, sistema, file => download.push(file)), 'scaricato')
    assert.equal(download.length, 1)
    assert.equal(download[0], pdf)
  }
})

test('annullare chiude il menu senza scaricare o riprovare, il blocco del gesto chiede un secondo tocco', async () => {
  for (const [nome, esito] of [['AbortError', 'annullato'], ['NotAllowedError', 'riprova']]) {
    let count = 0
    const sistema = { canShare: () => true, share: async () => { count++; throw new DOMException('', nome) } }
    assert.equal(await condividiVariante(pdf, sistema, vietato), esito)
    assert.equal(count, 1)
  }
})

test('un errore di sistema non produce invii successivi o download automatici', async () => {
  const sistema = { canShare: () => true, share: async () => { throw Error('Errore di sistema') } }
  await assert.rejects(condividiVariante(pdf, sistema, vietato), /Errore di sistema/)
})

test('La condivisione di una variante di altra impresa non aggiunge una testata ARTECNA', async () => {
  const file = new File(['%PDF-1.4'], 'Variante_01.pdf', {type:'application/pdf'})
  const sistema = {canShare: () => true, share: async d => assert.equal(d.title,'Preventivo di variante')}
  assert.equal(await condividiVariante(file, sistema, vietato), 'condiviso')
})
