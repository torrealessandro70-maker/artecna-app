/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let latoInterno,makeRoom,makeWall
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({latoInterno}=await import(dir+'lati-finitura.js'))
  ;({makeRoom,makeWall}=await import(dir+'geometry.js'))
})
const p=(x,y)=>({x,y})
const anello=points=>points.map((a,i)=>makeWall(a,points[(i+1)%points.length]))
const inverti=w=>({...w,a:w.b,b:w.a})

test('Finitura muro · stanza standard e muri tracciati nei due sensi',()=>{
  const [floor,...walls]=makeRoom(p(0,0),p(5,3))
  for(const items of [[floor,...walls],walls]){
    assert.deepEqual(walls.map(w=>latoInterno({items},w)),['side+','side+','side-','side-'])
  }
  const w=inverti(walls[0])
  assert.equal(latoInterno({items:[w,floor]},w),'side-')
  assert.equal(latoInterno({items:[w]},w),null)
})

test('Finitura muro · anello concavo senza pavimento, trasformato e orientato per tratti',()=>{
  const points=[p(0,0),p(6,0),p(6,4),p(5,4),p(5,1),p(1,1),p(1,4),p(0,4)]
    .map(({x,y})=>p(5+.6*x-.8*y,7+.8*x+.6*y))
  const items=anello(points).map((w,k)=>k%2?inverti(w):w)
  items.forEach((w,k)=>assert.equal(latoInterno({items},w),k%2?'side-':'side+'))
  const aperti=items.slice(1)
  assert.equal(latoInterno({items:aperti},aperti[0]),null)
})

test('Finitura muro · due pavimenti, due vani, partizione e ramificazioni cieche',()=>{
  const muro=makeWall(p(3,0),p(3,4))
  const sx=makeRoom(p(0,0),p(2.925,4))[0],dx=makeRoom(p(3.075,0),p(7,4))[0]
  assert.equal(latoInterno({items:[sx,muro]},muro),'side+')
  assert.equal(latoInterno({items:[sx,muro,dx]},muro),null)
  const intorno=anello([p(0,0),muro.a,p(7,0),p(7,4),muro.b,p(0,4)])
  const ramo=makeWall(muro.a,p(2,2))
  const scene={items:[muro,...intorno,ramo]}
  assert.equal(latoInterno(scene,muro),null)
  assert.equal(latoInterno(scene,ramo),null)
  intorno.forEach(w=>assert.equal(latoInterno(scene,w),'side+'))
})

test('Finitura muro · quote e piani distinti non determinano il lato interno',()=>{
  const [floor,wall,...rest]=makeRoom(p(0,0),p(5,3))
  const items=[floor,wall,...rest]
  const meta={storeys:[{ids:[wall.id]},{ids:[floor,...rest].map(i=>i.id)}]}
  assert.equal(latoInterno({items,meta},wall),null)
  wall.z=3
  assert.equal(latoInterno({items},wall),null)
  floor.z=3
  assert.equal(latoInterno({items},wall),'side+')
})
