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
const { creaConfrontoBozza, confrontaBozza, separaRipetizioni } = modulo('doppioni')
const voce = (descrizione, quantita = 110, unita_misura = 'm²') =>
  ({ descrizione, quantita, unita_misura, prezzo_unitario: 5, operazione: 'nuova' })
const salvate = [
  voce('Rasatura con stucco dolce su pareti e soffitto', 450),
  voce('Applicazione di fissativo solo sul soffitto'),
  voce('Pitturazione pareti con lavabile e fondo incluso', 340),
  voce('Pitturazione del soffitto con pittura traspirante'),
  voce('Verniciatura infissi in lamierino zincato su un lato', 10),
  voce('Verniciatura ringhiera in ferro', 36),
]
const riformulate = [
  voce('Rasatura con stucco premiscelato fine in due mani su pareti e soffitto, compresa carteggiatura finale, pronta per la tinteggiatura. Superficie totale 450 m²', 450),
  voce('Applicazione di fissativo acrilico a penetrazione sul soffitto, compreso ogni onere e magistero. Superficie 110 m² a 2,50 €/m².'),
  voce('Pitturazione pareti interne in due mani con pittura lavabile ARTECNA, compreso materiale, protezioni e pulizia finale, con fondo fissativo incluso nel prezzo.', 340),
  voce('Pitturazione soffitto in due mani con pittura traspirante ARTECNA. Fissativo sul soffitto già conteggiato separatamente.'),
  voce('Verniciatura di n. 8 infissi in lamierino zincato su un lato rifinito, superficie totale calcolata 10 m², con ciclo di mano di antiruggine e due mani di smalto', 10),
  voce('Verniciatura della ringhiera in ferro con mano di antiruggine e due mani di smalto, compresa pulitura e scartavetratura.', 36),
]
test('Sei lavori distinti, sei suggerimenti riformulati intercettati anche in ordine inverso', () => {
  const cerca = creaConfrontoBozza(salvate)
  assert.deepEqual([...riformulate].reverse().map(v => cerca(v)?.numero), [6, 5, 4, 3, 2, 1])
  const { distinte, daConfrontare } = separaRipetizioni([...salvate, ...riformulate])
  assert.deepEqual(distinte, salvate)
  assert.deepEqual(daConfrontare, riformulate)
  assert.ok(riformulate.every((v, i) => cerca({ ...v, descrizioneFonte: salvate[i].descrizione }).tipo === 'presente'))
})

test('Un prezzo modificato non sblocca un doppione. Una diversa quantità richiede confronto esplicito', () => {
  const proposta = { ...voce('Applicazione di FISSATIVO solo sul soffitto.', 110, 'mq'), prezzo_unitario: 2.5 }
  assert.deepEqual(confrontaBozza(proposta, salvate), { tipo: 'presente', numero: 2 })
  assert.deepEqual(confrontaBozza({ ...proposta, quantita: 55 }, salvate), { tipo: 'possibile', numero: 2 })
  assert.deepEqual(confrontaBozza(proposta, [riformulate[1], salvate[1]]), { tipo: 'presente', numero: 2 })
  assert.equal(confrontaBozza(proposta, []), undefined)
  assert.equal(salvate[1].prezzo_unitario, 5)
})

test('Restano indipendenti superfici, finiture, aree, operazioni, materiali, unità e riferimenti diversi', () => {
  const distinte = [
    voce('Pittura lavabile pareti cucina'), voce('Pittura lavabile pareti bagno'),
    voce('Pittura lavabile soffitto cucina'), voce('Pittura traspirante pareti cucina'),
    voce('Fissativo pareti cucina'), voce('Verniciatura infissi legno'), voce('Verniciatura infissi alluminio'),
    voce('Posa pavimento in gres'), voce('Rimozione pavimento in gres'), voce('Posa pavimento in marmo'),
    voce('Rasatura parete A'), voce('Rasatura parete B'),
    voce('Posa rivestimento 30x60 cm'), voce('Posa rivestimento 60 × 120 cm'),
    voce('Tinteggiatura soffitto stanza 1'), voce('Tinteggiatura soffitto stanza 2'),
    voce('Fissativo pareti cucina',110,'a corpo'), { ...voce('Fissativo pareti cucina'), operazione:'aumento' },
    ...['1','2'].map(id => ({ ...voce('Fissativo pareti cucina'), operazione:'aumento', riferimento_preventivo_lavorazione_id:id })),
  ]
  assert.deepEqual(separaRipetizioni(distinte).daConfrontare, [])
})

test('Le proposte ripetute non si sommano, le righe originali restano recuperabili e la fonte obsoleta non prevale', () => {
  const [v] = salvate
  const proposte = [v, { ...v, quantita: 451 }, v]
  assert.deepEqual(separaRipetizioni(proposte), { distinte: [v], daConfrontare: proposte.slice(1) })
  assert.equal(confrontaBozza(v,[{...salvate[3], descrizioneFonte:v.descrizione, priceResolutionInvalidated:true}]),undefined)
  assert.equal(confrontaBozza(voce(''), [voce('')]), undefined)
  assert.equal(confrontaBozza(voce('Pittura pareti',0), [voce('Pittura pareti',0)]).tipo,'possibile')
})

test('Un fondo citato nella finitura non sostituisce una lavorazione separata sullo stesso supporto', () => {
  const a = voce('Soffitto traspirante con fissativo già conteggiato')
  const b = voce('Applicazione di fissativo sul soffitto')
  assert.equal(confrontaBozza(a, [b]), undefined)
  assert.equal(confrontaBozza(b, [a]), undefined)
  assert.deepEqual(separaRipetizioni([a,b]).distinte, [a,b])
})
