/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let levelChange,levelSelection,check,copy,sameScene,visible,printLayout,pageBox
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({levelChange,levelSelection}=await import(dir+'livelli.js'))
  ;({check,copy,sameScene,visible}=await import(dir+'project.js'))
  ;({printLayout}=await import(dir+'stampa.js'))
  ;({pageBox}=await import(dir+'base-pdf.js'))
})
function sample(){
  // Segmento SOF0 sintetico, sufficiente per la verifica delle dimensioni.
  const jpeg='data:image/jpeg;base64,'+Buffer.from([255,216,255,192,0,17,8,2,88,3,232,3,1,17,0,2,17,0,3,17,0,255,217]).toString('base64')
  return {name:'Pianta',items:[],underlay:{source:{jpeg,width:1000,height:600,page:2},
    a:{x:50,y:80},b:{x:350,y:480},metres:5,x:-2,y:3,opacity:.8,hidden:false}}
}
const addFloor=s=>levelChange(s,'add',{name:'Primo',z:3})
const addTag=s=>levelChange(s,'category',{name:'Rilievo'})
const onFloor=(s,id)=>levelChange(s,'pdf',{id})
const onTag=(s,id)=>levelChange(s,'pdfTag',{id})
const activate=(s,id)=>levelChange(s,'activate',{id})

test('Livelli PDF · i vecchi disegni condividono la pianta, il piano assegnato limita anche la stampa',()=>{
  const s=sample(),a=addFloor(s),upper=a.meta.activeStorey
  assert.equal(visible(a).underlay,s.underlay)
  const below=onFloor(a,'base')
  assert.equal(below.meta.activeStorey,upper)
  assert.equal(visible(below).underlay,undefined)
  assert.equal(printLayout(visible(below),50),null)
  const active=activate(below,'base')
  assert.equal(visible(active).underlay,active.underlay)
  assert.ok(printLayout(visible(active),50))
  assert.equal(visible(activate(active,upper)).underlay,undefined)
  const shared=onFloor(below,'')
  assert.deepEqual(visible(shared).underlay,s.underlay)
  assert.equal(check(shared),'')
  assert.ok(sameScene(a,shared))
})

test('Livelli PDF · piano e categoria rispettano la visibilità senza aggiungere geometrie fittizie',()=>{
  const s=addTag(addFloor(sample())),tag=s.meta.tags[0].id
  const tagged=onTag(onFloor(s,'base'),tag)
  assert.equal(visible(tagged).underlay,undefined)
  const active=activate(tagged,'base')
  assert.equal(visible(active).underlay,active.underlay)
  assert.deepEqual(active.meta.tags[0].ids,[])
  assert.deepEqual(active.meta.storeys.flatMap(l=>l.ids),[])
  assert.throws(()=>levelSelection(active,tag,true),/Nessun elemento/)
  const hidden=levelChange(active,'toggleTag',{id:tag})
  assert.equal(visible(hidden).underlay,undefined)
  assert.equal(hidden.underlay.hidden,false)
  assert.equal(visible(levelChange(hidden,'toggleTag',{id:tag})).underlay,active.underlay)
  assert.equal(visible(onTag(hidden,'')).underlay.storey,'base')
  const manual=sample()
  manual.underlay.hidden=true
  const moved=onFloor(manual,'base')
  assert.equal(moved.underlay.hidden,true)
  assert.equal(printLayout(visible(moved),50),null)
})

test('Livelli PDF · calibrazione e sorgente restano in cronologia, riaprendo ed eliminando piano o categoria',()=>{
  const s=addTag(addFloor(sample())),id=s.meta.activeStorey,tag=s.meta.tags[0].id
  const old=structuredClone(s)
  const assigned=onFloor(onTag(s,tag),id)
  assert.deepEqual(s,old)
  assert.ok(!sameScene(assigned,s))
  assert.equal(copy(assigned).underlay.source,s.underlay.source)
  const opened=JSON.parse(JSON.stringify(assigned))
  assert.equal(check(opened),'')
  assert.deepEqual(visible(opened).underlay,assigned.underlay)
  assert.deepEqual(pageBox(opened.underlay),pageBox(s.underlay))
  const noFloor=levelChange(opened,'remove',{id})
  assert.equal(noFloor.underlay.tag,tag)
  assert.equal(noFloor.underlay.storey,undefined)
  const clear=levelChange(noFloor,'removeTag',{id:tag})
  assert.equal(check(clear),'')
  assert.deepEqual(visible(clear).underlay,s.underlay)
  assert.deepEqual(opened,assigned)
  assert.equal(levelChange(assigned,'removeTag',{id:tag}).underlay.storey,id)
})

test('Livelli PDF · rifiuta riferimenti inesistenti e metadati non validi',()=>{
  const s=addTag(addFloor(sample()))
  assert.throws(()=>onFloor({name:'Senza PDF',items:[]},'base'),/Importa/)
  assert.throws(()=>onFloor(s,'mancante'),/Piano/)
  assert.throws(()=>onTag(s,'mancante'),/Categoria/)
  for(const key of ['storey','tag']){
    for(const value of [null,10,'','mancante',{},[]])
      assert.notEqual(check({...s,underlay:{...s.underlay,[key]:value}}),'')
    const ref=key==='storey'?'base':s.meta.tags[0].id
    assert.notEqual(check({...sample(),underlay:{...s.underlay,[key]:ref}}),'')
  }
  assert.notEqual(check({...s,underlay:{...s.underlay,storey:'base',extra:true}}),'')
})
