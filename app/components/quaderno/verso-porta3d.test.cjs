/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let makeWall,validate,check,transform,fresh,doorSwing,geometry,printLayout,compute
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({makeWall,validate}=await import(base+'geometry.js'))
  ;({check,transform,fresh}=await import(base+'project.js'))
  ;({doorSwing,geometry}=await import(base+'render.js'))
  ;({printLayout}=await import(base+'stampa.js'))
  ;({compute}=await import(base+'computo.js'))
})
const point=(x,y)=>({x,y})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const pianta={plan:true,az:0,el:Math.PI/2}
function model(a=point(0,0),b=point(5,0)){
  const w=makeWall(a,b,3,.2)
  const o={id:'porta',kind:'door',w:1,h:2.1,sill:0,at:1.75}
  w.openings.push(o)
  const s={name:'Ingresso',items:[w,makeWall(point(0,4),point(5,4))]}
  return {s,w,o}
}
const symbol=s=>geometry(pianta,s,{}).symbols[0]

test('Porta · invertire l’apertura conserva asse, centro del vano, cerniera, dimensioni e computo',()=>{
  for(const [a,b] of [[point(0,0),point(5,0)],[point(5,0),point(0,0)],[point(4,1),point(4,6)],[point(1,2),point(-2,6)]]){
    const {s,w,o}=model(a,b),old=structuredClone(o),before=symbol(s),stats=compute(s).stats
    assert.equal(before.s,doorSwing(s,w,o))
    o.swing=-doorSwing(s,w,o)
    const after=symbol(s)
    assert.equal(after.s,-before.s)
    assert.deepEqual(after.base,before.base)
    assert.deepEqual(after.u,before.u);assert.deepEqual(after.n,before.n)
    assert.deepEqual(o,{...old,swing:-before.s})
    assert.deepEqual(compute(s).stats,stats)
    assert.equal(check(s),'')
    o.swing=-doorSwing(s,w,o)
    assert.equal(symbol(s).s,before.s)
  }
})

test('Porta · la scelta salvata resta solidale al muro anche se cambia il centro del disegno',()=>{
  const {s,w,o}=model()
  assert.equal(doorSwing(s,w,o),1)
  o.swing=-1;o.display={mode:'transparent',opacity:55}
  const loaded=JSON.parse(JSON.stringify(s))
  loaded.items[1]=makeWall(point(0,-10),point(5,-10))
  assert.equal(check(loaded),'')
  assert.equal(symbol(loaded).s,-1)
  const items=transform(fresh([loaded.items[0]]),{angle:Math.PI/2,x:3,y:7})
  assert.equal(symbol({items}).s,-1)
  near(symbol({items}).n.x,-1)
  assert.equal(items[0].openings[0].display.opacity,55)
})

test('Porte e finestre · il verso è opzionale e accetta solo i segni +1 e −1',()=>{
  const {s,o}=model()
  assert.equal(validate(s),'')
  for(const v of [0,2,'1',true,null,{},Number.NaN]){
    o.swing=v
    assert.notEqual(check(s),'')
  }
  o.swing=1
  assert.equal(validate(s),'')
  o.kind='window';o.sill=.65
  assert.equal(check(s),'')
  o.swing='-1'
  assert.notEqual(check(s),'')
})

test('Porta · anche la stampa include l’arco che sporge all’esterno della stanza',()=>{
  const {s,o}=model()
  const first=printLayout(s,50,'A4','verticale')
  o.swing=-1
  const second=printLayout(s,50,'A4','verticale')
  near(second.all.project(0,0).y-first.all.project(0,0).y,.45*second.all.unit)
  assert.equal(second.count,1)
  assert(second.all.project(0,-1).y>0)
})
