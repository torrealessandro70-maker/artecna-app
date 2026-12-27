/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let pullingPlane,parallelPlanes,solidSnap,asMesh
before(async()=>{
  ;({pullingPlane,parallelPlanes,solidSnap}=await import('../../../public/quaderno-3d/v1/editor/solid-snap.js'))
  ;({asMesh}=await import('../../../public/quaderno-3d/v1/editor/kernel.js'))
})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b)
const box=(id,x,y,w=1,h=1,z=0)=>({id,kind:'solid',h,z,
  points:[{x,y},{x:x+w,y},{x:x+w,y:y+1},{x,y:y+1}]})

test('A filo · allinea le sommità in salita e in discesa anche su basi a quote diverse',()=>{
  const target=box('b',1,0,1,1.057,.3)
  for(const height of [1,1.7]){
    const a=box('a',0,0,1,height),items=[a,target],original=structuredClone(items)
    const planes=parallelPlanes(pullingPlane(a,1),a.id,items,.25)
    const snap=solidSnap(planes,1.357-height+.035,100,.02-height,20-height)
    assert.equal(snap.id,'b')
    near(snap.delta+height,1.357)
    for(const p of snap.loop)near(p.z,1.357)
    assert.ok(snap.loop.includes(snap.point))
    assert.deepEqual(items,original)
  }
})

test('A filo · facce laterali parallele anche ruotate, contatto e allineamento con una mesh',()=>{
  for(const angle of [0,.72,Math.PI/2]){
    const c=Math.cos(angle),s=Math.sin(angle)
    function rotate(item){
      item.points=item.points.map(({x,y})=>({x:x*c-y*s,y:x*s+y*c}))
      return item
    }
    const a=rotate(box('a',0,0)),b=asMesh(rotate(box('b',0,1,1.357)))
    const other=rotate(box('c',1.729,0))
    const source=asMesh(a).faces.map((_,fi)=>pullingPlane(a,fi)).find(({normal:n})=>n.x*c+n.y*s>.999)
    const planes=parallelPlanes(source,a.id,[a,b,other],.25)
    const side=solidSnap(planes,.383,100)
    assert.equal(side.id,'b')
    near(side.delta,.357)
    near(solidSnap(planes,.7,100).delta,.729)
    assert.equal(solidSnap(planes,-.357,100),null)
  }
})

test('A filo · esclude se stesso, superfici fuori portata, inclinate e oggetti estranei',()=>{
  const a=box('a',0,0),far=box('b',2,0,1,1.357)
  const slope={id:'c',kind:'face',points:a.points.map(p=>({...p,z:1.357+p.x*.03}))}
  const planes=parallelPlanes(pullingPlane(a,1),a.id,[a,far,slope,{kind:'path'}],.25)
  assert.deepEqual(planes,[])
})

test('A filo · rispetta zoom, tolleranza, verso del movimento e limiti di altezza',()=>{
  const a=box('a',0,0),b=box('b',1,0,1,1.357)
  const planes=parallelPlanes(pullingPlane(a,1),a.id,[a,b],.25)
  assert.equal(solidSnap(planes,.33,500),null)
  near(solidSnap(planes,.33,100).delta,.357)
  assert.equal(solidSnap(planes,.1,10),null)
  assert.equal(solidSnap(planes,.357,100,0,.35),null)
  assert.equal(solidSnap(planes,-1,100,-.98,2),null)
  assert.equal(solidSnap(planes,0,100),null)
})

test('A filo a distanza · stessa quota, priorità al punto scelto ed esclusione dei riferimenti fuori vista',()=>{
  const a=box('a',0,0),b=box('b',5.5,0,1,1.357),c=box('c',10,0,1,1.38),out=box('out',30,0,1,1.355)
  const cam={w:1300,h:500,project:(x,y,z)=>({x:x*100,y:300+y*20-z*100})}
  const planes=parallelPlanes(pullingPlane(a,1),a.id,[a,b,c,out],.5,cam)
  assert.ok(planes.every(p=>p.far&&p.id!=='out'))
  const reference=solidSnap(planes,.34,100)
  assert.equal(reference.id,b.id)
  assert.equal(reference.fi,1)
  near(reference.point.z,1.357)
  assert.equal(solidSnap(planes,.38,100).id,c.id)
  assert.equal(solidSnap(planes,.38,100,-.98,19,reference).id,b.id)
  assert.equal(solidSnap(planes,.47,100,-.98,19,reference),null)
})
