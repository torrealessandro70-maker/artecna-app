/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
require('../preventivo-generation/supporto-tsx.cjs')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { esamina, conEsame, sostanziale, registroVuoto } = require('./controlli.ts')
const { creaBozza, schede, fase, documento, salvaCopia, apriCopia } = require('./piano.ts')
const fonti = { campi: { cantiere: 'Cantiere di prova' }, avvisi: ['Verifica i riferimenti.'], fonti: ['Registro'], tecnico: '' }
for (const tipo of ['pos','pimus']) {
  test(tipo + ' non è pronto con i soli campi e richiede riscontri espliciti dopo la riapertura', () => {
    const b = creaBozza(tipo, fonti)
    const controlla = (conferme = {}, registro = registroVuoto) => esamina(tipo, b, registro, conferme)
    assert.ok(controlla().mancanti.length > 10)
    for (const [k, nome] of schede[tipo].flatMap(s => s.campi)) {
      if (!['data','scadenza','note'].includes(k)) b.campi[k] = nome + ' di prova'
    }
    if (tipo === 'pos') b.fasi = [Object.fromEntries(fase.campi.map(([k, nome]) => [k, nome + ' di prova']))]
    assert.deepEqual(controlla().mancanti, [])
    assert.equal(controlla().pronto, false)
    const voci = controlla().verifiche.map(v => v.id)
    const si = Object.fromEntries(voci.map(k => [k, true]))
    assert.equal(controlla(si).pronto, false)
    b.riscontri = Object.fromEntries(voci.map(k => [k, 'Verbale di prova, revisionato il 20/11/2026']))
    assert.equal(controlla().pronto, false)
    assert.equal(controlla(si).pronto, true)
    const d = conEsame(documento(tipo, b, fonti), controlla(si), b.campi.referente)
    assert.equal(d.pronto, true)
    assert.doesNotMatch(JSON.stringify(d), /Da completare|Controllo aperto|conforme|idoneo/i)
    assert.equal(controlla(si, { totale: 1, aperti: 1, avvisi: 1 }).pronto, false)
    const copia = JSON.parse(salvaCopia(tipo, 'sito', b, fonti))
    copia.bozza.pronto = true
    copia.bozza.conferme = si
    const letto = apriCopia(JSON.stringify(copia), tipo, 'sito', b.campi.cantiere)
    assert.equal(letto.bozza.pronto, undefined)
    assert.equal(letto.bozza.conferme, undefined)
    assert.equal(esamina(tipo, letto.bozza, registroVuoto, {}).pronto, false)
    b.campi.redazione = 'Una sintesi da valutare.'
    assert.equal(controlla(si).pronto, false)
    b.campi.redazione = ''
    b.proposta = 'Una proposta da verificare.'
    assert.equal(controlla(si).pronto, false)
    b.proposta = ''
    b.campi.data = '31/02/2026'
    assert.equal(controlla(si).pronto, false)
    b.campi.data = '30/01/2026'
    b.campi.scadenza = '2026-01-29'
    assert.ok(controlla(si).mancanti.includes('La verifica precede la data del piano'))
    b.campi.scadenza = '2026-01-31'
    assert.equal(controlla(si).pronto, true)
    b.campi.redazione = 'Sopralluogo completato\n\nVerifiche aperte\n• Chi è il preposto?'
    assert.ok(controlla(si).mancanti.some(s => s.includes('sintesi AI')))
    b.campi.redazione = ''
    if (tipo === 'pos') b.fasi[0].rischi = 'Da verificare'
    else b.campi.ancoraggi = 'Non applicabile'
    assert.equal(controlla(si).pronto, false)
  })
}
test('i segnaposto non possono risolvere controlli o ruoli', () => {
  for (const s of ['', 'Da integrare', 'Ok', 'N.D.', 'xxx', '?', 'Da verificare con il collega', 'Non applicabile', 'Da completare'])
    assert.equal(sostanziale(s, 'datore'), false)
  assert.equal(sostanziale('Non applicabile', 'psc'), false)
  assert.equal(sostanziale('Non applicabile per il motivo documentato in nota 3', 'psc'), true)
  for (const s of ['Carichi non determinati', 'Disegno da acquisire', 'Progetto non documentato', 'Dati aziendali\nDa verificare', 'Firma in attesa di conferma'])
    assert.equal(sostanziale(s), false)
})

test('le sospensioni e le lacune nei documenti dello stesso sito richiedono riscontri aggiornati separati', () => {
  const { estraiCampi } = require('./estrai.ts')
  const { datiAzienda, creaModello } = require('./modello.ts')
  const testo = [
    'Impresa: Edile di prova', 'Montaggio e uso sospesi.',
    'Disegno firmato non acquisito.', 'Nessun esito favorevole registrato.',
    'Kit di recupero non disponibile.', 'Rapporto rumore e vibrazioni non risulta acquisito.',
    'PSC non acquisito.', 'SDS non acquisite.',
  ].join('\n')
  const fonte = { nome: 'esempio.txt', ...estraiCampi('pimus', testo, {}) }
  const b = creaBozza('pimus', fonti)
  const esiti = (conferme = {}) => esamina('pimus', b, registroVuoto, conferme).verifiche.filter(v => v.daDocumento)
  b.letture = [creaModello([datiAzienda(testo)], 'pimus', '')]
  assert.equal(esiti().length, 0)
  b.letture = [fonte, fonte]
  assert.equal(esiti().length, 7)
  const si = { sospensione: true }
  b.riscontri = { sospensione: 'Problema non risolto, nota 123' }
  assert.equal(esiti(si)[0].confermato, false)
  b.riscontri.sospensione = 'Esito documentato, comunicazione n. 12 del 4/6/2026'
  assert.equal(esiti(si)[0].confermato, true)
  assert.equal(esiti(si).filter(v => !v.confermato).length, 6)
  const copia = apriCopia(salvaCopia('pimus','sito',b,fonti),'pimus','sito',b.campi.cantiere)
  assert.equal(copia.bozza.riscontri.sospensione, b.riscontri.sospensione)
  assert.equal(esamina('pimus', copia.bozza, registroVuoto, {}).verifiche.filter(v => v.daDocumento && !v.confermato).length, 7)
  const altro = estraiCampi('pos', 'Disegno depositato.\nPSC non acquisito.', {})
  assert.equal(altro.avvisi.some(a => a.includes('Elaborati')), false)
})
