/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con node:test. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let targetAt,basePoint,camera,asMesh,makeWall,makeRoom,transform
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({targetAt,basePoint}=await import(base+'agganci.js'))
  ;({camera}=await import(base+'view.js'))
  ;({transform}=await import(base+'project.js'))
  ;({asMesh}=await import(base+'kernel.js'))
  ;({makeRoom,makeWall}=await import(base+'geometry.js'))
})
const point=(x,y)=>({x,y})
const box=(id='solido',h=2)=>({id,kind:'solid',h,color:'#b7bcc7',points:[point(0,0),point(2,0),point(2,2),point(0,2)]})
const view=(options={})=>camera(980,710,{plan:false,el:.55,az:.6,unit:110,dx:0,dy:0,center:{x:1,y:1,z:1},...options})
const snap=(cam,items,xyz,opts)=>targetAt(cam.project(...xyz),cam,{items},opts)
function matches(hit,[x,y,z],hint){
  assert.ok(hit)
  if(hint)assert.equal(hit.hint,hint)
  assert.ok(Math.hypot(hit.x-x,hit.y-y,hit.z-z)<1e-7,JSON.stringify({hit,x,y,z}))
}

test('Agganci · vertici, punti medi e spigoli 3D con le quote effettive di un solido e di una mesh',()=>{
  const cam=view()
  for(const item of [box(),asMesh(box())]){
    for(const [p,hint] of [
      [[0,0,2],'Vertice'],[[2,2,2],'Vertice'],[[2,1,2],'Punto medio'],
      [[2,2,1],'Punto medio'],[[2,2,.56],'Spigolo'],[[2,.45,2],'Spigolo']
    ])matches(snap(cam,[item],p,{faces:false}),p,hint)
    const p=cam.project(2,2,2)
    matches(targetAt(point(p.x+4,p.y-2),cam,{items:[item]}),[2,2,2],'Vertice')
  }
})

test('Agganci · facce distinte, inclinate e sezionate, con esclusione dell’interno durante il disegno',()=>{
  const cam=view(),solid=box()
  for(const p of [[1,1,2],[2,1,1],[1,2,1]]){
    matches(snap(cam,[solid],p),p,'Faccia')
    assert.equal(snap(cam,[solid],p,{faces:false}),null)
  }
  const mesh=asMesh(solid)
  for(const p of mesh.vertices)p.z+=p.x*.15
  matches(snap(cam,[mesh],[1,1,2.15]),[1,1,2.15],'Faccia')
  for(const item of [solid,mesh]){
    matches(snap(cam,[item],[1,1,.75],{section:.75}),[1,1,.75],'Faccia')
    const top=[1,1,item===mesh?2.15:2]
    matches(snap(cam,[item],top),top,'Faccia')
  }
})

test('Agganci · una faccia più vicina nasconde i vertici dietro il solido, anche in pianta',()=>{
  const cam=view({plan:true}),front=box('davanti'),back={...box('dietro',1),points:[point(1,1),point(1.5,1),point(1.5,1.5),point(1,1.5)]}
  const items=[front,back]
  const at=opts=>snap(cam,items,[1,1,0],opts)
  matches(at({}),[1,1,2],'Faccia')
  assert.equal(at({faces:false}),null)
  assert.equal(at({only:[back.id]}).id,back.id)
  matches(at({exclude:[front.id]}),[1,1,1],'Vertice')
  assert.equal(at({exclude:[front.id,back.id]}),null)
  assert.equal(at({only:[front.id],exclude:[front.id]}),null)
  matches(at({}),[1,1,2],'Faccia')
})

test('Agganci · la sagoma concava lascia libero il vuoto, senza diagonali artificiali',()=>{
  const cam=view({plan:true})
  const concave={...box(),points:[point(0,0),point(2,0),point(2,1),point(1,1),point(1,2),point(0,2)]}
  for(const item of [concave,asMesh(concave)]){
    assert.equal(snap(cam,[item],[1.5,1.5,2]),null)
    matches(snap(cam,[item],[.5,.5,2]),[.5,.5,2],'Faccia')
    assert.equal(snap(cam,[item],[.5,.5,2],{faces:false}),null)
  }
})

test('Agganci · linea verticale con quota per punto, estremi aperti e punto medio',()=>{
  const path={id:'linea',kind:'path',points:[point(1,1),{x:1,y:1,z:1.75},{x:2,y:1,z:2.5}]}
  for(const cam of [view(),view({dx:107,dy:-83,az:-.45,unit:220})]){
    matches(snap(cam,[path],[1,1,0]),[1,1,0],'Vertice')
    matches(snap(cam,[path],[1,1,.875]),[1,1,.875],'Punto medio')
    matches(snap(cam,[path],[1.5,1,2.125]),[1.5,1,2.125],'Punto medio')
    assert.equal(snap(cam,[path],[1.5,1,1.25]),null)
  }
})

test('Agganci · il muro usa lo spessore visibile, i giunti e il taglio corrente',()=>{
  const cam=view({az:0,unit:180}),wall=makeWall(point(0,0),point(2,0),3,.2)
  matches(snap(cam,[wall],[1,.1,1]),[1,.1,1],'Faccia')
  matches(snap(cam,[wall],[2,.1,3]),[2,.1,3],'Vertice')
  const room=makeRoom(point(0,0),point(3,2),3,.2)
  matches(snap(view({plan:true}),room,[-.2,-.2,3]),[-.2,-.2,3],'Vertice')
  matches(snap(cam,room,[1.5,2.2,.28],{cut:true}),[1.5,2.2,.28],'Punto medio')
  matches(snap(cam,room,[1.5,2.2,3],{cut:false}),[1.5,2.2,3],'Punto medio')
})

test('Agganci · ancoraggio di incolla su un vertice reale basso, incluse pavimentazioni e selezioni miste',()=>{
  const triangle={...box(),points:[point(0,2),point(2,0),point(2,2)],z:.22}
  matches(basePoint([triangle]),[0,2,.22])
  matches(basePoint([asMesh(triangle)]),[0,2,.22])
  const floor={...box('floor',.12),kind:'floor'}
  matches(basePoint([triangle,floor]),[0,0,-.12])
  matches(basePoint([makeWall(point(0,0),point(2,0),3,.2)]),[0,-.1,0])
  matches(basePoint([{kind:'path',points:[{x:1,y:2,z:5},{x:2,y:1,z:3}]}]),[2,1,3])
  matches(basePoint([]),[0,0,0])
})

test('Agganci · spostamento di una selezione su un altro solido senza perdere quota e distanze relative',()=>{
  const cam=view(),support={...box('appoggio'),z:.37}
  const objects=[box('a',.6),asMesh(box('b',.8))]
  transform(objects,{x:-3,y:1,z:.3})
  transform([objects[1]],{x:3,z:.2})
  const origin=basePoint(objects)
  const target=snap(cam,[support,...objects],[.6,1.3,2.37],{exclude:objects.map(o=>o.id)})
  assert.equal(target.id,support.id)
  matches(target,[.6,1.3,2.37],'Faccia')
  transform(objects,{x:target.x-origin.x,y:target.y-origin.y,z:target.z-origin.z})
  matches(basePoint(objects),[.6,1.3,2.37])
  matches(basePoint([objects[1]]),[3.6,1.3,2.57])
})

test('Agganci · il cambio di vista o di geometria aggiorna il punto disponibile',()=>{
  const solid=box(),p=[2,2,2]
  for(const cam of [view(),view({dx:33,dy:12,unit:79}),view({plan:true})]){
    matches(snap(cam,[solid],p),p,'Vertice')
  }
  const plan=view({plan:true})
  matches(snap(plan,[{...solid,h:3}],p),[2,2,3],'Vertice')
  assert.equal(snap(plan,[],p),null)
})

test('Agganci · Linea in 3D esclude i vertici dietro una faccia anche con faces:false',()=>{
  const front={...box('davanti',.3),z:1.7}
  for(const cam of [view(),view({az:-1.3,el:.8})]){
    const p=cam.project(1,1,2),back=box('dietro',.25)
    transform([back],cam.ground(p,back.h))
    const items=[back,front]
    const hit=opts=>targetAt(p,cam,{items},opts)
    assert.equal(hit({faces:false}),null)
    matches(hit({faces:true}),[1,1,2],'Faccia')
    const exposed=hit({faces:false,exclude:[front.id]})
    assert.equal(exposed.id,back.id)
    assert.equal(exposed.hint,'Vertice')
  }
})

test('Agganci · precedenza al vertice del solido sull’angolo del pavimento, anche alla stessa quota',()=>{
  const floor={...box('pavimento',.1),kind:'floor'},solid=box()
  for(const items of [[floor,solid],[solid,floor]]){
    for(const faces of [false,true])for(const cam of [view(),view({plan:true})]){
      const corner=[2,2,cam.plan?2:0]
      const hit=snap(cam,items,corner,{faces})
      matches(hit,corner,'Vertice')
      assert.equal(hit.id,solid.id)
      assert.equal(snap(cam,items,corner,{faces,exclude:[solid.id]})?.id,floor.id)
    }
  }
})
