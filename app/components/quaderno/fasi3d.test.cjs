/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let makeWall,meta,check,visible,group,symbol,replacePart,extrudePlane,compute
let vistaFasi,coloriFasi,assegnaFase,nuoviElementi,puntoTratto
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({makeWall}=await import(dir+'geometry.js'))
  ;({meta,check,visible,group,symbol,replacePart}=await import(dir+'project.js'))
  ;({extrudePlane}=await import(dir+'kernel.js'))
  ;({compute}=await import(dir+'computo.js'))
  ;({vistaFasi,coloriFasi,assegnaFase,nuoviElementi,puntoTratto}=await import(dir+'fasi.js'))
})
const model=()=>({name:'Casa',items:['a','b','c','d'].map((id,y)=>({
  ...makeWall({x:0,y},{x:4,y},3,.2),id
}))})
test('Fasi · retrocompatibilità, riassegnazione multipla e validazione del file',()=>{
  const base=model(),s=assegnaFase(base,['a','b'],'demo')
  assert.equal(check(base),'')
  assert.equal(check(JSON.parse(JSON.stringify(s))),'')
  assert.deepEqual(s.items.map(i=>i.phase),['demo','demo',undefined,undefined])
  assert.deepEqual(assegnaFase(s,['a','b'],'existing'),base)
  assert.throws(()=>assegnaFase(base,['a'],'altro'))
  s.items[0].phase='altro'
  assert.match(check(s),/Fase/)
  meta(base).demoUnit='m2'
  assert.equal(check(base),'')
  meta(base).demoUnit='cm'
  assert.match(check(base),/Unità/)
})
test('Fasi · il disegno e il computo condividono i filtri di fase e categoria',()=>{
  const s=assegnaFase(assegnaFase(model(),['a','b'],'demo'),['c'],'new')
  meta(s).tags.push({id:'cat',name:'Nascosti',hidden:true,ids:['a']})
  s.items[1].openings.push({id:'porta',kind:'door',at:2,w:1,h:2.1,sill:0})
  assert.equal(check(s),'')
  const active=visible(s)
  assert.deepEqual(vistaFasi(active,'compare').items.map(i=>i.id),['b','c','d'])
  for(const [phaseView,ids] of Object.entries({before:['b','d'],demo:['b'],new:['c'],after:['c','d']})){
    const shown=vistaFasi(active,phaseView)
    const stats=compute(active,{},{phaseView}).stats
    assert.deepEqual(shown.items.map(i=>i.id),ids)
    assert.equal(stats.length,4*ids.length)
    assert.equal(stats.openings,ids.includes('b')?2.1:0)
  }
  assert.equal(s.items.length,4)
})
test('Fasi · il confronto lascia intatti colori, trasparenze e materiali salvati',()=>{
  const base=model()
  Object.assign(base.items[0],{display:{mode:'transparent',opacity:60},material:'mattone'})
  const scene=assegnaFase(assegnaFase(base,['a'],'new'),['b'],'demo')
  const old=structuredClone(scene)
  const {items}=coloriFasi(scene,'compare')
  assert.notEqual(items[0].color,items[1].color)
  assert.equal(items[0].display,undefined)
  assert.equal(items[0].material,undefined)
  assert.equal(items[2],scene.items[2])
  assert.equal(coloriFasi(scene,'after'),scene)
  assert.deepEqual(scene,old)
})
test('Fasi · Disegna nuovo attribuisce la fase solo alle aggiunte, anche in blocco',()=>{
  const s=model(),next=structuredClone(s)
  next.items[0].t=.3
  next.items.push({...next.items[0],id:'e'},{...next.items[1],id:'f'})
  const out=nuoviElementi(s,next,'new')
  assert.equal(check(out),'')
  assert.deepEqual(vistaFasi(out,'before').items,next.items.slice(0,4))
  assert.deepEqual(vistaFasi(out,'new').items.map(i=>i.id),['e','f'])
  assert.equal(nuoviElementi(s,next,'existing'),next)
})
test('Fasi · aggiorna la geometria di un componente rispettando la fase delle altre copie',()=>{
  const s=assegnaFase(assegnaFase(model(),['a'],'new'),['c'],'demo')
  const part=symbol([s.items[0]],'Divisorio')
  meta(s).parts.push(part)
  for(const item of s.items)group(s,[item.id],part.name,part.id)
  replacePart(s,part)
  assert.equal(check(s),'')
  assert.deepEqual(s.items.map(i=>i.phase),['new',undefined,'demo',undefined])
  const face={id:'faccia',kind:'face',phase:'new',points:[{x:0,y:0,z:0},{x:2,y:0,z:0},{x:2,y:0,z:2},{x:0,y:0,z:2}]}
  assert.equal(extrudePlane(face,.2).phase,'new')
})
test('Fasi · scatto a estremità e stipiti, distanza libera e clic lontano',()=>{
  const w=model().items[0],cam={ground:p=>p,unit:100}
  w.openings.push({at:2,w:1})
  assert.equal(puntoTratto(w,cam,{x:.06,y:.12},true),0)
  assert.equal(puntoTratto(w,cam,{x:2.56,y:.05},true),2.5)
  assert.equal(puntoTratto(w,cam,{x:1.55,y:.05},false),1.55)
  assert.equal(puntoTratto(w,cam,{x:3,y:.7},true),null)
})
