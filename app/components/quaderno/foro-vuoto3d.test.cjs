/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let project,makeWall,makeRoom,validate,toRoom,compute,demolisciTratto,levelChange,misuraFaccia
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  project=await import(dir+'project.js')
  ;({makeWall,makeRoom,validate,toRoom}=await import(dir+'geometry.js'))
  ;({compute}=await import(dir+'computo.js'))
  ;({demolisciTratto}=await import(dir+'tratto-demolizione.js'))
  ;({levelChange}=await import(dir+'livelli.js'))
  ;({misuraFaccia}=await import(dir+'misura-faccia.js'))
})
const opening=()=>({id:'foro',kind:'void',at:2,w:1,h:2,sill:0})
function scene(...openings){
  const wall=makeWall({x:0,y:0},{x:4,y:0},3,.2)
  wall.openings=openings
  return {name:'Parete',items:[wall]}
}
const quantity=(data,k)=>data.rows.find(r=>r.id===k)?.quantity

test('Foro libero · riapertura, copia, scala e vincolo di piano al muro ospite',()=>{
  const model=scene({...opening(),sill:.7})
  const saved=JSON.parse(JSON.stringify(model))
  assert.deepEqual(saved,model)
  assert.equal(validate(saved),'')
  assert.equal(project.check(saved),'')
  const [copy]=project.transform(project.fresh(saved.items),{angle:Math.PI/2,scale:2})
  const [hole]=copy.openings
  assert.notEqual(hole.id,'foro')
  assert.deepEqual(hole,{...opening(),id:hole.id,at:4,w:2,h:4,sill:1.4})
  assert.equal(project.check({name:'Copia',items:[copy]}),'')
  assert.equal(project.canTransparency(hole),false)
  assert.deepEqual(project.transparencyItems(saved),saved.items)
  const levels=levelChange(saved,'add',{name:'Primo piano',z:3})
  const moved=levelChange(levels,'move',{id:levels.meta.activeStorey,ids:['foro']})
  assert.deepEqual(moved.meta.storeys[1].ids,[saved.items[0].id])
  assert.deepEqual(project.visible(moved).items,saved.items)
})

test('Foro libero · rifiuta infissi residui, quote errate, conflitti, bordi obliqui e id doppi',()=>{
  for(const extra of [
    {swing:1},{hinge:'end'},{display:{mode:'transparent',opacity:30}},
    {glazing:'clear'},{windowType:'ed-vasistas',depth:.1},{doorType:'ed-sezionale',panels:4,depth:.1},
    {paneTone:'frosted'},{frameFinish:'rovere'},{frameColor:'#ff0000'},{depth:.1},
    {sill:-.1},{sill:1.01},{w:.09},{h:.09},{at:.49},{at:3.51},{h:Infinity},{at:NaN}
  ])assert.ok(project.check(scene({...opening(),...extra})),JSON.stringify(extra))
  for(const kind of ['void','door','window']){
    const adjacent={...opening(),kind,id:'secondo',at:3}
    assert.equal(project.check(scene(opening(),adjacent)),'')
    assert.match(project.check(scene(opening(),{...adjacent,at:2.99})),/sovrappongono/)
    assert.ok(project.check(scene(opening(),{...adjacent,id:'foro'})))
  }
  const angle=scene({...opening(),at:.5})
  Object.assign(angle.items[0],{cutA:.1,cutB:0})
  assert.match(project.check(angle),/obliquo/)
})

test('Foro libero · la vista arredata classica non crea infissi inesistenti',()=>{
  const items=makeRoom({x:0,y:0},{x:4,y:3},3)
  const model={name:'Stanza',items}
  items[1].openings.push(opening())
  assert.equal(project.check(model),'')
  assert.equal(toRoom(model),null)
  assert.equal(project.classic(model),null)
  for(const kind of ['door','window']){
    items[1].openings[0].kind=kind
    assert.equal(project.check(model),'')
    assert.equal(project.classic(model).aperture[0].tipo,kind==='door'?'porta':'finestra')
  }
})

test('Foro libero · sottrae i vuoti dai due lati e dal volume, interrompe il battiscopa solo a terra',()=>{
  const model=scene({...opening(),at:1},{...opening(),id:'alto',at:3,h:1,sill:1})
  const data=compute(model,{porta_1000_2000:50,finestra_1000_1000:10})
  assert.equal(data.total,0)
  assert.equal(data.stats.openings,3)
  assert.equal(data.stats.net,9)
  assert.equal(data.stats.windows,0)
  assert.equal(data.stats.doors,0)
  assert.equal(quantity(data,'pareti'),18)
  assert.equal(quantity(data,'muratura'),1.8)
  assert.equal(quantity(data,'battiscopa'),6)
  assert.ok(!data.rows.some(r=>r.unit==='cad'))
  for(const side of ['side+','side-'])assert.equal(misuraFaccia(model.items[0],side,model).area,9)
  model.items[0].openings[0].kind='door'
  model.items[0].openings[1].kind='window'
  const withFrames=compute(model,{porta_1000_2000:50,finestra_1000_1000:10})
  assert.equal(withFrames.stats.net,data.stats.net)
  assert.equal(withFrames.total,60)
})

test('Foro libero · demolizione parziale conserva il foro su un solo tratto e detrae la muratura',()=>{
  const model=scene(opening()),wall=model.items[0]
  assert.throws(()=>demolisciTratto(model,wall.id,1,2),/taglio/)
  const {next}=demolisciTratto(model,wall.id,1,3)
  assert.equal(project.check(next),'')
  assert.deepEqual(next.items.flatMap(w=>w.openings),[{...opening(),at:1}])
  const data=compute(next)
  assert.deepEqual(data.rows.map(r=>[r.id,r.quantity]),[['demo_muratura',.8]])
  assert.equal(compute(next,{},{demoUnit:'m2'}).rows[0].quantity,4)
  assert.equal(compute(next,{},{phaseView:'before'}).stats.net,10)
  assert.equal(compute(next,{},{phaseView:'after'}).stats.net,6)
})
