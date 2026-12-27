/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let camera,pickGuide,guideTarget
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({camera}=await import(dir+'view.js'))
  ;({pickGuide,guideTarget}=await import(dir+'guide-snap.js'))
})
const view=(plan=true,unit=100,el=.38)=>camera(880,650,{plan,unit,az:.49,el,dx:-63,dy:19,center:{x:1.55,y:2.48,z:.82}})
const p=(x,y)=>({x,y})
const guide=(id,a,b,offset=0)=>({id,type:'guide',points:[a,b],offset})
const scene=(...marks)=>({items:[],meta:{marks}})
function target(t,x,y,hint){
  assert.ok(t)
  assert.equal(t.hint,hint)
  assert.equal(t.z,0)
  assert.ok(Math.hypot(t.x-x,t.y-y)<1e-8,JSON.stringify([t,x,y]))
}

test('Guide • selezione della retta infinita più vicina per distanza in pixel',()=>{
  const cam=view(),a=guide('a',p(0,0),p(1,0),.35),b=guide('b',p(0,.5),p(1,.5),-.05)
  const s=scene(a,b)
  assert.equal(pickGuide(cam.project(4,.41),cam,s),b)
  assert.equal(pickGuide(cam.project(-3,.39),cam,s),a)
  assert.equal(pickGuide(cam.project(2,.53),cam,s),b)
  assert.equal(pickGuide(cam.project(2,.531),cam,s),null)
  assert.equal(pickGuide(cam.project(2,.531),cam,s,9),b)
  assert.equal(pickGuide(cam.project(2,.45),cam,s,0),b)
  assert.equal(pickGuide(cam.project(2,.45),cam,s,-1),null)
  target(guideTarget(cam.project(-5,.41),cam,s),-5,.45,'Guida')
  assert.equal(guideTarget(cam.project(2,.531),cam,s),null)
})

test('Guide • estremi reali traslati, incroci e proiezioni rispettano la priorità e l’esclusione',()=>{
  const x=guide('x',p(-1,0),p(1,0),.3),y=guide('y',p(.3,1),p(.3,2),.15)
  const t=guide('t',p(.20,.3),p(.20,3)),s=scene(x,y,t)
  const original=structuredClone(s)
  for(const cam of [view(),view(false)]){
    const q=cam.project(.15,.3)
    target(guideTarget(q,cam,s),.15,.3,'Intersezione')
    target(guideTarget(cam.project(.2,.3),cam,s),.2,.3,'Punto guida')
    target(guideTarget(q,cam,s,{exclude:'y'}),.2,.3,'Punto guida')
    target(guideTarget(q,cam,s,{exclude:'t'}),.15,.3,'Intersezione')
    target(guideTarget(q,cam,scene(x,y),{exclude:'x'}),.15,.3,'Guida')
    target(guideTarget(cam.project(1,.31),cam,s),1,.3,'Punto guida')
    assert.equal(guideTarget(q,cam,scene(x),{exclude:'x'}),null)
  }
  assert.deepEqual(s,original)
})

test('Guide • in assonometria proiezione ortogonale sullo schermo anche con zoom e offset obliquo',()=>{
  const line=guide('g',p(0,0),p(3,4),.25),s=scene(line)
  for(const cam of [view(false,38,.12),view(false,152,.72),view(false,1750),view(true,87)]){
    const a=cam.project(-.2,.15),b=cam.project(2.8,4.15)
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
    const q=cam.project(1,1.75)
    const cursor=d=>p(q.x-d*dy/len,q.y+d*dx/len)
    target(guideTarget(cursor(7.99),cam,s),1,1.75,'Guida')
    target(guideTarget(cursor(-7.99),cam,s),1,1.75,'Guida')
    assert.equal(pickGuide(cursor(8.1),cam,s),null)
    assert.equal(guideTarget(cursor(-8.1),cam,s),null)
  }
})

test('Guide • conta la distanza dal vero incrocio, anche fuori dagli estremi',()=>{
  const x=guide('x',p(1,0),p(3,0)),y=guide('y',p(0,2),p(0,4))
  const other=guide('y2',p(.07,-1),p(.07,-3))
  const cam=view()
  target(guideTarget(cam.project(.06,.01),cam,scene(x,y,other)),.07,0,'Intersezione')
  target(guideTarget(cam.project(.07,.06),cam,scene(x,y)),.07,0,'Guida')
  target(guideTarget(cam.project(.07,.06),cam,scene(x,x)),.07,0,'Guida')
})

test('Guide • niente agganci fantasma su quote, angoli, rette nulle o proiezioni degeneri',()=>{
  const cam=view(),q=cam.project(0,0),a=guide('a',p(0,-1),p(0,1))
  const s=scene({...a,type:'dim'},{...a,type:'angle'},guide('n',p(0,0),p(0,0)),guide('bad',p(0,0),p(NaN,1)))
  for(const state of [s,{},{meta:{marks:{}}},scene(null,{type:'guide'}),scene()]){
    assert.equal(pickGuide(q,cam,state),null)
    assert.equal(guideTarget(q,cam,state),null)
  }
  const flat={project:x=>p(x,0)}
  assert.equal(guideTarget(p(0,0),flat,scene(a)),null)
  s.meta.marks.push(a)
  assert.equal(pickGuide(q,cam,s),a)
  target(guideTarget(q,cam,s),0,0,'Guida')
})
