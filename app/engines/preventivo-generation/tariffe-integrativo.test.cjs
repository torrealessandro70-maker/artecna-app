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
