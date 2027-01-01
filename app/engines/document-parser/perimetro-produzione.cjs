/* eslint-disable @typescript-eslint/no-require-imports -- Confronto offline con il codice pubblicato. */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { versione } = require('../price-resolution/perimetro-contatori.cjs')

// Versione pubblicata con lettura multifoglio, motore prezzi P3 e Registro.
const pubblicata = file => versione('ae8bcfe861cc952fbb77d69789eca19223264b8c', file)
const attuale = file => fs.readFileSync(path.resolve(__dirname, '../../..', file), 'utf8').replace(/\r\n/g, '\n')

function verificaProduzione(file) {
  const origine = pubblicata(file)
  const corrente = attuale(file)
  if (file !== 'app/engines/document-parser/excel.ts') {
    assert.equal(corrente, origine, file)
    return
  }
  // Il solo riconoscimento del fondo offerta cambia per il modello neutro.
  // preventivo-artecna.test.cjs verifica entrambi i modelli e il caso esterno.
  const parti = src => {
    const inizio = src.indexOf('  // Il modello ARTECNA contiene rate e condizioni')
    const fine = src.indexOf('  const origine = XLSX.utils.decode_range', inizio)
    assert(inizio > 0 && fine > inizio)
    return [src.slice(0, inizio), src.slice(fine)]
  }
  assert.deepEqual(parti(corrente), parti(origine), file)
}
module.exports = { pubblicata, attuale, verificaProduzione }
