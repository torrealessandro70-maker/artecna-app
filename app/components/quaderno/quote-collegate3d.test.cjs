/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let puntoQuotato,creaQuota,aggiornaQuote,quoteVisibili,invertiAttacchi,makeWall,makeRoom,check,copy,meta,dist
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({puntoQuotato,creaQuota,aggiornaQuote,quoteVisibili,invertiAttacchi}=await import(base+'quote-collegate.js'))
  ;({makeRoom,makeWall,dist}=await import(base+'geometry.js'))
  ;({check,copy,meta}=await import(base+'project.js'))
})
const p=(x,y)=>({x,y})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b)
function stanza(){
  const wall={...makeWall(p(0,0),p(4,0),2.8,.2),id:'m'}
  const scene={name:'Misure',items:[wall]}
  meta(scene)
  return scene
}
const nota=(id,face='side+')=>({type:'surface',id:'s',source:{id,face},points:[{x:2,y:.6,z:0}],area:1,perimeter:2})
const quota=(s,x,y,id='m',hint='Vertice')=>puntoQuotato({x,y,id,hint},s)
const size=(s,n=0)=>dist(...s.meta.marks[n].points)
test('Quote associate · i due spigoli di una parete seguono lunghezza, spessore e rotazione',()=>{
  const s=stanza()
  s.meta.marks.push(creaQuota('dim',[quota(s,0,.1),quota(s,4,.1)]))
  assert.equal(check(s),'')
  assert.equal(aggiornaQuote(s),s)
  const next={...s,items:[{...s.items[0],b:p(0,5),t:.4}]}
  const out=aggiornaQuote(next)
  assert.equal(check(out),'')
  assert.deepEqual(out.meta.marks[0].points,[p(-.2,0),p(-.2,5)])
  near(size(s),4)
  near(size(next),4)
  near(size(out),5)
  const loaded=JSON.parse(JSON.stringify(out))
  assert.equal(check(loaded),'')
  assert.equal(aggiornaQuote(loaded),loaded)
})
test('Quote associate · spigolo e punto medio di una linea con un estremo libero, goniometro',()=>{
  const s=stanza(),line={kind:'path',id:'l',points:[p(4,0),p(4,3)],color:'#ffffff'}
  s.items.push(line)
  const mid=quota(s,4,1.5,'l','Punto medio')
  s.meta.marks.push(creaQuota('dim',[mid,puntoQuotato(p(2,1.5),s)]))
  s.meta.marks.push(creaQuota('angle',[quota(s,0,0),quota(s,4,0,'l'),quota(s,4,3,'l')]))
  line.points[1]=p(6,5)
  const out=aggiornaQuote(s)
  assert.equal(check(out),'')
  assert.deepEqual(out.meta.marks[0].points,[p(5,2.5),p(2,1.5)])
  assert.deepEqual(out.meta.marks[1].points,[p(0,0),p(4,0),p(6,5)])
  assert.equal(s.meta.marks[0].anchors[1],null)
})
test('Quote associate · modifica del vano, soppressione e ripristino senza riscrivere il passato',()=>{
  const s=stanza(),w=s.items[0]
  w.openings=[{id:'p',kind:'door',at:2,w:1,h:2.1,sill:0}]
  s.meta.marks.push(creaQuota('dim',[quota(s,1.5,.1),quota(s,2.5,.1,'p')]),nota('m'))
  const first=aggiornaQuote(s),next=copy(first)
  next.items[0].openings[0].w=.8
  next.items[0].openings[0].at=3
  const out=aggiornaQuote(next)
  assert.equal(check(out),'')
  near(size(first),1)
  near(size(out),.8)
  near(out.meta.marks[1].area,11.2-2.1*.8)
  near(out.meta.marks[1].grossArea,11.2)
  near(out.meta.marks[1].perimeter,13.6)
  assert.deepEqual(first.meta.marks[1].points,out.meta.marks[1].points)
  const removed=aggiornaQuote({...out,items:[{...w,openings:[]}]})
  assert.equal(check(removed),'')
  assert.equal(removed.meta.marks.length,1)
  assert.equal(removed.meta.marks[0].grossArea,undefined)
  near(removed.meta.marks[0].area,11.2)
  assert.equal(aggiornaQuote({...removed,items:[]}).meta.marks.length,0)
  assert.equal(quoteVisibili({...out,items:[]}).meta.marks.length,0)
  assert.equal(out.meta.marks.length,2)
})
test('Quote associate · filo interno, altezza del muro, area e perimetro del pavimento',()=>{
  const s={name:'Bagno',items:makeRoom(p(0,0),p(1.7,2.6),2.8,.15)}
  const [floor,wall]=s.items
  meta(s).marks.push(nota(wall.id),{...nota(floor.id,1),id:'pav'},creaQuota('dim',[quota(s,0,0,wall.id),quota(s,1.7,0,wall.id)]))
  const first=aggiornaQuote(s)
  near(first.meta.marks[0].area,1.7*2.8)
  near(first.meta.marks[1].area,4.42)
  near(size(first,2),1.7)
  const larger=makeRoom(p(0,0),p(3,2.6),3,.2).map((w,j)=>({...w,id:s.items[j].id}))
  const next=aggiornaQuote({...first,items:larger})
  assert.equal(check(next),'')
  near(size(next,2),3)
  near(next.meta.marks[0].area,9)
  near(next.meta.marks[1].perimeter,11.2)
  near(next.meta.marks[1].area,7.8)
})
test('Quote associate · piani distinti, trasferimento della nota e orientamento della parete',()=>{
  const s=stanza()
  const w=s.items[0]
  s.items.push({...w,id:'sopra'})
  s.meta.activeStorey='pt'
  s.meta.storeys=[{id:'pt',name:'Piano terra',z:0,hidden:false,ids:['m']},
    {id:'p1',name:'Primo piano',z:3,hidden:false,ids:['sopra']}]
  s.meta.marks.push(nota('sopra'),creaQuota('dim',[quota(s,0,.1),quota(s,4,.1)]))
  const out=aggiornaQuote(s)
  assert.equal(check(out),'')
  assert.equal(out.meta.marks[0].storey,'p1')
  near(out.meta.marks[0].area,11.2)
  const next=copy(out)
  invertiAttacchi(next.meta.marks,new Set(['m','sopra']))
  assert.equal(next.meta.marks[0].source.face,'side-')
  next.items[0]={...w,a:w.b,b:w.a}
  assert.deepEqual(aggiornaQuote(next).meta.marks[1].points,out.meta.marks[1].points)
})
test('Quote associate · Dividi muro mantiene la quota intera e quella parziale sul lato',async()=>{
  const {dividiMuro}=await import('../../../public/quaderno-3d/v1/editor/tratto-demolizione.js')
  const s=stanza()
  const start=quota(s,0,.1)
  s.meta.marks.push(creaQuota('dim',[start,quota(s,4,.1)]),
    creaQuota('dim',[start,quota(s,3,.1,'m','Spigolo')]),nota('m','b'))
  const {next,selected}=dividiMuro(s,'m',1)
  const result=aggiornaQuote(next)
  assert.equal(check(result),'')
  near(size(result),4)
  near(size(result,1),3)
  assert.equal(result.meta.marks[0].anchors[1].id,selected)
  assert.equal(result.meta.marks[2].source.id,selected)
  assert.equal(s.meta.marks[2].source.id,'m')
  assert.equal(s.meta.marks[0].anchors[1].id,'m')
})
test('Quote associate · file precedenti leggibili, collegamenti non conformi respinti',()=>{
  const s=stanza()
  const old=nota('m')
  delete old.source
  s.meta.marks.push(old,creaQuota('dim',[p(0,0),p(4,0)]))
  assert.equal(check(s),'')
  assert.equal(aggiornaQuote(s),s)
  for(const source of [null,{id:'m',face:'x'},{id:'m',face:-1},{id:'m',face:0,html:'x'},{id:'__proto__',face:'top'}]){
    const bad=copy(s)
    bad.meta.marks[0].source=source
    assert.notEqual(check(bad),'')
  }
  for(const anchors of [[],[null,null],[{id:'m',i:-2},null],[null,{i:0,id:'m',j:2,t:1.04}],{id:'m',i:0}]){
    const bad=copy(s)
    bad.meta.marks[1].anchors=anchors
    assert.notEqual(check(bad),'')
  }
})
