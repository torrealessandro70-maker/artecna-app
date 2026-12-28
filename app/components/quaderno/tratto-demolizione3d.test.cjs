/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let demolisciTratto,makeWall,along,area,dist,wallCorners,check,meta,group,symbol,compute
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({demolisciTratto}=await import(dir+'tratto-demolizione.js'))
  ;({makeWall,along,area,dist,wallCorners}=await import(dir+'geometry.js'))
  ;({check,meta,group,symbol}=await import(dir+'project.js'))
  ;({compute}=await import(dir+'computo.js'))
})
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' ≠ '+b)
const model=()=>{
  const wall=makeWall({x:1,y:2},{x:5,y:5},2.8,.2)
  wall.id='muro'
  return {name:'Tramezzo',items:[wall]}
}
const openings=()=>[
  {id:'porta',kind:'door',at:.8,w:.8,h:2.1,sill:0,hinge:'end',glazing:'frosted',swing:-1},
  {id:'vetri',kind:'window',at:2.5,w:1.2,h:1.35,sill:.93,depth:.17,windowType:'ed-finestra-due'},
  {id:'uscita',kind:'door',at:4.2,w:.8,h:2.1,sill:0,display:{mode:'transparent',opacity:70}}
]
test('Demolizione · due punti in ordine inverso su un muro diagonale, vani e misure conservati',()=>{
  const s=model(),w=s.items[0]
  Object.assign(w,{openings:openings(),z:.7,label:'Divisorio',material:'mattone',
    display:{mode:'transparent',opacity:55}})
  const original=structuredClone(s)
  const {next,selected}=demolisciTratto(s,w.id,3.2,1.75)
  assert.deepEqual(s,original)
  assert.equal(check(JSON.parse(JSON.stringify(next))),'')
  const [a,b,c]=next.items
  assert.equal(a.id,w.id)
  assert.equal(b.id,selected)
  assert.deepEqual(next.items.map(i=>i.phase),[undefined,'demo',undefined])
  assert.deepEqual(a.a,w.a);assert.deepEqual(a.b,b.a);assert.deepEqual(b.b,c.a);assert.deepEqual(c.b,w.b)
  for(const [j,i] of next.items.entries()){
    const o=w.openings[j],v=i.openings[0]
    assert.deepEqual(i.openings,[{...o,at:v.at}])
    near(dist(along(i,v.at),along(w,o.at)),0)
    for(const key of ['t','z','h','color','material','label','display'])assert.deepEqual(i[key],w[key])
  }
  const originalStats=compute(s).stats,before=compute(next,{},{phaseView:'before'}).stats
  const removed=compute(next,{},{phaseView:'demo'}).stats,after=compute(next,{},{phaseView:'after'}).stats
  for(const key of ['doors','windows','length','gross','net','openings','volume']){
    near(before[key],originalStats[key])
    near(after[key]+removed[key],before[key])
  }
  near(removed.length,1.45);near(removed.net,2.44);near(removed.volume,.488)
  assert.equal(removed.windows,1);assert.equal(removed.doors,0)
})
test('Demolizione · tagli a filo stipite senza duplicare i vani e a partire da un’estremità',()=>{
  const s=model(),w=s.items[0]
  w.openings=openings()
  for(const [a,b,ids] of [[1.2,3.8,['vetri']],[.4,1.2,['porta']],[0,1.9,['porta']],
    [5,3.1,['uscita']],[5,0,['porta','vetri','uscita']]]){
    const {next,selected}=demolisciTratto(s,w.id,a,b)
    const chosen=next.items.find(i=>i.id===selected)
    assert.equal(chosen.phase,'demo')
    assert.deepEqual(chosen.openings.map(o=>o.id),ids)
    assert.equal(next.items.flatMap(i=>i.openings).length,3)
    assert.equal(next.items.length,3-Number(Math.min(a,b)===0)-Number(Math.max(a,b)===5))
  }
})
test('Demolizione · conserva l’impronta delle testate oblique e rifiuta tagli incompatibili',()=>{
  const s=model(),w=s.items[0]
  Object.assign(w,{cutA:-.22,cutB:.18})
  const {next}=demolisciTratto(s,w.id,1,3)
  assert.deepEqual(next.items.map(i=>[i.cutA,i.cutB]),[[-.22,0],[0,0],[0,.18]])
  const [a,b,c]=next.items.map(wallCorners)
  assert.deepEqual([a[0],c[1],c[2],a[3]],wallCorners(w))
  near(dist(a[1],b[0]),0);near(dist(b[2],c[3]),0)
  near(area(a)+area(b)+area(c),area(wallCorners(w)))
  assert.throws(()=>demolisciTratto(s,w.id,.16,2),/obliqua/)
  assert.throws(()=>demolisciTratto(s,w.id,2,4.85),/obliqua/)
})
test('Demolizione · propaga piano e categorie, isola la selezione e rispetta le altre istanze',()=>{
  const s=model(),w=s.items[0],other=makeWall({x:1,y:9},{x:5,y:12},2.8,.2)
  s.items.push(other)
  const m=meta(s),part=symbol([w],'Parete')
  m.parts.push(part)
  group(s,[w.id],'Zona 1',part.id)
  group(s,[other.id],'Zona 2',part.id)
  m.tags.push({id:'muri',name:'Muri',ids:[w.id,other.id],hidden:false},
    {id:'laterizio',name:'Laterizio',ids:[w.id],hidden:true})
  m.storeys=[{id:'piano0',name:'Terra',z:0,hidden:false,ids:[other.id]},
    {id:'piano1',name:'Primo',z:3,hidden:false,ids:[w.id]}]
  m.activeStorey='piano1'
  assert.equal(check(s),'')
  const {next,selected}=demolisciTratto(s,w.id,1,4)
  const ids=next.items.slice(0,3).map(i=>i.id)
  assert.deepEqual(next.meta.tags[0].ids,[...ids,other.id]);assert.deepEqual(next.meta.tags[1].ids,ids)
  assert.deepEqual(next.meta.storeys[1].ids,ids)
  assert.deepEqual(next.meta.storeys[0],m.storeys[0])
  assert.deepEqual(next.meta.groups[0].ids,[ids[0],ids[2]])
  assert.equal(next.meta.groups[0].component,null)
  assert.equal(next.meta.groups.some(g=>g.ids.includes(selected)),false)
  assert.deepEqual(next.meta.groups[1],m.groups[1]);assert.deepEqual(next.meta.parts,m.parts)
  assert.deepEqual(demolisciTratto(s,w.id,0,5).next.meta.groups,[m.groups[1]])
})
test('Demolizione · tagli ripetibili sugli spezzoni conservati, limite di 10 cm e controlli senza modifiche',()=>{
  const s=model(),w=s.items[0]
  const {next,selected}=demolisciTratto(s,w.id,.1,1.2)
  const again=demolisciTratto(next,next.items[2].id,2,2.1)
  assert.equal(again.next.items.filter(i=>i.phase==='demo').length,2)
  assert.throws(()=>demolisciTratto(next,selected,0,.7),/stato di fatto/)
  const other=model();other.items[0].phase='new'
  assert.throws(()=>demolisciTratto(other,w.id,0,1),/stato di fatto/)
  w.openings=openings()
  const original=structuredClone(s)
  for(const [a,b] of [[-.1,2],[5.3,1],[0,NaN],[Infinity,0],[1,1],[.05,2],[0,4.98],[2,2.05]]){
    assert.throws(()=>demolisciTratto(s,w.id,a,b),/tra A e B|10 cm/)
  }
  assert.throws(()=>demolisciTratto(s,w.id,.6,3.1),/porta/)
  assert.throws(()=>demolisciTratto(s,w.id,0,2.5),/finestra/)
  assert.throws(()=>demolisciTratto(s,'altro',0,4),/Seleziona un muro/)
  assert.deepEqual(s,original)
})
