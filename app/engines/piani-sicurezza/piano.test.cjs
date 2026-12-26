/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
require('../preventivo-generation/supporto-tsx.cjs')
const { creaBozza, documento, redazione, salvaCopia, apriCopia, schede } = require('./piano.ts')
const fonti = {
  campi: { cantiere: 'Cantiere campione', impresa: 'Impresa demo', lavorazioni: 'Rasatura', presenze: 'Operaio A', periodo: 'Dicembre' },
  fonti: ['Registro', 'Rapportini'], avvisi: ['Verificare presenze'], tecnico: 'Contesto riservato al modello',
}

for (const tipo of ['pos', 'pimus']) {
  test(tipo + ' mantiene i dati, senza incarichi dedotti, né proposta non confermata in stampa', () => {
    const b = creaBozza(tipo, fonti)
    b.proposta = redazione({ sintesi: 'Sintesi preliminare', sezioni: [{ titolo: 'Fasi', testo: 'Esempio' }], verifiche: ['Da chiarire?'] })
    const d = documento(tipo, b, fonti)
    const voci = d.sezioni.flatMap(s => s.righe)
    for (const valore of Object.values(fonti.campi)) assert.ok(voci.some(r => r.valore === valore))
    assert.ok(voci.some(r => r.etichetta.startsWith('Presenze storiche')))
    assert.equal(voci.filter(r => r.valore === 'Operaio A').length, 1)
    assert.ok(voci.some(r => /prepost/i.test(r.etichetta) && r.valore === ''))
    assert.ok(!JSON.stringify(d).includes('Sintesi preliminare'))
    assert.ok(!JSON.stringify(d).includes(fonti.tecnico))
    b.campi.redazione = b.proposta
    b.proposta = ''
    const inserito = documento(tipo, b, fonti)
    assert.ok(inserito.sezioni.some(s => s.righe.some(r => r.valore.includes('Da chiarire?'))))
    assert.equal(fonti.campi.redazione, undefined)
    const keys = schede[tipo].flatMap(s => s.campi.map(([k]) => k))
    assert.equal(new Set(keys).size, keys.length)
    assert.equal(keys.includes('ancoraggi'), tipo === 'pimus')
    assert.equal(keys.includes('rspp'), tipo === 'pos')
  })
  test(tipo + ' riapre una copia locale solo sul cantiere e sul tipo corretti', () => {
    const b = creaBozza(tipo, fonti)
    b.campi.note = 'Nota corretta'
    b.proposta = 'Proposta ancora in esame'
    if (tipo === 'pos') b.fasi.push({ rischi: 'Fase successiva' })
    const raw = salvaCopia(tipo, 'sito-1', b, fonti)
    const riaperta = apriCopia(raw, tipo, 'sito-1', fonti.campi.cantiere)
    assert.deepEqual(riaperta.bozza, b)
    assert.deepEqual(riaperta.fonti, fonti.fonti)
    assert.deepEqual(riaperta.avvisi, fonti.avvisi)
    assert.throws(() => apriCopia(raw, tipo, 'sito-2', fonti.campi.cantiere))
    assert.throws(() => apriCopia(raw, tipo === 'pos' ? 'pimus' : 'pos', 'sito-1', fonti.campi.cantiere))
    assert.equal(apriCopia(raw, tipo, 'sito-1', 'Nuovo nome').bozza.campi.cantiere, 'Nuovo nome')
    for (const extra of [{ hacker: true }, { note: 123 }, { note: { testo: 'non valido' } }]) {
      const file = JSON.parse(raw)
      Object.assign(file.bozza.campi, extra)
      assert.throws(() => apriCopia(JSON.stringify(file), tipo, 'sito-1', 'nome'))
    }
  })
}
