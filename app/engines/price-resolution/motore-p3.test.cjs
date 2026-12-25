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

const { creaMotorePrezzi, riferimentiSopralluogo } = modulo('./motore-prezzi')
const { impostaRicarico, ricaricoSic24, scegliPrezzo, verificaRipetizioni } = modulo('./scelta-prezzo')
const { sic24Completo, prezzoConRicarico } = modulo('./politica-prezzi')
const { voceDaRiferimento } = modulo('../preventivo-generation/manuale')
const { matchDocumentRowPrice } = modulo('../document-parser/price-mapper')
const { leggiRispostaIntegrativa } = modulo('../preventivo-generation/contesto')
const { preparaBozzaDocumento, statoPrezzoDocumento } = modulo('./proposte-documento')
const { preparaInputStimeDocumento, creaChunkStimeDocumento, validaInputStimeDocumento, completaBozzaConStime } = modulo('./stima-documento-ai')
const descrizione = 'Isolamento termico in lana di roccia'
const richiesta = { descrizione, unitaMisura: 'm²', quantita: 2 }
const voce = { descrizione, unita_misura: 'mq', quantita: 2, bozzaDocumento: true }
const sic = { descrizione, unita_misura: 'mq', codice: 'SIC24_11.2.1', prezzo_unitario: 20, fonte: 'Regione Sicilia' }
const listino = { ...sic, codice: 'ART_A', prezzo_unitario: 43, tipo_prezzo: 'artecna', fonte: 'ARTECNA' }
const memoria = { ...voce, prezzo_unitario: 38, fonte: 'Lavoro reale ARTECNA' }
const storico = { ...voce, prezzo_unitario: 61, fonte: 'Storico ARTECNA — preventivo approvato' }
const motore = creaMotorePrezzi([sic], [], [])
const daBozza = (v, input = richiesta) => ({ ...voce, ...v(input) })

test('Documento, sopralluogo, scelta manuale e nuova variante partono dalla stessa base SIC24', () => {
  const variante = leggiRispostaIntegrativa({ voci: [{ ...voce, operazione: 'nuova' }] }, { voci: [] }, [sic])
  for (const base of [daBozza(motore), daBozza(motore, { ...richiesta, prezzoAi: 25 }),
    voceDaRiferimento(sic, [sic], [], []), variante[0]]) {
    assert.equal(base.prezzo_unitario, 20)
    const scelta = impostaRicarico(base, true)
    assert.equal(scelta.prezzo_unitario, 25)
    assert.equal(scelta.priceResolution.prezzoBase, 20)
    assert.equal(impostaRicarico(JSON.parse(JSON.stringify(scelta)), true).prezzo_unitario, 25)
    assert.equal(impostaRicarico(scelta, false).prezzo_unitario, 20)
    assert.equal(base.prezzo_unitario, 20)
  }
  assert.equal(prezzoConRicarico(1.004), 1.26)
})

test('Un prezzo originale resta distinto dalla tariffa di confronto, anche se coincide', () => {
  for (const prezzoDocumento of [17, 20, 25, -5]) {
    const risolto = daBozza(motore, { ...richiesta, prezzoDocumento })
    const [riga] = preparaBozzaDocumento([risolto], [sic])
    assert.equal(riga.prezzo_unitario, prezzoDocumento)
    assert.equal(statoPrezzoDocumento(riga), 'prezzo_documento')
    assert.equal(riga.priceResolution.alternative[0].prezzo, 20)
    assert.equal(impostaRicarico(riga, true), riga)
    assert.equal(preparaInputStimeDocumento([riga], []).righe.length, 0)
  }
})

test('Storico, listino aziendale, SIC24 e memoria in ordine di priorità anche con progressivo privato', () => {
  for (const [catalogo, mem, passati, atteso] of [
    [[sic, listino], [memoria], [storico], 61],
    [[sic, listino], [memoria], [], 43],
    [[sic], [memoria], [], 20],
    [[], [memoria], [], 38],
  ]) {
    const r = creaMotorePrezzi(catalogo, mem, passati)({ ...richiesta, codice: '38.1', prezzoAi: 88 })
    assert.equal(r.prezzo_unitario, atteso)
    assert.equal(!!ricaricoSic24(r), atteso === 20)
  }
})

test('Tariffe discordanti su riferimenti equivalenti prevalgono su fonti inferiori e stime', () => {
  const archivio = [...Array.from({ length: 8 }, (_, i) => ({ ...storico, codice: 'A' + i })),
    { ...storico, codice: 'Z', prezzo_unitario: 63 }]
  for (const dati of [archivio, [...archivio].reverse()]) {
    const r = daBozza(creaMotorePrezzi([sic, listino], [memoria], dati), { ...richiesta, prezzoAi: 99 })
    assert.equal(r.prezzo_unitario, 0)
    assert.equal(r.priceResolution.status, 'suggested')
    assert.equal(preparaInputStimeDocumento([r], [sic]).righe.length, 0)
    const alternativa = r.priceResolution.alternative.find(a => a.prezzo === 63)
    assert.ok(alternativa)
    const scelta = scegliPrezzo(r, alternativa)
    assert.equal(scelta.prezzo_unitario, 63)
    assert.equal(ricaricoSic24(scelta), null)
    assert.equal(scegliPrezzo(r, { ...alternativa, unita: 'mc' }), r)
  }
})

test('Nessuna maggiorazione a manodopera, contratto, prezzo digitato o base già modificata', () => {
  for (const descrizione of ['Sola posa di infissi', 'Manodopera specializzata', 'Operaio qualificato', 'Posa in opera di porte'])
    assert.equal(sic24Completo({ ...sic, descrizione }), false)
  const r = daBozza(motore)
  for (const override of [{ operazione: 'aumento' }, { prezzo_unitario: 24 }, { priceResolutionInvalidated: true },
    { priceResolution: { ...r.priceResolution, manodoperaSic24: { prezzoManodopera: 9 } } }])
    assert.equal(ricaricoSic24({ ...r, ...override }), null)
  const [rettifica] = leggiRispostaIntegrativa({ voci: [{ ...voce, operazione: 'riduzione', riferimento_preventivo_lavorazione_id: 'p' }] },
    { voci: [{ ...voce, id: 'p', prezzo_unitario: 71 }] }, [sic])
  assert.equal(rettifica.prezzo_unitario, 71)
  assert.equal(rettifica.quantita, -2)
  assert.equal(rettifica.priceResolution, undefined)
})

test('Unità diverse e sola posa senza quota certificata non ereditano il prezzo completo', () => {
  assert.equal(motore({ ...richiesta, unitaMisura: 'mc' }).prezzo_unitario, 0)
  assert.equal(motore({ ...richiesta, unitaMisura: '' }).prezzo_unitario, 0)
  const fornitura = creaMotorePrezzi([{ ...sic, descrizione: 'Fornitura e posa di piastrelle in gres' }], [], [])
  assert.equal(fornitura({ ...richiesta, descrizione: 'Sola posa di piastrelle in gres' }).prezzo_unitario, 0)
})

test('Una stima senza riscontro rimane fuori totale e la memoria non confermata è esclusa', () => {
  const fonti = [null, '', 'Web da verificare', 'Stima AI', 'Preventivo AI esportato', 'Annullato', 'Prezzo non verificato']
  const r = creaMotorePrezzi([], fonti.map(fonte => ({ ...memoria, fonte })), [])({ ...richiesta, prezzoAi: 80 })
  assert.equal(r.prezzo_unitario, 0)
  assert.equal(r.priceResolution.valutazioneAi, 80)
  assert.equal(r.priceResolution.matched, false)
  const scelta = scegliPrezzo({ ...voce, ...r }, { prezzo: 80, unita: 'mq', descrizione, fonte: 'Stima AI', sic24Completo: false }, true)
  assert.equal(scelta.prezzo_unitario, 80)
  assert.equal(scelta.priceResolution.matched, false)
  assert.equal(ricaricoSic24(scelta), null)
})

test('Anche il parser esclude i pareggi e rispetta il prezzo scritto nel documento', () => {
  const ref = { ...richiesta, prezzoUnitario: 20 }
  const r = { ...richiesta, id: 'r' }
  assert.equal(matchDocumentRowPrice(r, [ref]).prezzoUnitario, 20)
  assert.equal(matchDocumentRowPrice({ ...r, prezzoUnitario: 14 }, [ref]).prezzoUnitario, 14)
  assert.equal(matchDocumentRowPrice(r, [ref, { ...ref, prezzoUnitario: 22 }]).prezzoUnitario, undefined)
})

test('Controllo ripetizioni a quantità invariata e ricerca pertinente oltre le prime 1000 voci', () => {
  const dati = Array.from({ length: 1001 }, () => ({ ...sic, descrizione: 'Pittura ai silicati' }))
  assert.equal(riferimentiSopralluogo('Isolamento con lana di roccia', [...dati, sic])[0].codice, sic.codice)
  assert.deepEqual(verificaRipetizioni([voce, { ...voce, unita_misura: 'm²' }, { ...voce, quantita: 3 }]), [undefined, 1, undefined])
})

test('Oltre 50 prezzi mancanti, invii da sei e nessuna rivalutazione di storni o prezzi noti', async () => {
  const vuota = daBozza(creaMotorePrezzi([], [], []))
  const pronta = daBozza(motore)
  const storno = { ...vuota, quantita: -2 }
  const righe = [pronta, storno, ...Array.from({ length: 55 }, () => ({ ...vuota }))]
  const input = preparaInputStimeDocumento(righe, [])
  assert.equal(input.righe.length, 55)
  assert.throws(() => validaInputStimeDocumento(input))
  const lotti = creaChunkStimeDocumento(input)
  assert.deepEqual(lotti.map(c => c.input.righe.length), [6, 6, 6, 6, 6, 6, 6, 6, 6, 1])
  assert.equal(lotti[0].input.perimetro_lavorazioni[1].quantita, -2)
  const risultato = await completaBozzaConStime(righe, [], async () => { throw Error('offline') })
  assert.deepEqual(risultato.slice(0, 2), [pronta, storno])
  assert.ok(risultato[2].erroreStimaDocumento)
})

test('Analisi AI esplicita, prezzo e fonte vincolati alle evidenze, nessun prezzo certificato per errore', () => {
  const { preparaAnalisiPrezzo, applicaAnalisiPrezzo, validaInputAnalisi } = modulo('./ai-price-analyst')
  const { input } = preparaAnalisiPrezzo(richiesta, [sic, { ...sic, codice: 'SIC24_11.2.2', prezzo_unitario: 22 }], [], [])
  validaInputAnalisi(input)
  assert.equal(input.sic24.length, 2)
  const output = {
    esito: 'proposta', prezzo_proposto: 20, unita_misura: 'm2', fonte_principale: input.sic24[0].id,
    fonti_considerate: input.sic24.map(({ id, fonte, codice, prezzo }) => ({ id, fonte, codice, prezzo })),
    motivazione: 'Due riferimenti coerenti.', confidence: 'media', avvertenze: [],
  }
  const scelta = applicaAnalisiPrezzo(voce, input, output)
  assert.equal(scelta.prezzo_unitario, 20)
  assert.equal(scelta.priceResolution.matched, false)
  assert.match(scelta.fonte_prezzo, /Proposta AI/)
  assert.equal(impostaRicarico(scelta, true).prezzo_unitario, 25)
  assert.throws(() => applicaAnalisiPrezzo(voce, input, { ...output, prezzo_proposto: 25 }))
})

test('La media degli avvisi esclude altre unità e memorie non confermate', () => {
  const { creaConfrontoMemoria } = modulo('./revisione-ai')
  const confronta = creaConfrontoMemoria([memoria, { ...memoria, prezzo_unitario: 40 },
    { ...memoria, prezzo_unitario: 150, unita_misura: 'mc' }, { ...memoria, fonte: 'Stima AI', prezzo_unitario: 100 }])
  assert.equal(confronta(descrizione, 'm²'), 39)
  assert.equal(confronta(descrizione, 'm³'), 150)
  assert.equal(confronta(descrizione, 'ml'), null)
})
