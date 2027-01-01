/* eslint-disable @typescript-eslint/no-require-imports -- Esecuzione isolata della conversione reale, fino alla prima scrittura. */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')

const pagina = fs.readFileSync(path.resolve(__dirname, '../../page.tsx'), 'utf8')
const inizio = pagina.indexOf('const generaPreventivoDaDocumentoAnalizzato =')
const fine = pagina.indexOf('  const { data: preventivoDocumentoCreato', inizio)
assert(inizio >= 0 && fine > inizio)
const sorgente = pagina.slice(inizio, fine)
assert.deepEqual(sorgente.match(/\b\w+\(supabase\b/g), ['leggiCatalogo(supabase', 'leggiStoricoPrezzi(supabase'])
assert.doesNotMatch(sorgente, /\bsupabase\s*\.|\bfetch\s*\(/)
const codice = ts.transpileModule(sorgente + `
  return { vociRisolte, preventivoRevision, vociDocumento, totalePreventivoDocumento }
}
globalThis.run = generaPreventivoDaDocumentoAnalizzato
`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText

module.exports = function conversione(load) {
  const motore = load(path.resolve(__dirname, '../price-resolution/motore-prezzi.ts'))
  const bozza = load(path.resolve(__dirname, '../price-resolution/proposte-documento.ts'))
  const preventivo = load(path.join(__dirname, 'index.ts'))
  const { controlloRichiesto } = load(path.resolve(__dirname, '../document-parser/controllo-computo.ts'))
  return async (vociAnalizzate, prezziario, file = { name: 'fixture.xlsx' }, storico = []) => {
    const supabase = Object.freeze({})
    const letture = []
    const contesto = {
      supabase, vociAnalizzate, nomeFileAnalisiDocumento: file.name, fileAnalisiDocumento: file,
      analisiPreventivoRef: { current: { pronta: true, file, sopralluogoId: 'offline' } },
      richiedi: azione => azione === 'creaPreventivo', utente: { id: 'operatore' },
      alert: messaggio => { throw Error(messaggio) },
      leggiCatalogo: async (db, ordine, utente) => {
        assert.equal(db, supabase)
        assert.equal(ordine, 'descrizione')
        assert.equal(utente, 'operatore')
        letture.push('listino')
        return prezziario
      },
      leggiStoricoPrezzi: async db => {
        assert.equal(db, supabase)
        letture.push('storico')
        return storico
      },
      memoriaPrezziValidi: [], controlloRichiesto,
      creaMotorePrezzi: motore.creaMotorePrezzi,
      preparaBozzaDocumento: bozza.preparaBozzaDocumento,
      createPreventivoRevision: preventivo.createPreventivoRevision,
    }
    vm.runInNewContext(codice, contesto)
    const risultato = await contesto.run({ id: 'offline' })
    assert.deepEqual(letture, ['listino', 'storico'])
    return risultato
  }
}
