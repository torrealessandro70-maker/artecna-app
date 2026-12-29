/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let makeRoom,makeWall,compute,check,finishes,meta,impostaDivisione,misuraFaccia,csvComputo,creaOggetto,group,dividiMuro
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({compute,csvComputo}=await import(base+'computo.js'))
  ;({makeRoom,makeWall}=await import(base+'geometry.js'))
  ;({check,finishes,meta,group}=await import(base+'project.js'))
  ;({misuraFaccia}=await import(base+'misura-faccia.js'))
  ;({impostaDivisione}=await import(base+'dividi-faccia.js'))
  ;({creaOggetto}=await import(base+'catalogo.js'))
  ;({dividiMuro}=await import(base+'tratto-demolizione.js'))
})
const point=(x,y)=>({x,y})
const finish=material=>({material,color:finishes[material][1]})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const get=(data,id)=>data.rows.find(r=>r.id===id)?.quantity
const rules=(mode,reveals='deducted',limit=2)=>({mode,reveals,limit})
function bagno(t=.15){
  const items=makeRoom(point(0,0),point(1.7,2.6),2.8,t)
  const walls=items.slice(1)
  walls[0].openings.push({id:'porta',kind:'door',at:.85,w:.8,h:2.1,sill:0})
  for(const [k,w] of walls.entries()){
    impostaDivisione(w,k<2?'side+':'side-',finish('pv_metro'),finish('intonaco'),{height:1.2})
  }
  return {name:'Bagno',items}
}
test('Q1 · il rivestimento interno segue il filo finito anche cambiando spessore',()=>{
  for(const t of [.1,.15,.25]){
    const s=bagno(t)
    assert.equal(check(s),'')
    const data=compute(s,{pareti_pv_metro:20})
    near(data.stats.floors,4.42)
    near(get(data,'pareti_pv_metro'),9.36)
    near(get(data,'pareti_intonaco'),13.04)
    near(get(data,'pareti'),(8.6+8*t)*2.8-.8*2.1)
    near(data.total,187.20)
    const interni=data.wallDetails.map((w,k)=>w[k<2?'side+':'side-'])
    near(interni.reduce((n,f)=>n+f.skirting,0),7.8)
    near(interni.reduce((n,f)=>n+f.net,0),22.4)
    for(const [k,m] of interni.entries()){
      near(m.net,misuraFaccia(s.items[k+1],k<2?'side+':'side-',s).area)
    }
  }
})
test('Q1 · vuoto per pieno sulle sole finiture e tariffa degli imbotti una volta per vano',()=>{
  const s=bagno()
  const base=compute(s)
  near(get(base,'spallette'),.63)
  near(get(base,'architravi'),.12)
  assert.equal(get(base,'davanzali'),undefined)
  const gross=compute(s,{pareti_pv_metro:20,spallette:80},{measureRules:rules('gross')})
  near(get(gross,'pareti_pv_metro'),10.32)
  near(gross.total,206.4)
  near(gross.stats.volume,base.stats.volume)
  near(get(gross,'battiscopa'),get(base,'battiscopa'))
  assert.match(csvComputo(gross),/vuoto per pieno/)
  assert.equal(get(gross,'spallette'),undefined)
  const all=compute(s,{}, {measureRules:rules('gross','all')})
  near(get(all,'spallette'),.63)
  near(get(all,'architravi'),.12)
  assert.equal(get(compute(s,{},{measureRules:rules('net','none')}),'spallette'),undefined)
})
test('Q1 · la soglia è inclusiva e si applica al vano intero anche se attraversa più fasce',()=>{
  const wall=makeWall(point(0,0),point(5,0),3,.2)
  wall.openings=[
    {id:'porta',kind:'door',at:1,w:1,h:2,sill:0},
    {id:'f',kind:'window',at:3,w:1.2,h:1.2,sill:.9}
  ]
  impostaDivisione(wall,'side+',finish('pv_metro'),finish('intonaco'),{height:1.2})
  const s={name:'Interventi',items:[wall]}
  const m=meta(s);m.measureRules=rules('limit','deducted',1.44)
  m.prices={pareti_pv_metro:12}
  const loaded=JSON.parse(JSON.stringify(s))
  assert.equal(check(loaded),'')
  const d=compute(loaded,loaded.meta.prices)
  near(get(d,'pareti_pv_metro'),4.8)
  near(get(d,'pareti_intonaco'),8.2)
  near(d.total,57.6)
  near(get(d,'spallette'),.8)
  near(get(d,'architravi'),.2)
  assert.equal(get(d,'davanzali'),undefined)
  const netto=compute(s,{},{measureRules:rules('limit','deducted',1.4399)})
  near(get(netto,'pareti_pv_metro'),4.44)
  near(get(netto,'davanzali'),.24)
  near(get(netto,'architravi'),.44)
  near(get(netto,'spallette'),1.28)
  for(const r of [null,{},rules('bad'),rules('limit','bad'),rules('net','all',0),rules('net','all',NaN)]){
    s.meta.measureRules=r;assert.match(check(s),/Criteri/)
  }
})
test('Q1 · aperture contigue, alla testata e a tutta altezza senza spallette fittizie',()=>{
  const w=makeWall(point(0,0),point(5,0),3,.2)
  w.openings=[
    {id:'a',kind:'void',at:.5,w:1,h:3,sill:0},
    {id:'b',kind:'void',at:1.5,w:1,h:2,sill:0}
  ]
  const s={name:'Passaggio',items:[w]}
  assert.equal(check(s),'')
  const d=compute(s)
  near(get(d,'spallette'),.6)
  near(get(d,'architravi'),.2)
  assert.equal(get(d,'davanzali'),undefined)
})
test('Q1 · dividere allo stipite non cambia le superfici della porta',()=>{
  const wall=makeWall(point(0,0),point(5,0),3,.2)
  wall.openings=[{id:'p',kind:'door',at:2,w:1,h:2,sill:0}]
  const scene={name:'Porta',items:[wall]}
  const {next}=dividiMuro(scene,wall.id,1.5)
  near(get(compute(next),'spallette'),.8)
})
test('Q1 · due livelli identici si sommano, il doppione sullo stesso livello si esclude',()=>{
  const a=bagno(),b=bagno(),ids=s=>s.items.map(i=>i.id)
  b.items[1].openings[0].id='altra'
  const extra={...b.items[0],id:'dup'}
  const scene={name:'Edificio',items:[...a.items,...b.items,extra]}
  const m=meta(scene);m.storeys=[{id:'t',name:'Terra',z:0,hidden:false,ids:ids(a)},
    {id:'p',name:'Primo',z:3,hidden:false,ids:[...ids(b),'dup']}];m.activeStorey='t'
  assert.equal(check(scene),'')
  const d=compute(scene)
  near(d.stats.floors,8.84);near(d.stats.duplicates,1)
  near(get(d,'pareti_pv_metro'),18.72)
  near(get(d,'spallette'),1.26)
  near(d.stats.doors,2)
  assert.match(d.wallDetails.at(-1).label,/Primo/)
})
test('Q1 · non somma due volte pannelli o gruppi identici sovrapposti',()=>{
  for(const key of ['pv-metro','pv-gres-sabbia','tavolo']){
    const s=creaOggetto(key),c=creaOggetto(key)
    group(s,s.items.map(i=>i.id),'A')
    const original=compute(s)
    s.items.push(...c.items)
    group(s,c.items.map(i=>i.id),'B')
    const d=compute(s)
    assert.deepEqual(d.rows,original.rows)
    assert.equal(d.stats.duplicates,1)
  }
})
test('Q1 · finiture per fase, demolizione esclusa, prezzi salvati e fasce invariate',()=>{
  const s=bagno()
  s.items[1].phase='new'
  s.items[3].phase='demo'
  meta(s).measureRules=rules('gross')
  const d=compute(s,{new_pareti_pv_metro:10})
  assert(!d.phases.demo.rows.some(r=>/pareti|architravi|spallette/.test(r.id)))
  assert.match(d.phases.new.rows[0].description,/vuoto per pieno/)
  near(d.phases.new.total,get(d,'new_pareti_pv_metro')*10)
  assert.equal(get(d,'new_spallette'),undefined)
})
test('Q1 · il nuovo fianco si raccorda ai muri esistenti senza contabilizzarli',()=>{
  const s=bagno()
  s.items[1].phase='new'
  const d=compute(s)
  near(get(d,'new_pareti_pv_metro'),(1.70-.8)*1.20)
  near(d.stats.walls,1)
  near(d.stats.floors,0)
})
test('Q1 · due annotazioni distinte in caso di sostituzione sul posto',async()=>{
  const {aggiornaQuote}=await import('../../../public/quaderno-3d/v1/editor/quote-collegate.js')
  const s={name:'Ripristino',items:['demo','new'].map((phase,i)=>({
    ...makeWall(point(0,0),point(5,0),3-i,.2),phase
  }))}
  meta(s).marks=s.items.map((w,i)=>({type:'surface',id:'nota'+i,area:1,perimeter:2,
    points:[{x:0,y:0,z:0}],source:{id:w.id,face:'side+'}}))
  const out=aggiornaQuote(s)
  assert.equal(check(out),'')
  assert.deepEqual(out.meta.marks.map(m=>m.area),[15,10])
})
