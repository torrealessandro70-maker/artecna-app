/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let camera,geometry,render,targetAt,printLayout,preparaMondo,creaMotore
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({camera}=await import(dir+'view.js'))
  ;({geometry,render}=await import(dir+'render.js'))
  ;({targetAt}=await import(dir+'agganci.js'))
  ;({printLayout}=await import(dir+'stampa.js'))
  ;({preparaMondo}=await import(dir+'visore-mondo.js'))
  ;({creaMotore}=await import(dir+'visore-ray.js'))
})
const view=(az=0,plan=false)=>camera(800,600,{plan,unit:100,az,el:.34,dx:0,dy:0,center:{x:2,y:0,z:1.5}})
const shape=(slope=0)=>({items:[{
  kind:'face',id:'f',color:'#c3a382',material:'mattone',
  points:[[0,0],[4,0],[4,1],[1,1],[1,3],[0,3]].map(([x,z])=>({x,y:slope*z,z}))
}]})
const ctx=(extra={})=>new Proxy(extra,{get:(o,k)=>o[k]??(()=>{})})

test('Faccia concava verticale o inclinata • selezione e aggancio sui due lati senza chiudere il vuoto',()=>{
  for(const slope of [0,.5]){
    const scene=shape(slope),before=structuredClone(scene)
    for(const az of [0,Math.PI]){
      const cam=view(az),pick=render(ctx(),scene,cam,{selection:new Set(['f']),face:0})
      const inside=cam.project(.4,slope*2,2),outside=cam.project(2,slope*2,2)
      assert.equal(pick(inside.x,inside.y),'f')
      assert.equal(pick.face(inside.x,inside.y),0)
      assert.equal(pick(outside.x,outside.y),null)
      const hit=targetAt(inside,cam,scene)
      assert.equal(hit.hint,'Faccia')
      assert.equal(hit.faceIndex,0)
      assert.ok(Math.hypot(hit.x-.4,hit.y-slope*2,hit.z-2)<1e-8)
      assert.equal(targetAt(outside,cam,scene),null)
      const {faces}=geometry(cam,scene,{})
      assert.equal(faces.flatMap(f=>f.v).filter(p=>p.edge).length,6)
      assert.ok(faces.every(f=>f.faceIndex===0))
    }
    assert.deepEqual(scene,before)
  }
})

test('Faccia verticale • lo spigolo rimane visibile, agganciabile e stampabile in pianta',()=>{
  const scene=shape(),cam=view(0,true),strokes=[]
  const {faces}=geometry(cam,scene,{})
  assert.ok(faces.length&&faces.every(f=>f.edgeOnly&&f.faceIndex===0))
  render(ctx({stroke(){strokes.push(this.strokeStyle)}}),scene,cam,{selected:'f',grid:false})
  assert.ok(strokes.includes('#0476dd'))
  const hit=targetAt(cam.project(2,0),cam,scene)
  assert.equal(hit.faceIndex,0)
  assert.equal(hit.hint,'Punto medio')
  const {all,count}=printLayout(scene,50)
  assert.equal(count,1)
  assert.equal(all.project(4,0).x-all.project(0,0).x,4*all.unit)
})

test('Faccia inclinata • la sezione taglia la superficie senza aggiungere una chiusura',()=>{
  const scene=shape(.5),cam=view()
  const {faces}=geometry(cam,scene,{section:1.8})
  assert.ok(faces.length&&faces.every(f=>f.faceIndex===0&&f.v.every(p=>p.z<=1.8)))
  assert.equal(geometry(cam,scene,{section:-1}).faces.length,0)
  const {triangles}=preparaMondo(scene,{section:1.8})
  assert.ok(triangles.some(t=>t.mat.kind==='mattone'))
  assert.ok(triangles.every(t=>t.hi[2]<=1.8+1e-8))
})

test('Visore • una sola superficie per i due lati e ingombro tridimensionale',()=>{
  const scene=shape(),{triangles,box}=preparaMondo(scene)
  assert.deepEqual(box.lo,[0,0,0])
  assert.deepEqual(box.hi,[4,0,3])
  assert.equal(triangles.filter(t=>t.mat.kind==='mattone').length,4)
  const {cast}=creaMotore(scene,{az:0,el:.4,direction:1,altitude:.6})
  for(const sign of [-1,1]){
    assert.equal(cast(.4,sign,2,0,-sign,0).item.mat.kind,'mattone')
    assert.equal(cast(2,sign,2,0,-sign,0),null)
  }
})
