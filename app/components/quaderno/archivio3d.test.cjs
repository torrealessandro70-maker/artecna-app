/* eslint-disable @typescript-eslint/no-require-imports -- Test locali di isolamento e interoperabilità */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const ts=require('typescript'),vm=require('node:vm'),fs=require('node:fs')

async function modulo(){
  global.window={addEventListener(){}}
  return import('../../../public/quaderno-3d/v1/editor/archivio.js')
}

test('Archivio · il modello è isolato per utente e sopralluogo, anche entrando dal cantiere',async()=>{
  const {ambito,apriVersione,pacchetto}=await modulo()
  const a=ambito({utente:'u',nota:'n'})
  assert.equal(ambito({utente:'u',nota:'n',cantiere:{id:'c'}}),a)
  const scene={name:'Bagno',items:[]}
  const r={ambito:a,json:pacchetto(scene)}
  assert.deepEqual(apriVersione(r,a),scene)
  for(const scope of [ambito({utente:'v',nota:'n'}),ambito({utente:'u',nota:'m'}),ambito(null)])
    assert.throws(()=>apriVersione(r,scope),/altro sopralluogo/)
  assert.throws(()=>apriVersione({ambito:a,json:'{}'},a),/non valida/)
})
test('Archivio · bozze a rotazione, le versioni con nome restano disponibili',async()=>{
  const {daScartare}=await modulo()
  const versioni=Array.from({length:24},(_,id)=>({data:id,id,titolo:id===1?'Rilievo':''}))
  assert.deepEqual(daScartare(versioni),[3,2,0])
  assert.equal(versioni.length,24)
})
function prepara(){
  const righe=[],bozze=new Map(),exports={}
  const src=fs.readFileSync(__dirname+'/collegamento3d.ts','utf8')
  const code=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  let conferma=false
  vm.runInNewContext(code,{exports,window:{confirm:()=>conferma},sessionStorage:{getItem:k=>bozze.get(k),setItem:(k,v)=>bozze.set(k,v)},
    require:()=>({leggiListinoManuale:()=>[{codice:'A2',descrizione:'Pittura',prezzo_unitario:14.5,unita_misura:'m²',note:'privato'}],leggiRegionale:()=>[{codice:'SIC24_003',descrizione:'Pareti'}]})})
  const c={utente:'a',nota:'n1',nome:'Bagno',db:{auth:{getUser:async()=>({data:{user:{id:'a'}}}),getSession:async()=>({data:{session:{user:{id:'a'}}}})}},inserisci:t=>righe.push(t)}
  return {c,righe,bozze,...exports,conferma:()=>{conferma=true}}
}
test('Listini · restituisce le sole informazioni necessarie al preventivo',async()=>{
  const {c,eseguiRichiesta:leggi}=prepara()
  const r=await leggi(c,{azione:'prezzi',testo:'pitt',fonte:'ARTECNA'},()=>true)
  assert.equal(r[0].prezzo_unitario,14.5)
  assert.ok(!('note'in r[0]))
  const v=await leggi(c,{azione:'prezzi',testo:'003',fonte:'SIC24'},()=>true)
  assert.equal(v[0].codice,'SIC24_003')
})
test('Passaggio preventivo e variante · conferma, sessione e destinazione obbligatorie',async()=>{
  const {c,righe,bozze,eseguiRichiesta:invia,conferma,chiaveVariante}=prepara()
  const r={azione:'trasferisci',destinazione:'preventivo',testo:'Pittura 4,42 m²'}
  await assert.rejects(invia(c,r,()=>true),/annullato/)
  conferma()
  await assert.rejects(invia(c,r,()=>false),/Riapri/)
  await assert.rejects(invia({...c,utente:'b'},r,()=>true),/Riapri/)
  assert.deepEqual(righe,[])
  await invia(c,r,()=>true)
  assert.deepEqual(righe,[r.testo])
  r.destinazione='variante'
  await assert.rejects(invia(c,r,()=>true),/cantiere/)
  await invia({...c,cantiere:{id:'C1'}},r,()=>true)
  assert.equal(bozze.size,1)
  assert.equal(bozze.get(chiaveVariante('a','C1')),r.testo)
  assert.equal(bozze.get(chiaveVariante('a','C2')),undefined)
  assert.equal(bozze.get(chiaveVariante('b','C1')),undefined)
})
