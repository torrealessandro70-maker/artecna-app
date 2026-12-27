/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let planeArea,extrudePlane,asMesh,meshStats,faceNormal,convexParts,push
before(async()=>{
  ;({planeArea,extrudePlane,asMesh,meshStats,faceNormal,convexParts,push}=
    await import('../../../public/quaderno-3d/v1/editor/kernel.js'))
})
const p=(x,y,z)=>({x,y,z})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b)
const face=points=>({id:'faccia1',kind:'face',points,color:'#f2ede4',material:'intonaco',label:'Parete'})
const wall=[p(1,2,1),p(4,2,1),p(4,2,3),p(1,2,3)]
const slope=[p(2,1,1),p(5,1,5),p(5,3,5),p(2,3,1)]
const ell=[[0,0],[3,0],[3,1],[1,1],[1,3],[0,3]].map(([y,z])=>p(-2,y,z))

test('Faccia piana · area reale di parete, falda, profilo concavo e triangolo orizzontale',()=>{
  for(const [ps,area] of [[wall,6],[slope,10],[ell,5],[[p(0,0,3),p(4,0,3),p(0,2,3)],4]]){
    near(planeArea(ps),area)
    near(planeArea([...ps].reverse()),area)
  }
})

test('Faccia piana · spinta firmata, normali uscenti, volume, tenuta e finiture',()=>{
  for(const [points,area,perimeter] of [[wall,6,10],[slope,10,14],[ell,5,12]]){
    for(const ps of [points,[...points].reverse()])for(const d of [.25,-.4]){
      const source=face(ps),original=structuredClone(source),normal=faceNormal(ps)
      const mesh=extrudePlane(source,d)
      assert.equal(mesh.kind,'mesh')
      for(const field of ['id','color','material','label'])assert.equal(mesh[field],source[field])
      assert.deepEqual(asMesh(mesh),mesh)
      assert.equal(mesh.vertices.length,2*ps.length)
      assert.equal(mesh.faces.length,ps.length+2)
      for(const [i,a] of ps.entries()){
        assert.deepEqual(mesh.vertices[i],a)
        assert.notEqual(mesh.vertices[i],a)
        for(const k of ['x','y','z'])near(mesh.vertices[i+ps.length][k]-a[k],d*normal[k])
      }
      for(const [i,f] of mesh.faces.entries()){
        const vertices=f.map(j=>mesh.vertices[j])
        assert.ok(convexParts(vertices).length)
        if(i<2){
          const n=faceNormal(vertices)
          for(const k of ['x','y','z'])near(n[k],(i?1:-1)*Math.sign(d)*normal[k])
        }
      }
      near(meshStats(mesh).volume,area*Math.abs(d))
      near(meshStats(mesh).area,2*area+perimeter*Math.abs(d))
      assert.deepEqual(source,original)
    }
  }
})

test('Faccia piana · la superficie estrusa resta modificabile con Spingi/Tira',()=>{
  const mesh=extrudePlane(face(wall),-.3)
  near(meshStats(push(mesh,1,.1)).volume,6*.4)
  near(meshStats(push(mesh,1,-.1)).volume,6*.2)
  assert.throws(()=>asMesh({...mesh,faces:mesh.faces.slice(1)}),/chiuso/)
})

test('Faccia piana · blocca incroci ad area non nulla, spigoli nulli, rientri sovrapposti e punti fuori piano',()=>{
  const [a,b,c,d]=wall
  for(const points of [
    null,[],[a,b],[a,b,p(6,2,1)],[a,b,b,c,d],[a,b,c,d,a],[a,b,p(2,2,1),c,d],
    [a,c,d,p(2,2,1)],[a,b,c,p(1,2.1,3)],[a,b,{x:4,y:2}],[a,b,p(4,2,NaN)],[a,b,p(Infinity,2,3)]
  ]){
    assert.throws(()=>planeArea(points))
    assert.throws(()=>extrudePlane(face(points),.1))
  }
  assert.throws(()=>planeArea([a,b,c,p(1,2.1,3)]),/planare/)
  for(const d of [0,null,'1',NaN,Infinity,-Infinity])assert.throws(()=>extrudePlane(face(wall),d))
  assert.throws(()=>extrudePlane({...face(wall),kind:'path'},.3))
})

test('Facce del disegno · chiusura del vecchio tracciato, misura, copia, selezione, computo e riapertura',async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  const {check,closedLine,copy,transform}=await import(base+'project.js')
  const {compute}=await import(base+'computo.js')
  const {fit,camera,linePick,boxKeys}=await import(base+'view.js')
  const points=[{x:0,y:0},{x:3,y:0},{x:3,y:0,z:2},{x:0,y:0,z:2}]
  const item=closedLine([...points,points[0]])
  assert.equal(item.kind,'face')
  const drawing={name:'Parete',items:[item]}
  assert.equal(check(drawing),'')
  assert.equal(compute(drawing).stats.faces,6)
  assert.equal(compute(drawing).stats.paths,0)
  const next=copy(drawing)
  transform(next.items,{scale:2,z:1,angle:Math.PI/2})
  assert.equal(check(JSON.parse(JSON.stringify(next))),'')
  assert.equal(next.items[0].points[2].z,5)
  assert.ok(Math.abs(compute(next).stats.faces-24)<1e-8)
  const v={plan:false,az:.59,el:.55}
  fit(v,drawing,800,640)
  assert.equal(v.center.z,1)
  const cam=camera(800,640,v)
  assert.deepEqual(boxKeys(drawing,cam,{x:2,y:2},{x:799,y:639}),[item.id])
  const plan=camera(800,640,{...v,plan:true})
  assert.equal(linePick(plan,drawing,plan.project(1,0)),item.id)
  assert.equal(closedLine([{x:0,y:0},{x:1,y:0},{x:1,y:1}]).kind,'solid')
  assert.throws(()=>closedLine([...points.slice(0,3),{x:0,y:1,z:2}]),/planare/)
  next.items[0].points[1].z=NaN
  assert.notEqual(check(next),'')
})
