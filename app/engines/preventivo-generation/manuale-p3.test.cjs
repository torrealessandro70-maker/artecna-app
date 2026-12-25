/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

function modulo(nome, cartella = __dirname) {
  const file = path.resolve(cartella, nome + '.ts')
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports = {}
  new Function('exports', 'require', outputText)(exports, p => modulo(p, path.dirname(file)))
  return exports
}
/* eslint-enable @typescript-eslint/no-require-imports */
const { cercaNellIndice, cercaRiferimenti, indicizzaRiferimenti, prezzoManuale, totaleManuale, validaManuale, voceDaRiferimento, voceLibera } = modulo('manuale')
const { prezzoListino } = modulo('../price-resolution/politica-prezzi')
const regionale = { codice: 'SIC24_2.1.1', anno: 2024, fonte: 'Regione Sicilia',
  descrizione: 'Fornitura e posa di pavimento in grès', unita_misura: 'm²', prezzo_unitario: 41.305 }
const aziendale = { ...regionale, codice: 'ART_PAV', tipo_prezzo: 'artecna', fonte: 'ARTECNA', prezzo_unitario: 58 }
const memoria = { descrizione: regionale.descrizione, unita_misura: 'mq', prezzo_unitario: 52, fonte: 'lavoro reale ARTECNA' }
const storico = { ...memoria, prezzo_unitario: 66, fonte: 'Storico ARTECNA — preventivo approvato' }
const prezzi = [regionale, aziendale]

test('Codice puntato, incompleto e abbinato al testo. I numeri non vengono concatenati', () => {
  const lista = [{ ...regionale, codice: 'SIC24_2.1.10' }, { ...regionale, codice: 'SIC24_2.11.0' }, regionale]
  for (const q of ['SIC24_2.1.1', 'sic24.2.1.1', 'SIC24 2.1.1', '2.1.1']) {
    assert.deepEqual(cercaRiferimenti(q, lista).map(r => r.codice), ['SIC24_2.1.1', 'SIC24_2.1.10'])
  }
  assert.equal(cercaRiferimenti('sic24_2.1.1 gres', lista)[0], regionale)
  assert.equal(cercaRiferimenti('sic24_2.1.1 marmo', lista).length, 0)
  assert.equal(cercaRiferimenti('ART_PAV', prezzi)[0], aziendale)
  assert.equal(cercaRiferimenti('', prezzi).length, 0)
})

test('Parole in ordine libero, plurali e sinonimi senza perdita delle misure', () => {
  assert.deepEqual(cercaRiferimenti('gres pavimenti', prezzi), [aziendale, regionale])
  const battiscopa = { ...aziendale, descrizione: 'Posa zoccoletto in ceramica da 10 cm' }
  const elenco = [{ ...battiscopa, descrizione: 'Posa battiscopa da 100 cm' }, battiscopa]
  assert.deepEqual(cercaRiferimenti('battiscopa 10 cm', elenco), [battiscopa])
  assert.deepEqual(cercaRiferimenti('battiscopa marmo', elenco), [])
})

test('I filtri separano le fonti e le unità compatibili, eliminando solo copie equivalenti', () => {
  const ml = { ...aziendale, unita_misura: 'ml' }
  const indice = indicizzaRiferimenti([...prezzi, { ...aziendale, id: 'copia' }, ml], [memoria], [storico])
  const cerca = (fonte, um) => cercaNellIndice('posa gres', indice, fonte, um).map(v => v.r)
  assert.deepEqual(cerca('', 'mq'), [storico, aziendale, regionale, memoria])
  assert.deepEqual(cerca('azienda', 'm2'), [aziendale])
  assert.deepEqual(cerca('', 'm'), [ml])
  assert.deepEqual(cerca('memoria'), [memoria])
  assert.deepEqual(cerca('regione', 'cad'), [])
})

test('Memoria verificabile e prezzi positivi. Esclusi web non confermato, stime e voci superate', () => {
  const esclusi = [null, 'Web', 'Stima AI', 'Preventivo AI esportato', 'Fallback', 'Da verificare', 'Prezzo superato']
    .map(fonte => ({ ...memoria, fonte }))
  const confermata = { ...memoria, fonte: 'Web confermato dall’utente' }
  assert.deepEqual(indicizzaRiferimenti([], [...esclusi, confermata]).map(v => v.r), [confermata])
  for (const r of esclusi) assert.throws(() => voceDaRiferimento(r, [], [r], []))
  assert.equal(indicizzaRiferimenti([0, -5, Infinity, NaN].map(prezzo_unitario => ({ ...aziendale, prezzo_unitario }))).length, 0)
  assert.equal(indicizzaRiferimenti([{ ...aziendale, unita_misura: '' }]).length, 0)
})

test('Il prezzo mostrato è quello aggiunto, anche se esistono prezzi storici diversi', () => {
  for (const { r, fonte } of indicizzaRiferimenti(prezzi, [memoria], [storico])) {
    const voce = voceDaRiferimento(r, prezzi, [memoria], [storico])
    assert.equal(voce.prezzo_unitario, prezzoManuale(r, fonte).prezzo)
    assert.equal(voce.prezzo_unitario, r.prezzo_unitario)
    assert.equal(voce.unita_misura, r.unita_misura)
    assert.equal(voce.fonte_prezzo, r.fonte)
    assert.deepEqual(voce.riferimento_scelto, r)
    assert.notEqual(voce.riferimento_scelto, r)
    assert.equal(voce.priceResolution.prezzoUnitarioRisolto, voce.prezzo_unitario)
    assert.equal(voce.priceResolution.sic24Completo, r === regionale)
    assert.equal(voce.priceResolution.ricaricoPercentuale, 0)
    assert.doesNotThrow(() => validaManuale([voce]))
  }
  assert.deepEqual(prezzoManuale(regionale, 'regione'), prezzoListino(regionale))
})

test('Sola posa esclusa dal ricarico, voce libera invariata e correzione senza cambiare la fonte', () => {
  const posa = { ...regionale, descrizione: 'Sola posa di pavimento in grès' }
  const voce = voceDaRiferimento(posa, [posa], [], [])
  assert.equal(voce.priceResolution.sic24Completo, false)
  const libera = voceLibera()
  assert.equal(libera.prezzo_unitario, 0)
  assert.throws(() => validaManuale([libera]))
  voce.prezzo_unitario = 50
  assert.equal(voce.riferimento_scelto.prezzo_unitario, 41.305)
  assert.equal(totaleManuale([voce, { ...libera, prezzo_unitario: 100 }]), 150)
})

test('Il Registro distingue le voci AI dal solo uso del Quaderno ed esclude le varianti dalla riapertura ordinaria', () => {
  const { daQuaderno, origin } = modulo('../../quotes/preferences')
  const manuale = { origine_ai: false, json_voci_ai: [voceLibera()] }
  const conAppunti = { ...manuale, json_voci_ai: [{ ...voceLibera(), quaderno_preventivo_id: 'progetto' }] }
  const conAI = { ...manuale, json_voci_ai: [...conAppunti.json_voci_ai, { ...voceLibera(), daQuadernoAi: true }] }
  assert.equal(daQuaderno(manuale), false)
  assert.equal(daQuaderno(conAppunti), true)
  assert.equal(origin(conAppunti), 'manual')
  assert.equal(origin(conAI), 'ai')
  assert.equal(daQuaderno({ ...conAI, natura: 'integrativo' }), false)
  assert.equal(daQuaderno({ ...conAI, origine_ai: true }), false)
  assert.equal(daQuaderno({ origine_ai: false, json_voci_ai: [] }), false)
})
