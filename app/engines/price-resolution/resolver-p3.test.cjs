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

const { createPriceResolver, resolvePrice, normalizeUnitOfMeasure, normalizePriceCode } = modulo('index')
const { incompatibilitaPrestazione } = modulo('strategies/compatibilita')
const query = { codice: 'SIC24_1.10.2', descrizione: 'Posa di pavimento in gres', unitaMisura: 'mq', quantita: 10 }
const item = { id: '1', codice: query.codice, descrizione: query.descrizione, unita_misura: 'm²', prezzo_unitario: 25 }
const nonApplicato = r => {
  assert.equal(r.matched, false)
  assert.equal(r.prezzoUnitario, undefined)
  assert.equal(r.matchedItem, undefined)
  assert.ok(r.reasons.length)
}

test('Tariffa esatta con U.M. equivalente, senza duplicare i risultati delle cinque strategie', () => {
  const r = resolvePrice(query, [item, { ...item, id: '2' }])
  assert.equal(r.status, 'resolved')
  assert.equal(r.strategy, 'exact_code')
  assert.equal(r.prezzoUnitario, 25)
  assert.equal(r.confidence, 1)
  assert.equal(r.candidates.length, 1)
  assert.equal(r.evaluatedStrategies, 5)
  assert.equal(r.input.quantita, 10)
  assert.equal(r.unitaMisuraRisolta, 'm²')
})

test('Codici regionali normalizzati senza cancellare i separatori dei sottocapitoli', () => {
  const r = resolvePrice({ ...query, codice: ' sic24.1.10.2 ' }, [item])
  assert.equal(r.strategy, 'normalized_code')
  assert.equal(r.prezzoUnitario, 25)
  for (const altro of ['SIC24_1.1.2', 'SIC24_11.0.2', 'SIC24_1/10.2', 'SIC24_1-10.2', 'SIC24_1.102', 'SIC25_1.10.2']) {
    assert.notEqual(normalizePriceCode(altro), normalizePriceCode(item.codice))
    const esito = resolvePrice({ ...query, codice: altro }, [item])
    nonApplicato(esito)
    assert.deepEqual(esito.candidates, [])
  }
  assert.notEqual(normalizePriceCode('SIC24..1.10.2'), normalizePriceCode(item.codice))
  assert.notEqual(normalizePriceCode('A_12'), normalizePriceCode('A12'))
})

test('U.M. equivalenti, senza confondere superfici, volumi, lunghezze e prezzi a corpo', () => {
  for (const [a, b] of [['c.u.', 'cad'], ['a.c.', 'a corpo'], ['m^2', 'mq'], ['m³', 'mc'], ['ml', 'm']]) {
    assert.equal(normalizeUnitOfMeasure(a), normalizeUnitOfMeasure(b))
  }
  for (const um of ['mc', 'm', 'cad', 'corpo', 'mq/cm']) {
    const esito = resolvePrice(query, [{ ...item, unita_misura: um }])
    nonApplicato(esito)
    assert.equal(esito.status, 'unresolved')
    assert.match(esito.reasons.join(' '), /misura/)
  }
  nonApplicato(resolvePrice(query, [{ ...item, unita_misura: null }]))
  nonApplicato(resolvePrice({ ...query, unitaMisura: null }, [item]))
})

test('Il codice non prevale su una prestazione, un materiale o una misura incompatibile', () => {
  const conflitti = [
    ['Posa di pavimento in gres', 'Fornitura e posa di pavimento in gres'],
    ['Sola posa di infissi in alluminio', 'Fornitura e posa di infissi in alluminio'],
    ['Demolizione di muratura', 'Realizzazione di muratura'],
    ['Smontaggio di serramenti', 'Montaggio di serramenti'],
    ['Fornitura di infissi', 'Fornitura e posa di infissi'],
    ['Pavimento interno in legno', 'Pavimento esterno in legno'],
    ['Pannelli in EPS', 'Pannelli in XPS'],
    ['Lastre di gesso', 'Lastre di cemento'],
    ['Intonaco sp. cm 2', 'Intonaco sp. cm 4'],
    ['Cappotto spessore 6 cm', 'Cappotto spessore 60 cm'],
    ['Piastrelle in gres 30x60', 'Piastrelle in gres 60x60'],
    ['Porta interna REI 60', 'Porta interna REI 120'],
    ['Ponteggio per 30 giorni', 'Ponteggio per 90 giorni'],
    ['Demolizione tramezzi compreso smaltimento', 'Demolizione tramezzi escluso smaltimento'],
  ]
  for (const [a, b] of conflitti) {
    for (const [richiesta, candidato] of [[a, b], [b, a]]) {
      assert.ok(incompatibilitaPrestazione(richiesta, candidato), richiesta + ' / ' + candidato)
      const r = resolvePrice({ ...query, descrizione: richiesta }, [{ ...item, descrizione: candidato }])
      nonApplicato(r)
      assert.equal(r.status, 'unresolved')
    }
  }
  assert.equal(incompatibilitaPrestazione('Cappotto spessore 6 cm', 'Cappotto spessore 60 mm'), null)
})

test('Un listino senza prezzo positivo o descrizione non fornisce riferimenti', () => {
  const r = resolvePrice(query, [
    ...[undefined, null, NaN, 0, -1, Infinity, -Infinity, '10€'].map(prezzo_unitario => ({ ...item, prezzo_unitario })),
    { ...item, descrizione: '   ' },
  ])
  nonApplicato(r)
  assert.equal(r.candidates.length, 0)
})

test('Soglia di affidabilità applicata anche a descrizione e unità identiche', () => {
  const lookup = createPriceResolver([{ ...item, codice: undefined }])
  const richiesta = { ...query, codice: '38.1' }
  const ok = lookup(richiesta)
  assert.equal(ok.strategy, 'description_unit')
  assert.equal(ok.confidence, 0.95)
  assert.equal(ok.prezzoUnitario, 25)
  const r = lookup(richiesta, { minimumConfidence: 0.99 })
  nonApplicato(r)
  assert.equal(r.status, 'suggested')
  assert.match(r.reasons.join(' '), /soglia/)
  assert.equal(r.candidates.length, 1)
})

test('La sola somiglianza non assegna il prezzo e rispetta la soglia configurata', () => {
  const lookup = createPriceResolver([{ ...item, codice: null, descrizione: 'Posa di pavimento in gres porcellanato' }])
  const r = lookup(query, { minimumConfidence: 0, similarityThreshold: 0.7 })
  nonApplicato(r)
  assert.equal(r.status, 'suggested')
  assert.equal(r.strategy, 'similarity')
  assert.equal(r.candidates.length, 1)
  assert.equal(r.candidates[0].item.prezzo_unitario, 25)
  assert.equal(lookup(query, { similarityThreshold: 0.9 }).status, 'unresolved')
  const diversa = resolvePrice(query, [{ ...item, descrizione: 'Posa di pavimento in gres porcellanato' }])
  nonApplicato(diversa)
  assert.equal(diversa.status, 'suggested')
})

test('Le tariffe discordanti si confrontano prima di limitare le alternative, anche con grafie diverse', () => {
  const prezzi = Array.from({ length: 10 }, (_, i) => ({ ...item, id: String(i), fonte: 'Fonte ' + i }))
  prezzi.push({ ...item, codice: 'sic24.1.10.2', prezzo_unitario: 28 })
  const r = resolvePrice(query, prezzi, { maxCandidates: 1 })
  nonApplicato(r)
  assert.equal(r.status, 'suggested')
  assert.match(r.reasons.join(' '), /prezzi diversi/)
  assert.equal(r.candidates.length, 1)
  assert.deepEqual(resolvePrice(query, [...prezzi].reverse(), { maxCandidates: 1 }), r)
  assert.equal(resolvePrice(query, prezzi).candidates.length, 5)
  assert.equal(resolvePrice(query, prezzi, { maxCandidates: 9 }).candidates.length, 9)
  assert.equal(resolvePrice(query, prezzi, { maxCandidates: 0 }).candidates.length, 0)
})

test('Descrizioni ripetute con prezzi diversi e codice assente richiedono scelta esplicita', () => {
  const prezzi = [{ ...item, codice: 'X' }, { ...item, codice: 'Y', prezzo_unitario: 28 }]
  const r = resolvePrice({ ...query, codice: null }, prezzi)
  nonApplicato(r)
  assert.equal(r.candidates.length, 2)
  assert.equal(resolvePrice({ ...query, codice: 'Y' }, prezzi).prezzoUnitario, 28)
})

test('Indici indipendenti fra listini, senza modifiche agli oggetti originali', () => {
  const voce = Object.freeze({ ...item })
  const listino = Object.freeze([voce])
  const richiesta = Object.freeze({ ...query })
  const a = createPriceResolver(listino)
  const b = createPriceResolver([{ ...item, prezzo_unitario: 33.25 }])
  assert.equal(a(richiesta).prezzoUnitario, 25)
  assert.equal(b(richiesta).prezzoUnitario, 33.25)
  assert.deepEqual(a(richiesta), resolvePrice(richiesta, listino))
  nonApplicato(a({ ...query, descrizione: 'Lavori vari' }))
})

test('I candidati simili conservano il loro ordine di pertinenza senza diventare prezzi automatici', () => {
  const descrizione = 'Tinteggiatura interna di pareti in intonaco a due mani con pittura lavabile'
  const prezzi = [
    { ...item, codice: 'A', descrizione: descrizione + ' opaca fine' },
    { ...item, codice: 'B', descrizione: descrizione + ' opaca' },
  ]
  const r = resolvePrice({ descrizione, unitaMisura: 'mq' }, prezzi)
  nonApplicato(r)
  assert.deepEqual(r.candidates.map(c => c.item.codice), ['B', 'A'])
  assert.ok(r.confidence < 0.85)
})
