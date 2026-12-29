/* eslint-disable @typescript-eslint/no-require-imports -- Componenti TypeScript reali con sessioni di prova. */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs'),ts=require('typescript')
function carica(file){
  const source=readFileSync(__dirname+'/'+file+'.ts','utf8')
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
  const exports={}
  new Function('exports','require',js)(exports,()=>({}))
  return exports
}
const {creaModello,leggiModello,conModello,verificaModello}=carica('modelloSopralluogo3d')
const {eseguiRichiesta}=carica('collegamento3d')
const json=JSON.stringify({formato:'ARTECNA-MODELLO-3',scene:{name:'Rilievo',items:[]}})

test('La pagina può essere cancellata, copiata o spostata senza perdere o duplicare il modello',()=>{
  const modello=creaModello(json)
  const pagine=[{id:'p1',disegni:[],quaderno3D:modello},{id:'p2',disegni:[],workspaceColumns:3}]
  const editor=conModello(pagine,undefined)
  assert.equal(leggiModello(editor),undefined)
  assert.equal(leggiModello(pagine),modello)
  const salvate=conModello([editor[1],{...pagine[0],id:'copia'}],modello)
  assert.deepEqual(salvate,[{...pagine[1],quaderno3D:modello},{...editor[0],id:'copia'}])
  assert.equal(leggiModello(conModello([editor[1]],modello)),modello)
  assert.deepEqual(conModello(editor,undefined),editor)
  assert.throws(()=>conModello([],modello))
  const futuro={versione:2}
  assert.deepEqual(leggiModello(conModello(editor,futuro)),futuro)
})
test('Il salvataggio richiede una risposta completa per account, sopralluogo, revisione e contenuto',()=>{
  const modello=creaModello(json)
  const nota={id:'n',user_id:'u',sopralluogo_id:'s',updated_at:'2026-12-29',disegni:[{quaderno3D:modello}]}
  verificaModello(nota,'u','s',modello)
  for(const variazione of [{user_id:'v'},{sopralluogo_id:'x'},{updated_at:null},{disegni:[]}])
    assert.throws(()=>verificaModello({...nota,...variazione},'u','s',modello))
  assert.throws(()=>verificaModello(nota,'u','s',creaModello(json)))
  assert.throws(()=>verificaModello(nota,'u','s',{...modello,json:'{}'}))
  assert.throws(()=>creaModello('{}'))
  assert.throws(()=>creaModello('x'.repeat(16000001)),/16 MB/)
})
test('Il passaggio al sopralluogo rifiuta account diversi, messaggi fuori contesto e pannelli chiusi',async()=>{
  const salvati=[]
  const c={utente:'u',nota:'s',db:{auth:{getUser:async()=>({data:{user:{id:'u'}}})}},salvaModello:async j=>salvati.push(j)}
  const r={azione:'salva3d',utente:'u',nota:'s',json}
  await assert.rejects(eseguiRichiesta({...c,utente:'v'},r,()=>true))
  await assert.rejects(eseguiRichiesta(c,{...r,nota:'altro'},()=>true))
  await assert.rejects(eseguiRichiesta(c,r,()=>false))
  await assert.rejects(eseguiRichiesta({...c,salvaModello:undefined},r,()=>true))
  assert.deepEqual(salvati,[])
  await eseguiRichiesta(c,r,()=>true)
  assert.deepEqual(salvati,[json])
})
