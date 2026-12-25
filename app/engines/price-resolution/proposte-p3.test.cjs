/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const cache = new Map()
function modulo(nome, cartella = __dirname) {
  const base = path.resolve(cartella, nome)
  const file = fs.existsSync(base + '.ts') ? base + '.ts' : path.join(base, 'index.ts')
  if (cache.has(file)) return cache.get(file)
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports = {}
  cache.set(file, exports)
  new Function('exports', 'require', outputText)(exports,
    p => p.startsWith('.') ? modulo(p, path.dirname(file)) : require(p))
  return exports
}
/* eslint-enable @typescript-eslint/no-require-imports */

const { creaIndiceRiferimentiLocali, riferimentiLocaliDaVerificare } = modulo('riferimenti-locali')
const { preparaBozzaDocumento, statoPrezzoDocumento, riepilogoPrezziDocumento } = modulo('proposte-documento')
const voce = {
  descrizione: 'Fornitura e posa di pavimento in gres', unita_misura: 'mq', quantita: 5, prezzo_unitario: 0,
  priceResolution: { strategy: 'no_match', matched: false, status: 'unresolved' },
}
const azienda = {
  descrizione: voce.descrizione, unita_misura: 'm²', prezzo_unitario: 35, fonte: 'ARTECNA', tipo_prezzo: 'artecna',
}
const sic24 = {
  descrizione: voce.descrizione, unita_misura: 'm2', prezzo_unitario: 27.1,
  fonte: 'Regione Sicilia', codice: 'SIC24_11.1.1',
}
const storico = { ...azienda, fonte: 'Storico ARTECNA — preventivo approvato', prezzo_unitario: 32 }
const memoria = { ...azienda, fonte: 'lavoro reale ARTECNA', prezzo_unitario: 28 }
const prepara = (v, prezzi, mem = [], stor = []) => preparaBozzaDocumento([v], prezzi, mem, stor)[0]
const cerca = (v, prezzi, stor = [], mem = []) =>
  riferimentiLocaliDaVerificare(v, creaIndiceRiferimentiLocali(prezzi, stor, mem))

test('Fonti ordinate per storico, azienda, SIC24 e memoria, conservando il prezzo di ciascuna', () => {
  const opzioni = [sic24, azienda]
  const elenco = cerca(voce, opzioni, [storico], [memoria])
  assert.deepEqual(elenco.map(r => r.prezzo), [32, 35, 27.1, 28])
  for (const [listino, mem, stor, atteso] of [
    [opzioni, [memoria], [storico], 32], [opzioni, [memoria], [], 35],
    [[sic24], [memoria], [], 27.1], [[], [memoria], [], 28],
  ]) {
    const bozza = prepara(voce, listino, mem, stor)
    assert.equal(bozza.prezzo_unitario, atteso)
    assert.equal(bozza.propostaPrezzoDocumento.prezzo_base, atteso)
    assert.equal(bozza.propostaPrezzoDocumento.ricarico, 0)
    assert.equal(bozza.propostaPrezzoDocumento.sic24Completo, atteso === 27.1)
    assert.equal(statoPrezzoDocumento(bozza), 'proposta_locale')
    assert.deepEqual(prepara(bozza, listino, mem, stor), bozza)
  }
  assert.equal(voce.prezzo_unitario, 0)
})

test('Un ricarico esplicito SIC24 conserva la proposta originaria e la sua identità', () => {
  const bozza = prepara(voce, [sic24])
  const p = bozza.propostaPrezzoDocumento
  const conRicarico = { ...bozza, prezzo_unitario: 33.88, propostaPrezzoDocumento: { ...p, ricarico: 25 } }
  assert.equal(statoPrezzoDocumento(conRicarico), 'proposta_locale')
  assert.equal(statoPrezzoDocumento({ ...conRicarico, prezzo_unitario: 33.89 }), 'modificato_utente')
  assert.equal(p.prezzo_proposto, 27.1)
  assert.equal(p.codice_riferimento, sic24.codice)
})

test('Prezzo del computo distinto dalla proposta, correzioni manuali e prezzi già risolti intatti', () => {
  const originale = { ...voce, prezzo_unitario: 18.163, fonte_prezzo: 'Documento originale' }
  const manuale = { ...originale, prezzo_unitario: 17, priceResolutionInvalidated: true }
  const affidabile = { ...voce, prezzo_unitario: 31, priceResolution: {
    matched: true, strategy: 'exact_code', confidence: 1, prezzoUnitarioRisolto: 31,
  } }
  const voci = preparaBozzaDocumento([originale, manuale, affidabile], [azienda], [memoria], [storico])
  assert.deepEqual(voci.map(v => v.prezzo_unitario), [18.163, 17, 31])
  assert.ok(voci.every(v => !v.propostaPrezzoDocumento))
  const s = riepilogoPrezziDocumento(voci)
  assert.equal(s.prezzo_documento, 1)
  assert.equal(s.modificato_utente, 1)
  assert.equal(s.prezzo_affidabile, 1)
})

test('La sesta tariffa discordante impedisce la selezione anche se il pannello visualizza al massimo cinque righe', () => {
  const listino = Array.from({ length: 6 }, (_, i) => ({
    ...azienda, codice: 'ART-' + i, prezzo_unitario: i === 5 ? 41 : 35,
  }))
  const righe = [...listino, { ...listino[1], unita_misura: 'mq' }]
  const suggerimenti = cerca(voce, righe)
  assert.equal(suggerimenti.length, 5)
  assert.ok(suggerimenti.some(r => r.prezzo === 41))
  assert.deepEqual(suggerimenti, cerca(voce, [...righe].reverse()))
  for (const prezzi of [righe, righe.reverse()]) {
    const esito = prepara(voce, [...prezzi, sic24], [memoria])
    assert.equal(esito.prezzo_unitario, 0)
    assert.equal(esito.priceResolution.status, 'suggested')
    assert.deepEqual(esito.priceResolution.alternative.map(a => a.prezzo), [35, 41])
    assert.ok(esito.priceResolution.alternative.every(a => a.sic24Completo === false))
    assert.equal(esito.propostaPrezzoDocumento, undefined)
  }
})

test('Non aggira una richiesta di scelta e non fa la media di prezzi storici discordanti', () => {
  const daScegliere = { ...voce, priceResolution: { matched: false, status: 'suggested', strategy: 'no_match' } }
  assert.equal(prepara(daScegliere, [azienda]).prezzo_unitario, 0)
  assert.equal(cerca(daScegliere, [azienda]).length, 1)
  const stor = [storico, { ...storico, prezzo_unitario: 42 }]
  const mem = [memoria, { ...memoria, prezzo_unitario: 80 }]
  for (const risultato of [prepara(voce, [azienda], [memoria], stor), prepara(voce, [], mem)]) {
    assert.equal(risultato.prezzo_unitario, 0)
    assert.equal(risultato.priceResolution.status, 'suggested')
  }
})

test('Conflitti tecnici, codici diversi, U.M. errate e importi non validi esclusi dai riferimenti', () => {
  const errate = [
    { ...azienda, descrizione: 'Sola posa di pavimento in gres' },
    { ...azienda, descrizione: 'Fornitura e posa di pavimento in legno' },
    { ...azienda, descrizione: 'Demolizione di pavimento in gres' },
    { ...azienda, unita_misura: 'mc' }, { ...azienda, unita_misura: '' },
    ...[Infinity, NaN, 0, -12].map(prezzo_unitario => ({ ...azienda, prezzo_unitario })),
  ]
  assert.deepEqual(cerca(voce, errate), [])
  assert.equal(prepara(voce, errate).prezzo_unitario, 0)
  assert.deepEqual(cerca({ ...voce, codice: 'SIC24_11.1.2' }, [sic24]), [])
  assert.equal(prepara({ ...voce, codice: 'SIC24.11.1.1' }, [sic24]).prezzo_unitario, 27.1)
  const spessore = { ...voce, descrizione: 'Posa di pannello XPS spessore 10 cm' }
  assert.equal(prepara(spessore, [{ ...azienda, descrizione: 'Posa di pannello XPS spessore 5 cm' }]).prezzo_unitario, 0)
  assert.equal(prepara({ ...voce, descrizione: 'Sola posa di pavimento in gres' }, [sic24]).prezzo_unitario, 0)
})

test('Deduplica e scarta fonti dubbie anche quando risultano in memoria', () => {
  const mem = ['Web', 'Fallback', 'da verificare', 'Stima AI', 'Prezzo non verificato'].map(fonte => ({ ...memoria, fonte }))
  assert.deepEqual(cerca(voce, [], [], mem), [])
  assert.equal(prepara(voce, [], mem).prezzo_unitario, 0)
  const indice = creaIndiceRiferimentiLocali([azienda, { ...azienda, unita_misura: 'mq' }])
  assert.equal(riferimentiLocaliDaVerificare(voce, indice).length, 1)
  assert.equal(prepara(voce, [], [memoria, memoria]).prezzo_unitario, 28)
})

test('Unicità di costo per prestazioni composte e quantità da verificare', () => {
  const composita = { ...voce, descrizione: 'Fornitura e posa impianto elettrico completo' }
  for (const v of [composita, { ...voce, quantita: 0 }, { ...voce, quantita: undefined }]) {
    assert.equal(prepara(v, [{ ...azienda, descrizione: v.descrizione }]).prezzo_unitario, 0)
  }
})

test('Un numero privato permette il confronto descrittivo senza diventare un codice regionale', () => {
  const lavoro = { ...voce, codice: '38.1' }
  const elenco = cerca(lavoro, [sic24])
  assert.equal(elenco.length, 1)
  assert.ok(elenco[0].avvisi.some(a => a.includes('numero interno')))
  const proposta = prepara(lavoro, [sic24])
  assert.equal(proposta.codice, '38.1')
  assert.equal(proposta.priceResolution.matched, false)
  assert.equal(proposta.propostaPrezzoDocumento.codice_riferimento, 'SIC24_11.1.1')
  assert.equal(proposta.prezzo_unitario, 27.1)
  assert.deepEqual(cerca(lavoro, [{ ...sic24, descrizione: 'Rimozione del pavimento in gres' }]), [])
  assert.deepEqual(cerca(lavoro, [{ ...sic24, codice: '38.2' }]), [])
})

test('Il riferimento locale abilita il ricarico solo per il SIC24 completo. Lo schema AI rimane invariato', () => {
  const { preparaInputStimeDocumento, validaInputStimeDocumento } = modulo('stima-documento-ai')
  const riferimenti = cerca(voce, [sic24, azienda], [storico], [memoria])
  assert.deepEqual(riferimenti.map(r => r.sic24Completo), [false, false, true, false])
  const input = preparaInputStimeDocumento([{ ...voce, bozzaDocumento: true }], [sic24])
  const [ref] = input.righe[0].riferimenti
  assert.equal(ref.prezzo, sic24.prezzo_unitario)
  assert.ok(!('sic24Completo' in ref))
  assert.doesNotThrow(() => validaInputStimeDocumento(JSON.parse(JSON.stringify(input))))
  const ambigua = prepara(voce, [sic24, { ...sic24, prezzo_unitario: 19 }])
  assert.equal(preparaInputStimeDocumento([ambigua], [sic24]).righe.length, 0)
})
