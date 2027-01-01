/* eslint-disable @typescript-eslint/no-require-imports -- Verifiche di regressione offline. */
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

// Versione pubblicata ae8bcfe861cc. Proteggiamo i componenti condivisi
// anche in un checkout senza la cronologia delle successive modifiche grafiche.
const impronte = {
  'ListinoArtecnaPanel.tsx': '0b1dcd7d2e8f71c2a2de5c83ca62f903edbbc281c901404aa3b8b2f4117627db',
  'PrezzarioSic24Panel.tsx': 'd8f1c9124837748d18fdece018cfaf92b314cc0d2703813a07129d66c5bc870c',
  'AnalisiPrezzoVoce.tsx': '27837c2eef578cfa79a7fd6a9a9bcd568f8d8ed9de5b610871c1d3b9171b78ec',
  'PrezzoWebVoce.tsx': '70d7c8703875d13b0ffda789c32d3a18baab0c8ef20391cef8f2bb2eff2a625a',
}
function verificaTesto(testo, atteso, nome) {
  assert(testo.trim(), nome)
  assert.equal(createHash('sha256').update(testo.replace(/\r\n/g, '\n')).digest('hex'), atteso, nome)
}
function verificaPannello(file) {
  verificaTesto(fs.readFileSync(path.join(__dirname, file), 'utf8'), impronte[file], file)
}
module.exports = { verificaTesto, verificaPannello }
