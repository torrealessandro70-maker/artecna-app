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

const { leggiRispostaIntegrativa } = modulo('./contesto')
const { generaDaQuaderno } = modulo('./da-quaderno')
const { totaleVociExcel } = modulo('../preventivo/excel-layout')
const { normalizeUnitOfMeasure } = modulo('../price-resolution/normalizer')

// Appunti anonimi e testo della risposta osservata. La risposta contiene
// specifiche che non appartengono alla richiesta e due superfici da 110 m².
const appunti = [
  'Rasatura con stucco dolce in due mani e carteggiatura su pareti e soffitto, 340 + 110 = 450 m² netti a 6,00 €/m².',
  'Applicazione di fissativo solo sul soffitto, 110 m² a 2,50 €/m².',
  'Pitturazione delle pareti interne in due mani con pittura lavabile ARTECNA, 340 m² a 10,50 €/m². Fondo isolante (fissativo) incluso nel prezzo.',
  'Pitturazione del soffitto in due mani con pittura traspirante ARTECNA, 110 m² a 8,00 €/m². Fissativo già conteggiato nella voce separata.',
  'Verniciatura di 8 infissi in lamierino zincato su un lato, 8 × 0,50 m × 2,50 m × 1 lato = 10 m². Prezzo concordato di 23,14 €/m².',
  'Verniciatura della ringhiera in ferro con antiruggine e due mani di finitura, 36 m² netti complessivi per entrambi i lati a 23,14 €/m² (SIC24_11.3.1). Dimensioni di riferimento 25 m di lunghezza e 1,10 m di altezza. Usa la superficie netta confermata di 36 m² senza raddoppiarla.',
  'Prepara il preventivo integrativo per le sole sei lavorazioni aggiuntive, ciascuna in una voce distinta. Riporta i calcoli nelle note. Segnala eventuali sovrapposizioni con il contratto, in particolare la rasatura del cartongesso. Rispetta le misure e i prezzi indicati, senza maggiorazioni. Non inventare dati mancanti.',
].join('\n')
const senzaPrezzi = appunti.replace(/(?: a|\. Prezzo concordato di) \d+,\d{2} €\/m²/g, '')
  .replace(' e i prezzi indicati, senza maggiorazioni', '')
const descrizioni = [
  'Rasatura con stucco premiscelato fine in due mani su pareti e soffitto, compresa carteggiatura finale, pronta per la tinteggiatura. Superficie totale 450 m² (pareti 340 m² + soffitto 110 m²) a 6,00 €/m².',
  'Applicazione di fissativo acrilico a penetrazione sul soffitto, compreso ogni onere e magistero. Superficie 110 m² a 2,50 €/m².',
  'Pitturazione pareti interne in due mani con pittura lavabile ARTECNA, compreso materiale, protezioni e pulizia finale, con fondo fissativo incluso nel prezzo. Superficie 340 m² a 10,50 €/m².',
  'Pitturazione soffitto in due mani con pittura traspirante ARTECNA, compreso materiale, protezioni e pulizia finale. Superficie 110 m² a 8,00 €/m². Fissativo sul soffitto già conteggiato separatamente.',
  'Verniciatura di n. 8 infissi in lamierino zincato su un lato rifinito, superficie totale calcolata 10 m², con ciclo di mano di antiruggine e due mani di smalto ad olio o similare a pennello o rullo, compresi pulitura e scartavetratura preliminare. Prezzo unitario 23,14 €/m².',
  'Verniciatura della ringhiera in ferro con mano di antiruggine e due mani di smalto, compresa pulitura e scartavetratura. Superficie netta complessiva 36 m² a 23,14 €/m².',
]
const quantita = [450, 110, 340, 110, 10, 36]
const prezzi = [6, 2.5, 10.5, 8, 23.14, 23.14]
const voce = (descrizione, quantita, prezzo_unitario = 0) => ({
  descrizione, quantita, unita_misura: 'm2', operazione: 'nuova', prezzo_unitario,
  riferimento_preventivo_lavorazione_id: null, da_verificare: true,
})
const risposta = () => descrizioni.map((d, i) => voce(d, quantita[i])).reverse()

const percorsi = {
  variante: (_t, testo, voci) => leggiRispostaIntegrativa({ voci }, { id: 'base', voci: [] }, [], [], [], {
    variante: { descrizione: testo }, quaderni: [], manifesto: { quaderni: [] },
  }),
  quaderno: async (t, testo, voci) => {
    const post = t.mock.method(globalThis, 'fetch', async () => Response.json({ voci }))
    const esito = await generaDaQuaderno({ titolo: 'Finiture', testo }, [], [], [])
    assert.equal(post.mock.callCount(), 1)
    assert.equal(post.mock.calls[0].arguments[0], '/api/genera-preventivo-ai')
    return esito.voci
  },
}

function verificaLavorazioni(voci) {
  assert.equal(voci.length, 6)
  const righe = [/rasatura/i, /^(?!.*(?:lavabile|traspirante)).*fissativo/i, /lavabile/i, /traspirante/i, /infissi/i, /ringhiera/i]
    .map(re => {
      const trovate = voci.filter(v => re.test(v.descrizione))
      assert.equal(trovate.length, 1, String(re))
      return trovate[0]
    })
  assert.equal(new Set(righe).size, 6)
  assert.deepEqual(righe.map(r => r.quantita), quantita)
  assert.ok(righe.every(r => normalizeUnitOfMeasure(r.unita_misura) === normalizeUnitOfMeasure('m²')))
  return righe
}

function verificaPerimetro(righe) {
  const testi = righe.map(r => [r.descrizione, r.note].join(' '))
  assert.match(testi[0], /stucco dolce/i)
  assert.match(testi[1], /soffitto/i)
  assert.match(testi[2], /(?:fondo|fissativo).*inclus/i)
  assert.match(testi[3], /soffitto/i)
  assert.match(testi[4], /zincat/i)
  assert.doesNotMatch(testi[4], /antiruggine/i)
  assert.match(testi[5], /antiruggine/i)
  assert.doesNotMatch(testi.join('\n'), /premiscelato|acrilico|protezion[ei]|pulizia|pulitura|scartavetratura|smalto|pennello|rullo/i)
}

for (const [nome, leggi] of Object.entries(percorsi)) {
  test(nome + ' · sei prezzi da appunti complessi anche se il modello riscrive e inverte le voci', async t => {
    const righe = verificaLavorazioni(await leggi(t, appunti, risposta()))
    assert.deepEqual(righe.map(r => r.prezzo_unitario), prezzi)
    assert.equal(totaleVociExcel(righe, nome === 'variante'), 8489.44)
    assert.ok(righe.every(r => r.priceResolution?.status === 'documento' && !r.revisione_confermata))
    verificaPerimetro(righe)
  })

  test(nome + ' · senza prezzi né listino non accetta prezzi o prestazioni del modello', async t => {
    assert.doesNotMatch(senzaPrezzi, /€|\beuro\b/i)
    const inventate = risposta().map(r => ({
      ...r, prezzo_unitario: 987, descrizione: r.descrizione.replace(/\d+,\d{2} €/, '987,00 €'),
    }))
    const righe = verificaLavorazioni(await leggi(t, senzaPrezzi, inventate))
    assert.deepEqual(righe.map(r => r.prezzo_unitario), [0, 0, 0, 0, 0, 0])
    assert.ok(righe.every(r => !r.priceResolution?.matched))
    assert.doesNotMatch(righe.map(r => r.descrizione).join('\n'), /987|€/i)
    verificaPerimetro(righe)
  })

  test(nome + ' · la stessa quantità non autorizza il passaggio di prezzi a finiture o operazioni opposte', async t => {
    const testo = 'Pitturazione lavabile delle pareti, 40 m² a 12 €/m².\nVerniciatura della ringhiera in ferro, 30 m² a 25 €/m².'
    const righe = await leggi(t, testo, [
      voce('Rimozione della ringhiera in ferro', 30), voce('Pitturazione traspirante delle pareti', 40),
    ])
    for (const r of righe.filter(v => v.prezzo_unitario !== 0)) {
      // Si può conservare la lavorazione della fonte oppure richiedere
      // verifica, mai trasferire la tariffa alla lavorazione incompatibile.
      assert.doesNotMatch(r.descrizione, /rimozione|traspirante/i)
      assert.ok((r.prezzo_unitario === 12 && /lavabile/i.test(r.descrizione)) ||
        (r.prezzo_unitario === 25 && /verniciatura/i.test(r.descrizione)))
    }
  })
}

test('Due formulazioni della stessa voce non moltiplicano la tariffa e non cancellano le altre righe', async t => {
  const { separaRipetizioni } = modulo('./doppioni')
  const duplicate = [...risposta(), voce('1. Primer sul soffitto', 110)]
  const { distinte, daConfrontare } = separaRipetizioni(await percorsi.quaderno(t, appunti, duplicate))
  const righe = verificaLavorazioni(distinte)
  assert.equal(daConfrontare.length, 1)
  assert.equal(daConfrontare[0].prezzo_unitario, 0)
  assert.deepEqual(righe.map(r => r.prezzo_unitario), [6, 0, 10.5, 8, 23.14, 23.14])
})

test('Un listino può proporre prezzi ma non sostituire quelli espliciti né aggiungere lavorazioni', async t => {
  const suggerite = risposta().concat(voce('Pulizia del cantiere', 110, 50))
  t.mock.method(globalThis, 'fetch', async () => Response.json({ voci: suggerite }))
  const prezziListino = [
    { descrizione: 'Pulizia del cantiere', unita_misura: 'm2', prezzo_unitario: 50, fonte: 'ARTECNA' },
    { descrizione: 'Applicazione di fissativo solo sul soffitto', unita_misura: 'm2', prezzo_unitario: 4, fonte: 'ARTECNA' },
  ]
  const genera = async testo => (await generaDaQuaderno({ titolo: '', testo }, prezziListino, [], [])).voci
  const con = await genera(appunti)
  const senza = await genera(senzaPrezzi)
  assert.equal(con.find(v => v.descrizione.startsWith('Applicazione di fissativo')).prezzo_unitario, 2.5)
  assert.equal(senza.find(v => v.descrizione.startsWith('Applicazione di fissativo')).prezzo_unitario, 4)
  for (const voci of [con, senza]) {
    assert.equal(voci.at(-1).prezzo_unitario, 0)
    assert.doesNotMatch(voci.at(-1).descrizione, /pulizia/i)
  }
})

test('Le quantità calcolate restano nelle note senza specifiche aggiuntive, anche se la rasatura è abbreviata', async t => {
  const { confrontaBozza } = modulo('./doppioni')
  for (const leggi of Object.values(percorsi)) {
    const candidato = risposta()
    candidato[5].descrizione = 'Rasatura'
    const righe = verificaLavorazioni(await leggi(t, 'Lavori aggiuntivi:\n' + appunti, candidato))
    assert.deepEqual(righe.map(r => r.prezzo_unitario), prezzi)
    assert.equal(righe[0].note, '340 + 110 = 450 m²')
    assert.equal(righe[4].note, '8 × 0,50 m × 2,50 m × 1 lato = 10 m²')
    const r = voce('Rasatura con stucco dolce in due mani e carteggiatura di pareti e soffitto. Superficie netta complessiva di 340 + 110 = 450 m².',450,6)
    assert.equal(confrontaBozza(righe[0], [r]).tipo, 'presente')
    assert.equal(confrontaBozza(righe[0], [r,r]).tipo, 'possibile')
    for (const altra of [r.descrizione.replace('340','345'),r.descrizione.replace('dolce','cementizio')]) {
      assert.notEqual(confrontaBozza(righe[0], [{...r, descrizione:altra}])?.tipo, 'presente')
    }
    assert.equal(confrontaBozza(righe[0], [voce('Rasatura', 450,6)]).tipo,'possibile')
  }
})

test('Un titolo non consente di importare lavorazioni prive di riscontro', async t => {
  const [v] = await percorsi.variante(t, 'Lavori aggiuntivi:\n' + appunti, [voce('Pulizia dei locali',450,6)])
  assert.equal(v.prezzo_unitario,0)
  assert.doesNotMatch(v.descrizione,/pulizia/i)
})

test('Prova solo listini senza salvare il Quaderno. Conserva formule, inclusioni e codice, rimuove tutte le tariffe',async t=>{
  const { appuntiSenzaTariffe, leggiRigheAppunti } = modulo('./righe-appunti')
  const testo = appuntiSenzaTariffe(appunti)
  assert.ok(testo)
  assert.doesNotMatch(testo,/€|23,14|2,50 €|6,00|8,00|10,50|prezzo concordato/i)
  assert.match(testo,/SIC24_11\.3\.1/)
  assert.match(testo,/0,50 m × 2,50 m/)
  assert.deepEqual(leggiRigheAppunti(testo),leggiRigheAppunti(senzaPrezzi))
  const righe = verificaLavorazioni(await percorsi.quaderno(t, testo, risposta()))
  assert.deepEqual(righe.map(r=>r.prezzo_unitario),[0,0,0,0,0,0])
  for (const nonAdatto of [senzaPrezzi, appunti+'\nNota libera',appunti.replace('6,00','6,00 o 10')]) {
    assert.equal(appuntiSenzaTariffe(nonAdatto),undefined)
  }
})

test('Quaderno senza tariffe, anche con due quantità uguali ogni descrizione è quella della propria riga', async t => {
  const { preparaMisureQuaderno } = modulo('./servizio')
  const { appuntiSenzaTariffe } = modulo('./righe-appunti')
  const note = appuntiSenzaTariffe(appunti)
  const misure = quantita.map((q,i) => ({ riga:i+1, quantita:q, unita_misura:'mq', descrizione:'Ringhiera', prezzo_unitario:999 }))
  t.mock.method(globalThis,'fetch',async (_url, init) => {
    const { sopralluogo } = JSON.parse(init.body)
    assert.equal(sopralluogo.origine,'quaderno')
    const piano = preparaMisureQuaderno(sopralluogo.note)
    assert.equal(piano.richiesta.text.format.type,'json_schema')
    assert.doesNotMatch(JSON.stringify(piano.richiesta), /€|23,14|10,50|6,00|8,00|Materiale inventato/i)
    assert.throws(()=>piano.verifica({voci:[...misure.slice(0,4),misure[5],misure[5]]}))
    return Response.json(piano.verifica({voci:misure.slice().reverse()}))
  })
  const lista = [
    {descrizione:'Applicazione di fissativo solo sul soffitto',unita_misura:'m2',prezzo_unitario:4,fonte:'ARTECNA'},
    {descrizione:'Materiale inventato',unita_misura:'m2',prezzo_unitario:9,fonte:'ARTECNA'},
  ]
  const righe = verificaLavorazioni((await generaDaQuaderno({testo:note,titolo:''},lista,[],[])).voci)
  verificaPerimetro(righe)
  assert.deepEqual(righe.map(r=>r.prezzo_unitario),[0,4,0,0,0,0])
  assert.equal(preparaMisureQuaderno('Misure da calcolare in cantiere'),undefined)
  assert.equal(preparaMisureQuaderno('Pittura pareti 10 m² a 6 €/m² oppure 9 €/m²'),undefined)
})
