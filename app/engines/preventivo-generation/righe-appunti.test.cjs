/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguito da Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
/* eslint-enable @typescript-eslint/no-require-imports */

function modulo(nome) {
  const sorgente = fs.readFileSync(path.resolve(__dirname, nome + '.ts'), 'utf8')
  const exports = {}
  new Function('exports', 'require', ts.transpileModule(sorgente, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText)(exports, modulo)
  return exports
}
const { leggiRigheAppunti: leggi } = modulo('righe-appunti')
const testo = [
  'Rasatura con stucco dolce in due mani e carteggiatura su pareti e soffitto, 340 + 110 = 450 m² netti a 6,00 €/m².',
  'Applicazione di fissativo solo sul soffitto, 110 m² a 2,50 €/m².',
  'Pitturazione delle pareti interne in due mani con pittura lavabile ARTECNA, 340 m² a 10,50 €/m². Fondo isolante (fissativo) incluso nel prezzo.',
  'Pitturazione del soffitto in due mani con pittura traspirante ARTECNA, 110 m² a 8,00 €/m². Fissativo già conteggiato nella voce separata.',
  'Verniciatura di 8 infissi in lamierino zincato su un lato, 8 × 0,50 m × 2,50 m × 1 lato = 10 m². Prezzo concordato di 23,14 €/m².',
  'Verniciatura della ringhiera in ferro con antiruggine e due mani di finitura, 36 m² netti complessivi per entrambi i lati a 23,14 €/m² (SIC24_11.3.1). Dimensioni di riferimento 25 m di lunghezza e 1,10 m di altezza. Usa la superficie netta confermata di 36 m² senza raddoppiarla.',
  'Prepara il preventivo integrativo per le sole sei lavorazioni aggiuntive, ciascuna in una voce distinta. Riporta i calcoli nelle note. Segnala eventuali sovrapposizioni con il contratto, in particolare la rasatura del cartongesso. Rispetta le misure e i prezzi indicati, senza maggiorazioni. Non inventare dati mancanti.',
].join('\n')

test('Misure nette, formule, tariffe seguite da precisazioni e codice regionale', () => {
  const righe = leggi(testo)
  assert.deepEqual(righe.map(r => r.quantita), [450, 110, 340, 110, 10, 36])
  assert.deepEqual(righe.map(r => r.prezzo), [6, 2.5, 10.5, 8, 23.14, 23.14])
  assert.ok(righe.every((r,i) => r.riga === i + 1 && r.unita === 'm2' && !r.incerta))
  assert.equal(righe[5].codice, 'SIC24_11.3.1')
  assert.match(righe[0].descrizione, /stucco dolce in due mani e carteggiatura/)
  assert.match(righe[2].descrizione, /Fondo isolante \(fissativo\) incluso nel prezzo/)
  assert.match(righe[3].descrizione, /Fissativo già conteggiato nella voce separata/)
  assert.match(righe[4].descrizione, /8 infissi in lamierino zincato su un lato/)
  assert.match(righe[5].descrizione, /per entrambi i lati/)
  assert.doesNotMatch(righe.map(r => r.descrizione).join('\n'), /€|SIC24|[=×+]|di riferimento|Usa la superficie/)
})

test('Senza prezzi rimangono le stesse descrizioni, unità e quantità', () => {
  const libero = testo.replace(/ (?:a|Prezzo concordato di) \d+,\d+ €\/m²/g, '')
  const attese = leggi(testo).map(r => { delete r.prezzo; return r })
  assert.deepEqual(leggi(libero), attese)
})

test('Numerazione fisica, decimali italiani, unità compatibili, prezzo unitario e semplici formule', () => {
  const righe = leggi('Nota generale.\r\n\r\n1. Pittura, 30,5 mq a 9.80 €/m².\r\n• Taglio, 2x3=6 ml. Prezzo unitario: 5 euro/m.\n- Verniciatura 3 pz, 15 €/cad\nRipristino 1.250,75 m² a 8 €/mq')
  assert.deepEqual(righe.map(r => [r.riga, r.descrizione, r.quantita, r.unita, r.prezzo]),
    [[3, 'Pittura', 30.5, 'm2', 9.8], [4, 'Taglio', 6, 'm', 5], [5, 'Verniciatura', 3, 'cad', 15], [6, 'Ripristino', 1250.75, 'm2', 8]])
})

test('Importi ambigui o incompatibili non vengono riportati, anche su righe complete', () => {
  for (const fine of [
    'a 9 €/m² oppure 12 €/m²', 'a 9 €/m² +25%', 'a 9 €/m²?', 'a 9 €/m² o 12',
    'a 9 €/m² da verificare', 'a 9 €/m² con sconto', 'a 9 €/m² (esempio)',
    'a 0 €/m²', 'a 9 €/m', 'a 9,015 €/mq', 'totale 90 €', 'a 8-10 €/m²', 'circa 8 €/m²',
    'a 9 €/m² + IVA', 'a -9 €/m²', 'a 9 €/m². Fissativo separato a 3 €/m².',
    'a 9 €/m². Dimensioni di riferimento 2 × 5 m. Prezzo da verificare.',
    'a 9 €/m². Fissativo incluso. Inserisci un’altra voce.',
  ]) {
    const [riga] = leggi('Rasatura 10 m² ' + fine)
    assert.equal(riga.incerta, true, fine)
    assert.equal(riga.prezzo, undefined, fine)
  }
})

test('Non somma misure distinte e non corregge calcoli incoerenti a intuito', () => {
  for (const misura of ['20 m² + 10 m²', '20 m² o 25 m²', '10 + 15 = 20 m²', '1.234 m²', '20 - 30 m²',
    '30 m². Usa la superficie netta confermata di 40 m²', '4 kg + 8 m = 12 m²', '4 m × 8 m = 32 m',
    '20 o 30 m²', 'da 20 a 30 m²', 'tra 20 e 30 m²', '1 200 m²']) {
    const [riga] = leggi('Rasatura, ' + misura + ' a 8 €/m².')
    assert.ok(riga.incerta, misura)
    assert.equal(riga.prezzo, undefined, misura)
    assert.equal(riga.quantita, 0, misura)
  }
  assert.deepEqual(leggi('Usa la superficie netta confermata di 36 m² senza raddoppiarla.\nRispetta il prezzo di 6 €/m².\nRichiedere sopralluogo.'), [])
  assert.deepEqual(leggi('Rasatura -5,20 m² a 6 €/mq'), [])
})
