/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let render,geometry,camera,creaMotore,preparaMondo,printLayout
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({render,geometry}=await import(dir+'render.js'))
  ;({camera}=await import(dir+'view.js'))
  ;({creaMotore}=await import(dir+'visore-ray.js'))
  ;({preparaMondo}=await import(dir+'visore-mondo.js'))
  ;({printLayout}=await import(dir+'stampa.js'))
})
const hole={kind:'void',id:'foro',at:2,w:1,sill:.6,h:1.6}
const wall={kind:'wall',id:'muro',a:{x:0,y:0},b:{x:4,y:0},t:.4,h:3,color:'#eeeedd',
  openings:[hole],coatings:{reveal:{color:'#ff0000'}}}
const scene={items:[wall]}
const other=y=>({...wall,id:'altro',openings:[],a:{x:0,y},b:{x:4,y}})
const cam=plan=>camera(960,720,{unit:130,plan,center:{x:2,y:0,z:1.5},az:.25,el:.55,dx:0,dy:0})
function draw(plan,opts,items=scene.items){
  const c=cam(plan),fills=[]
  const ctx=new Proxy({globalAlpha:1,createLinearGradient:()=>({addColorStop(){}}),
    fill(){fills.push(typeof this.fillStyle==='string'?this.fillStyle:'gradiente')}
  },{get:(o,k)=>k in o?o[k]:()=>{}})
  const pick=render(ctx,{items},c,{grid:false,shadows:false,...opts})
  function hit(...point){
    const {x,y}=c.project(...point)
    return [pick(x,y),pick.face(x,y,true)]
  }
  return {hit,fills}
}

test('Foro vuoto · pianta senza anta, ingombro di stampa e selezione esplicita',()=>{
  const {symbols,faces}=geometry(cam(true),scene,{})
  assert.equal(symbols.length,1)
  assert.deepEqual(symbols[0].arc,[])
  assert.equal(symbols[0].tilt,undefined)
  assert(faces.every(f=>f.id==='muro'))
  assert.equal(printLayout(scene,50).count,1)
  const select=draw(true,{pickVoids:true,selected:'foro'}),paint=draw(true,{})
  assert.deepEqual(select.hit(2,0),['foro',null])
  assert.deepEqual(paint.hit(2,0),[null,null])
  assert.deepEqual(select.fills,paint.fills)
  assert.equal(select.fills.length,2)
})

test('Foro vuoto · presa 3D trasparente, spallette e muratura sottostante a filo',()=>{
  const select=draw(false,{pickVoids:true,hover:'foro'}),paint=draw(false,{})
  assert.deepEqual(select.hit(2,0,1.4),['foro',null])
  assert.deepEqual(paint.hit(2,0,1.4),[null,null])
  assert.deepEqual(select.fills,paint.fills)
  assert.deepEqual(paint.hit(2,0,.6),['muro','reveal'])
  assert.deepEqual(paint.hit(1.5,.1,1.4),['muro','reveal'])
  assert.deepEqual(paint.hit(2,0,2.4),['muro','side+'])
  const {faces}=geometry(cam(false),scene,{pickVoids:true})
  assert(faces.every(f=>f.id==='muro'&&!f.voidHit&&!f.detail))
  assert(faces.every(f=>f.v.every(p=>Math.abs(p.y)<=wall.t/2)))
  const cut=draw(false,{pickVoids:true,section:.4})
  assert.notEqual(cut.hit(2,0,.4)[0],'foro')
})

test('Foro vuoto · il pennello attraversa il vano, un oggetto davanti mantiene la precedenza',()=>{
  const point=[2,0,1.4]
  const behind=[wall,other(-1)],front=[wall,other(1)]
  assert.deepEqual(draw(false,{pickVoids:true},behind).hit(...point),['foro',null])
  assert.deepEqual(draw(false,{},behind).hit(...point),['altro','side+'])
  assert.deepEqual(draw(false,{pickVoids:true},front).hit(...point),['altro','side+'])
})

test('Foro vuoto · visore attraversabile fino a terra e senza infisso o soglia',()=>{
  for(const sill of [0,.6]){
    const model={items:[{...wall,openings:[{...hole,sill}]}]}
    const {triangles}=preparaMondo(model)
    assert(triangles.every(t=>['intonaco','base'].includes(t.mat.kind)))
    const {cast}=creaMotore(model,{az:0,el:.55,direction:1,altitude:.6})
    for(const z of [sill+.001,sill+.8,sill+hole.h-.001])
      for(const x of [1.51,2,2.49])assert.equal(cast(x,1,z,0,-1,0),null)
    assert.equal(cast(2,1,sill+hole.h+.1,0,-1,0).item.mat.kind,'intonaco')
    if(sill)assert.equal(cast(2,1,.3,0,-1,0).item.mat.kind,'intonaco')
    else assert.equal(cast(2,0,.1,0,0,-1).item.mat.kind,'base')
    for(const d of [[1,0,0],[-1,0,0],[0,0,1]])
      assert.deepEqual(cast(2,0,sill+.8,...d).item.mat.rgb,[1,0,0])
  }
})
