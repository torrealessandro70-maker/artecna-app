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
const { tariffeIntegrativo } = modulo('./tariffe-integrativo')
const { creaGeneratoreIntegrativo, richiestaIntegrativa } = modulo('./servizio')
const id = '10000000-0000-4000-8000-000000000001', cantiere = id.replace(/1$/, '2'), contratto = id.replace(/1$/, '3')
const firma = 'e'.repeat(64)
const nota = 'Pitturazione pareti 42 m². Soffitto traspirante 20 m². Verniciatura infissi in lamierino zincato. Ringhiera in ferro su due lati.'
const snapshot = {
  firma, genealogia: { cantiere_id: cantiere, variante_id: id, preventivo_contrattuale_id: contratto, sopralluogo_origine_id: null },
  contratto: { id: contratto, voci: [{ id: '18', descrizione: 'Scavo in trincea', unita_misura: 'm3', quantita: 20, prezzo_unitario: 30, quantita_riducibile: 5 }] },
  lettura: { analisi: null, fonti: { variante: {id, titolo: 'Lavori aggiuntivi', descrizione: nota, stato: 'bozza'}, cantiere_id: cantiere,
    foto: [], quaderni: [], manifesto: { versione: 1, firma, variante: {source_id:id, impronta:firma}, foto: [], quaderni: [] } } }
}
const voce = (codice, descrizione, prezzo_unitario=20, unita_misura='m2') =>
  ({codice, descrizione, prezzo_unitario, unita_misura, fonte: codice.startsWith('SIC') ? 'Regione Sicilia' : 'ARTECNA', note: 'dato privato escluso'})
const listino = [
  voce('A1', 'Tinteggiatura per interni con pittura lavabile',10.50),
  voce('A2', 'Fornitura e applicazione di pittura traspirante per interni',8),
  voce('SIC24_11.1.1','Tinteggiatura per interni con pittura lavabile',8.18),
  voce('SIC24_11.3.1','Verniciatura di cancellate, ringhiere e simili',23.14),
  voce('X1','Pittura della ringhiera',20,'a_corpo'),voce('X2','Verniciatura di infissi in legno'),
  voce('X3','Rimozione di infissi in lamierino zincato'),voce('X4','Scavo in trincea',100,'m3'),
  voce('X7','Pareti divisori con profili di lamierino zincato'),voce('X8','Fornitura e posa di ringhiera in ferro'),
  voce('X5','Tinteggiatura',0),null,{},voce('X6','Pavimentazione compresa pittura pareti')
]
test('Impresa e regione, senza voci incompatibili, note private o importi inventati',()=>{
  const righe = tariffeIntegrativo(nota,[...listino,listino[0]])
  assert.deepEqual(righe.map(r=>r.codice).sort(),['A1','A2','SIC24_11.1.1','SIC24_11.3.1'])
  assert.equal(righe.find(r=>r.codice==='SIC24_11.3.1').prezzo_unitario,23.14)
  assert.ok(!JSON.stringify(righe).includes('privato'))
})
test('Il contratto resta solo termine di confronto. Nessuna corrispondenza non invia il listino',()=>{
  const q = richiestaIntegrativa(snapshot,[],listino)
  const [prima,seconda]=q.input[0].content
  assert.ok(!prima.text.includes('Scavo in trincea'))
  assert.match(seconda.text,/Scavo in trincea/)
  assert.match(prima.text,/SIC24_11.3.1/)
  assert.deepEqual(tariffeIntegrativo('',listino),[])
  assert.deepEqual(tariffeIntegrativo('lavoro aggiuntivo 400 m²',listino),[])
  assert.deepEqual(tariffeIntegrativo('Isolamento termico',listino),[])
})
test('Il codice esplicito, il Quaderno e le note foto contribuiscono alla ricerca',()=>{
  const s = structuredClone(snapshot)
  s.lettura.fonti.variante.descrizione = 'SIC24_11.1.1'
  s.lettura.fonti.quaderni=[{id:'q',disponibile:true,titolo:'',testo:'Ringhiera da verniciare',updated_at:'oggi'}]
  const q = richiestaIntegrativa(s,[{immagine_base64:'foto-test',nota:'Pavimento in gres'}],[...listino,voce('ART_GRES','Pavimentazione in gres')])
  const prima = q.input[0].content[0].text
  assert.match(prima,/SIC24_11.1.1/)
  assert.match(prima,/ART_GRES/)
  assert.match(prima,/SIC24_11.3.1/)
})
test('Oltre 12 mila righe, selezione deterministica entro 24 voci e 24 kB già formattati',()=>{
  const dati = Array.from({length:12768},(_,i)=>voce('C'+i,'Pitturazione di pareti interne '+ 'è'.repeat(1100)))
  dati.push(voce('SIC24_9.4.1','Finitura a calce'))
  const query = nota+' SIC24_9.4.1'
  const a = tariffeIntegrativo(query,dati)
  assert.equal(a[0].codice,'SIC24_9.4.1')
  assert.ok(a.length > 1 && a.length<=24)
  assert.ok(Buffer.byteLength(JSON.stringify(a,null,2))<=24000)
  assert.deepEqual(tariffeIntegrativo(query,dati.reverse()),a)
  assert.equal(tariffeIntegrativo('Tinteggiatura',listino.concat(Array.from({length:80},(_,i)=>voce('Z'+i,'Tinteggiatura')))).length,24)
})
async function esegui(s, genera, prezzi=async()=>listino) {
  const handler = creaGeneratoreIntegrativo({
    authorize: async()=>({read: async()=>s, prices:prezzi}), generate:genera
  })
  const r = await handler(new Request('https://example.test',{headers:{authorization:'Bearer test'}}),{tipo:'integrativo',variante_id:id})
  return [r.status, await r.json()]
}
test('Generazione in bozza con firma e quattro quantità distinte. Mai su una bozza già popolata',async()=>{
  let chiamate = 0
  const genera = async q=>{
    chiamate++
    assert.ok(!JSON.stringify(q).includes('dato privato escluso'))
    return {output_text: JSON.stringify({voci:[42,20,10,55].map(quantita=>({quantita,descrizione:'Finitura',operazione:'nuova',unita_misura:'m2'}))})}
  }
  const [stato,json]=await esegui(snapshot,genera)
  assert.equal(stato,200)
  assert.deepEqual(json.voci.map(v=>v.quantita),[42,20,10,55])
  assert.equal(json.integrativo.firma,snapshot.firma)
  for(const blocco of [{lavorazioni_presenti:1},{documento_confermato:id}]){
    const [codice]=await esegui({...snapshot,...blocco},genera)
    assert.equal(codice,409)
  }
  assert.equal(chiamate,1)
})
test('Distingue listino, servizio e risposta malformata senza divulgare i dettagli',async()=>{
  const errore=async()=>{throw Error('dato privato')}
  for(const [fn,prices,pattern] of [[errore,errore,/listino/],[errore,undefined,/servizio AI/],[async()=>({output_text:'{}'}),undefined,/incompleta/]]) {
    const [codice,body]=await esegui(snapshot,fn,prices)
    assert.equal(codice,502)
    assert.match(body.error,pattern)
    assert.doesNotMatch(body.error,/dato privato/)
  }
})

const { leggiRispostaIntegrativa } = modulo('./contesto')
const { verificaPreparazione } = modulo('./prezzi-variante')
const nuova = (descrizione, quantita, unita_misura = 'm2') =>
  ({ descrizione, quantita, unita_misura, prezzo_unitario: 987, operazione: 'nuova', da_verificare: false })
const leggi = (testo, voci, prezzi = [], storico = []) =>
  leggiRispostaIntegrativa({voci}, snapshot.contratto, prezzi, [], storico, { ...snapshot.lettura.fonti, variante: {descrizione: testo} })

test('Sei nuove lavorazioni. Prezzi espliciti dalla variante senza ricarico, indipendenti dall’ordine AI', () => {
  const testo = [
    '1. Rasatura con stucco dolce, 340 + 110 = 450 m² netti a 6 €/m².',
    '2. Fissativo soffitto, 110 mq a 2,50 €/mq.',
    '3. Pittura lavabile pareti con fondo incluso, 340 m² a 10,50 €/m².',
    '4. Pittura traspirante soffitto, 110 m² a 8 €/m².',
    '5. Verniciatura infissi zincati, 10 m². Prezzo concordato di 23,14 €/m².',
    '6. Verniciatura ringhiera, 36 m² netti a 23,14 €/m².',
  ].join('\n')
  const righe = leggi(testo, [
    nuova('Verniciatura ringhiera', 36), nuova('Pittura traspirante soffitto',110),
    nuova('Pittura lavabile pareti con fondo incluso',340), nuova('Fissativo soffitto',110),
    nuova('Rasatura con stucco dolce',450), nuova('Verniciatura infissi zincati',10),
  ], [voce('SIC24_11.3.1', 'Verniciatura ringhiera', 20)])
  assert.deepEqual(righe.map(r => r.prezzo_unitario), [23.14, 8, 10.5, 2.5, 6, 23.14])
  assert.match(righe[0].fonte_prezzo, /variante · riga 6/)
  assert.ok(righe.every(r => r.priceResolution.status === 'documento' && r.da_verificare && !r.revisione_confermata))
  assert.equal(verificaPreparazione(righe), true)
  assert.equal(verificaPreparazione([righe[0], nuova('Pittura pareti esterne', 30)]), false)
})

test('Un preventivo ambiguo o alterato non attribuisce prezzi dalla variante o dalla risposta AI', () => {
  const r = nuova('Verniciatura infissi', 10)
  const base = 'Verniciatura infissi, 10 m² a 23,14 €/m²'
  for (const testo of ['', base + ' oppure 30 €/m²', base + ' +25%', base + '?', base + '\n' + base,
    base.replace('€/m²','€/m'), base.replace('10 m²','11 m²'), base.replace('infissi','ringhiera'),
    base.replace('a 23,14 €/m²', 'totale 231,40 €'), base.replace('23,14','0')]) {
    assert.equal(leggi(testo,[r])[0].prezzo_unitario, 0, testo)
  }
  assert.deepEqual(leggi(base,[r,r]).map(x => x.prezzo_unitario), [0,0])
  assert.equal(leggi(base,[{...r, unita_misura:'cad'}])[0].prezzo_unitario, 0)
  assert.equal(leggi(base,[{...r, riferimento_preventivo_lavorazione_id:'18'}])[0].prezzo_unitario, 0)
  assert.equal(leggi(base,[{...r, operazione:'aumento', riferimento_preventivo_lavorazione_id:'18'}])[0].prezzo_unitario, 30)
})

test('Lavabile e traspirante restano distinte anche fra storico, listino e alternative', () => {
  const titolo = 'Pitturazione delle pareti interne con idropittura lavabile'
  const altra = titolo.replace('lavabile', 'traspirante')
  const errata = voce('T', altra, 8)
  const righe = leggi('', [nuova(titolo, 10), nuova(titolo + ' o traspirante', 10)], [voce('L', titolo, 10.5)], [errata])
  assert.deepEqual(righe.map(r => r.prezzo_unitario), [10.5, 0])
  assert.equal(leggi('', [nuova(titolo, 10)], [errata])[0].prezzo_unitario, 0)
  assert.ok(!JSON.stringify(righe[0].priceResolution).includes('traspirante'))
})

test('Tariffe solo dai Quaderni disponibili e collegati nella versione letta. Conflitti bloccati anche in presenza di listino', () => {
  const fonti = structuredClone(snapshot.lettura.fonti)
  const r = nuova('Rasatura soffitto', 20)
  const testo = 'Rasatura soffitto, 20 m² a 6 €/m²'
  const q = { id, disponibile: true, updated_at: 'oggi', testo }
  fonti.quaderni = [q]
  const risolvi = (prezzi = []) => leggiRispostaIntegrativa({voci:[r]}, snapshot.contratto, prezzi, [], [], fonti)[0]
  assert.equal(risolvi().prezzo_unitario, 0)
  fonti.manifesto.quaderni = [{source_id:id, source_version:'ieri'}]
  assert.equal(risolvi().prezzo_unitario, 0)
  fonti.manifesto.quaderni[0].source_version = 'oggi'
  q.disponibile = false
  assert.equal(risolvi().prezzo_unitario, 0)
  q.disponibile = true
  assert.equal(risolvi().prezzo_unitario, 6)
  assert.match(risolvi().fonte_prezzo, /Quaderno collegato 1 · riga 1/)
  fonti.variante.descrizione = testo
  assert.equal(risolvi().prezzo_unitario, 6)
  q.testo = testo.replace('6 €','9 €')
  const conflitto = risolvi([voce('R1', r.descrizione, 11)])
  assert.equal(conflitto.prezzo_unitario, 0)
  assert.equal(conflitto.da_verificare, true)
})

test('Suggerimenti in sola lettura per una bozza popolata, anche con primo documento archiviato', async () => {
  const bozza = { ...snapshot, documento_confermato:id, lavorazioni_presenti:6 }
  const prima = structuredClone(bozza)
  const chiamate = []
  const handler = creaGeneratoreIntegrativo({
    authorize: async token => {
      assert.equal(token, 'test')
      return {
        read: async variante => { chiamate.push('lettura'); assert.equal(variante,id); return bozza },
        prices: async () => { chiamate.push('listino'); return listino },
      }
    },
    generate: async richiesta => {
      chiamate.push('generazione')
      assert.match(richiesta.input[0].content.at(-1).text, /SOLO SUGGERIMENTI/)
      return { output_text: JSON.stringify({ descrizione_intervento:'Revisione finiture',
        voci:[{ ...nuova('Tinteggiatura soffitto',20), revisione_confermata:true, id:'arbitrario' },
          { ...nuova('Scavo in trincea',2), operazione:'riduzione', riferimento_preventivo_lavorazione_id:'18' }],
        integrativo:{firma:'arbitraria'}, documento_confermato:'arbitrario' }) }
    },
  })
  const req = new Request('https://example.test',{headers:{authorization:'Bearer test'}})
  const risposta = await handler(req, {tipo:'suggerimenti_integrativo', variante_id:id})
  const dati = await risposta.json()
  assert.equal(risposta.status, 200)
  assert.equal(dati.integrativo.solo_suggerimenti,true)
  assert.equal(dati.integrativo.firma,firma)
  assert.equal(dati.documento_confermato, undefined)
  assert.deepEqual(chiamate, ['lettura','listino','generazione'])
  assert.deepEqual(bozza, prima)
  assert.ok(dati.voci.every(v => v.da_verificare && !v.revisione_confermata && !v.id && v.prezzo_unitario === 0))
  assert.equal(dati.voci[1].quantita,2)
  const revisione = leggiRispostaIntegrativa(dati, snapshot.contratto)
  assert.equal(revisione[1].quantita,-2)
  assert.equal(revisione[1].prezzo_unitario,30)
  assert.equal((await handler(req, {tipo:'integrativo', variante_id:id})).status,409)
  assert.deepEqual(chiamate,['lettura','listino','generazione','lettura'])
})

test('I suggerimenti rifiutano dati client, accesso mancante, bozza vuota, stato proposta o analisi obsoleta prima del provider',async()=>{
  let dati = snapshot, letture = 0, richieste = 0
  const handler = creaGeneratoreIntegrativo({
    authorize:async()=>({read: async()=>{letture++; return dati}, prices:async()=>{richieste++; return []}}),
    generate: async()=>{richieste++; return {output_text:'{}'}},
  })
  const req = new Request('https://example.test',{headers:{authorization:'Bearer test'}})
  const body = {tipo:'suggerimenti_integrativo',variante_id:id}
  assert.equal((await handler(req,{...body,voci:[]})).status,400)
  assert.equal((await handler(req,{...body,variante_id:[id]})).status,400)
  assert.equal((await handler(new Request('https://example.test'),body)).status,401)
  assert.equal(letture,0)
  assert.equal((await handler(req,body)).status,409)
  dati = structuredClone({...snapshot,lavorazioni_presenti:1})
  dati.lettura.fonti.variante.stato='proposta'
  assert.equal((await handler(req,body)).status,409)
  dati.lettura.fonti.variante.stato='bozza'
  dati.lettura.analisi={ id, modello:'gpt-4.1-mini', allineata:false, data:'ieri',
    fonti:{manifesto:dati.lettura.fonti.manifesto,foto_bytes:[]},
    risultato:{sintesi:'',ipotesi:[],verifiche:[],domande:[],avvertenza:''} }
  const r = await handler(req,body)
  assert.equal(r.status,409)
  assert.match((await r.json()).error, /non è allineata/)
  assert.equal(richieste,0)
})

test('Le operazioni prive di un tipo testuale valido sono scartate anche nei suggerimenti', () => {
  assert.throws(() => leggi('', [{ ...nuova('Pittura pareti',10), operazione:['nuova'] }]), /Operazione/)
})

const { apriBozza, leggiBozza, preparaModifiche, presenteInBozza } = modulo('./revisione-variante')
const origine = [
  { id: 8, variante_id: id, descrizione: 'Finitura traspirante', operazione: 'nuova', unita_misura: 'm²', quantita_delta: '110', prezzo_unitario: '8.00' },
  { id: '90', variante_id: id, descrizione: 'Fissativo soffitto', operazione: 'nuova', unita_misura: 'm²', quantita_delta: 110, prezzo_unitario: 2.5 },
]
test('Riapertura con righe e fonti dell’integrativo associate per ID, variazione manuale, aggiunta, eliminazione', () => {
  const partenza = leggiBozza(id,origine)
  const voci = apriBozza(partenza, {id:'doc', provenienza_generazione:{lavorazioni_variante_id:['90','8']},
    json_voci_ai:[{descrizione: 'Fissativo soffitto',unita_misura:'m²',quantita:110,prezzo_unitario:2.5,fonte_prezzo:'ARTECNA',note:'Solo soffitto'}]})
  assert.equal(voci[1].fonte_prezzo,'ARTECNA')
  assert.equal(voci[0].fonte_prezzo,'Bozza salvata')
  const nuova = {...voci[0],id_riga_bozza:undefined,descrizione:'Pittura lavabile',quantita:340,prezzo_unitario:10.50}
  assert.equal(presenteInBozza(nuova,voci),false)
  assert.equal(presenteInBozza({...voci[1],descrizione:'  FISSATIVO SOFFITTO ',unita_misura:'mq'},voci),true)
  const risultato = preparaModifiche(snapshot.contratto,partenza,[{...voci[1],quantita:100}, nuova])
  assert.equal(risultato.eliminate,1)
  assert.deepEqual(risultato.righe.map(r=>r.id),['90',null])
  assert.equal(risultato.righe[0].note,'Solo soffitto')
  assert.equal(risultato.righe[0].quantita_delta,'100')
  assert.equal(partenza[1].quantita_delta,'110')
})
test('Il client rifiuta riferimenti estranei, contrattuali, duplicati e bozze svuotate',()=>{
  const righe = leggiBozza(id,origine)
  const voci = apriBozza(righe)
  for(const dati of [[],[voci[0],voci[0]],[{...voci[0],id_riga_bozza:'100'}],[{...voci[0],prezzo_unitario:0}]]) {
    assert.throws(()=>preparaModifiche(snapshot.contratto,righe,dati))
  }
  for(const errore of [{id:NaN},{id:1e17},{variante_id:'diversa'},{riferimento_variante_lavorazione_id:1},{operazione:'aumento'}]) {
    assert.throws(()=>leggiBozza(id,[{...origine[0],...errore}]))
  }
})
test('Riepilogo e salvataggio condividono l’arrotondamento per singola lavorazione',()=>{
  const {validaRevisione} = modulo('./contesto')
  const [v] = apriBozza(leggiBozza(id,origine))
  assert.equal(validaRevisione([{...v,quantita:100.000103,prezzo_unitario:113.592233},{...v,quantita:1.005,prezzo_unitario:1}],snapshot.contratto),11360.24)
})

const { generaDaQuaderno } = modulo('./da-quaderno')
test('Quaderno ordinario, solo appunti e tariffe pertinenti inviati. Prezzi espliciti e confronto ARTECNA e Sicilia', async t => {
  const fonte = { titolo: 'Cliente riservato', id: 'progetto privato', allegati: ['foto privata'], testo: [
    'Rasatura soffitto, 20 m² a 6 €/m²',
    'Tinteggiatura per interni con pittura lavabile, 42 m²',
    'Verniciatura infissi zincati, 7 m²',
  ].join('\n') }
  const risposta = [
    { ...nuova('Tinteggiatura per interni con pittura lavabile', 42), revisione_confermata: true, id: 'id AI' },
    { ...nuova('Rasatura soffitto', 20), operazione: 'riduzione', riferimento_preventivo_lavorazione_id: '18' },
    { ...nuova('Verniciatura infissi zincati', 7), fonte_prezzo: 'falsa', note: '987 €/mq' },
  ]
  const signal = new AbortController().signal
  const post = t.mock.method(globalThis, 'fetch', async () => Response.json({ voci: risposta }))
  const riservato = [voce('interno', 'Scavo privato', 5)]
  const { voci } = await generaDaQuaderno(fonte, listino.slice(0, 4), riservato, riservato, signal)
  assert.equal(post.mock.callCount(), 1)
  const [url, opzioni] = post.mock.calls[0].arguments
  assert.equal(url, '/api/genera-preventivo-ai')
  assert.equal(opzioni.method, 'POST')
  assert.equal(opzioni.signal, signal)
  assert.doesNotMatch(opzioni.body, /privat|riservato|integrativo/)
  const richiesta = JSON.parse(opzioni.body)
  assert.equal(richiesta.sopralluogo.note, fonte.testo)
  assert.deepEqual(richiesta.foto, [])
  assert.ok(richiesta.prezzi_riferimento.some(r => r.codice === 'A1'))
  assert.deepEqual(voci.map(v => v.prezzo_unitario), [10.5, 6, 0])
  assert.deepEqual(voci[0].priceResolution.alternative.map(a => a.prezzo), [10.5, 8.18])
  assert.match(voci[1].fonte_prezzo, /nel Quaderno · riga 1/)
  assert.equal(voci[2].priceResolution.valutazioneAi, undefined)
  assert.doesNotMatch(JSON.stringify(voci), /987|falsa|id AI/)
  assert.ok(voci.every(v => v.origine_documento === 'manuale' && v.operazione === 'nuova' &&
    v.riferimento_preventivo_lavorazione_id === null && v.daQuadernoAi && v.da_verificare && !v.revisione_confermata))
})

test('Quaderno ordinario, conflitti, quantità assenti, duplicati e avviso preparazioni senza aggiunte automatiche', async t => {
  const fonte = { titolo: '', testo: 'Pittura lavabile pareti, 40 m² a 10,50 €/m²\nFissativo soffitto, 20 m² a 2,50 €/m²' }
  const r = nuova('Pittura lavabile pareti', 40)
  const risposta = [r, r, nuova('Fissativo soffitto', 22), { descrizione: 'Finitura' }]
  t.mock.method(globalThis, 'fetch', async () => Response.json({ voci: risposta }))
  const { voci, avvisi } = await generaDaQuaderno(fonte, [voce('P',r.descrizione), voce('F','Fissativo soffitto')], [], [])
  assert.deepEqual(voci.map(v => v.prezzo_unitario), [0,0,0,0])
  assert.equal(voci[3].quantita, 0)
  assert.equal(voci[3].unita_misura, '')
  assert.match(avvisi.join(' '), /quantità.*prezzi.*duplicate.*rasatura.*fissativo/)
  assert.doesNotMatch(JSON.stringify(voci), /variante/i)
})

test('Quaderno ordinario, rifiuto di risposte incomplete e interruzione prima e dopo la richiesta AI', async t => {
  const genera = (testo, signal) => generaDaQuaderno({ titolo: '', testo }, [], [], [], signal)
  let risposta
  const controller = new AbortController()
  const post = t.mock.method(globalThis, 'fetch', async () => risposta)
  await assert.rejects(genera('  '), /Scrivi/)
  await assert.rejects(genera('Pareti', AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(post.mock.callCount(), 0)
  for (const voci of [null, [], [null], [nuova('', 2)], [nuova('Pareti', -2)], [nuova('Pareti', '1,25 m')]]) {
    risposta = Response.json({ voci })
    await assert.rejects(genera('Pareti'), /AI/)
  }
  risposta = Response.json({ error: 'informazione riservata' }, {status:500})
  await assert.rejects(genera('Pareti'), e => /servizio AI/.test(e.message) && !/riservata/.test(e.message))
  risposta = { ok: true, json: async () => { controller.abort(); return {voci:[nuova('Pareti',1)]} } }
  await assert.rejects(genera('Pareti', controller.signal), { name: 'AbortError' })
})

test('Suggerimenti per soli extra misurati, numerazione originale, campi controllati e fonte immutata', async () => {
  const s = structuredClone({...snapshot,lavorazioni_presenti:3})
  s.lettura.fonti.variante.descrizione = [
    'Rasatura con stucco dolce, 340 + 110 = 450 m² a 6 €/m².',
    '',
    'Fissativo soffitto, 110 m² a 2,50 €/mq.',
    'Pittura traspirante soffitto, 110 m² a 8 €/m².',
    'Prepara le sole lavorazioni aggiuntive.',
  ].join('\n')
  const originali = structuredClone(s)
  const attese = [4,3,1].map((riga,i) => ({riga,quantita:[110,110,450][i],unita_misura:'mq'}))
  let voci = attese
  const handler = creaGeneratoreIntegrativo({
    authorize: async()=>({read:async()=>s, prices:async()=>{throw Error('Non necessario')}}),
    generate:async q=>{
      assert.equal(q.text.format.type,'json_schema')
      assert.equal(q.text.format.strict,true)
      assert.doesNotMatch(JSON.stringify(q),/Scavo in trincea/)
      return {output_text:JSON.stringify({voci})}
    },
  })
  const invia = () => handler(new Request('https://example.test',{headers:{authorization:'Bearer test'}}),
    {tipo:'suggerimenti_integrativo',variante_id:id})
  const r = await invia()
  assert.equal(r.status,200)
  const json = await r.json()
  assert.ok(json.voci.every(v=>v.prezzo_unitario===0 && v.da_verificare && !v.revisione_confermata))
  const prezzi = leggiRispostaIntegrativa(json,s.contratto,[],[],[],s.lettura.fonti)
  assert.deepEqual(prezzi.map(v=>v.prezzo_unitario),[8,2.5,6])
  assert.equal(prezzi[2].note,'340 + 110 = 450 m²')
  for(const difetto of [{riga:2},{riga:3},{quantita:220},{unita_misura:'m3'},{quantita:'110'}]){
    voci = [{...attese[0],...difetto},...attese.slice(1)]
    assert.equal((await invia()).status,502)
  }
  voci = attese.slice(0,2)
  assert.equal((await invia()).status,502)
  assert.deepEqual(s,originali)
  s.lettura.fonti.variante.descrizione += '\nRiduzione di una voce del contratto'
  assert.equal(richiestaIntegrativa(s,[],[],'suggerimenti_integrativo').text.format.type,'json_object')
})
