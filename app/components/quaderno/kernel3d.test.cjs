/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let offset,follow,asMesh,meshStats,boolean,push,camera,render
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({offset,follow,asMesh,meshStats,boolean,push}=await import(base+'kernel.js'))
  ;({render}=await import(base+'render.js'))
  ;({camera}=await import(base+'view.js'))
})
const near=(n,expected)=>assert.ok(Math.abs(n-expected)<1e-7,n+' ≠ '+expected)
const points=xy=>xy.map(([x,y])=>({x,y}))
const cube=(x=0,y=0,z=0,w=1,h=w)=>({
  id:'box',kind:'solid',h,z,color:'#a34143',material:'mattone',
  points:points([[x,y],[x+w,y],[x+w,y+w],[x,y+w]])
})
function check(body,volume,area){
  const stats=meshStats(body)
  near(stats.volume,volume)
  if(area!=null)near(stats.area,area)
  if(body.kind==='mesh'){
    const edges=new Set()
    for(const f of body.faces)for(let i=0;i<f.length;i++){
      const a=f[i],b=f[(i+1)%f.length]
      assert.notEqual(a,b)
      assert.ok(!edges.has(a+':'+b))
      edges.add(a+':'+b)
    }
    for(const key of edges)assert.ok(edges.has(key.split(':').reverse().join(':')))
  }
}
test('Facce piane, quota pavimento e orientamento delle normali',()=>{
  check({...cube(),h:0},0,1)
  const slab=asMesh({...cube(0,0,1,1,.2),kind:'floor'})
  assert.equal(slab.vertices[0].z,.8)
  near(slab.vertices.at(-1).z,1)
  check(slab,.2,2.8)
  check(asMesh({...cube(),points:cube().points.reverse()}),1,6)
  assert.throws(()=>asMesh({...slab,faces:slab.faces.slice(1)}),/chiuso/)
})
test('Offset di entrambi gli orientamenti, concavità e rifiuto del collasso',()=>{
  for(const p of [cube().points,cube().points.reverse()]){
    check({...cube(),points:offset(p,.1)},.64)
    check({...cube(),points:offset(p,-.2)},1.96)
    assert.throws(()=>offset(p,.6))
  }
  const ell=points([[0,0],[3,0],[3,1],[1,1],[1,3],[0,3]])
  check({...cube(),points:offset(ell,.2)},2.76)
  assert.throws(()=>offset(ell,.51))
  assert.throws(()=>offset(points([[0,0],[1,2],[0,1],[2,0]]),.3))
})
test('Seguimi mantiene la sezione su curve a gomito, percorsi chiusi e profili personalizzati',()=>{
  const profile=points([[-.1,0],[.1,0],[.1,.2],[-.1,.2]])
  check(follow(points([[0,0],[2,0],[2,1]]),profile),.12,2.48)
  check(follow(points([[0,0],[1,0],[1,1],[0,1],[0,0]]),profile),.16,3.2)
  check(follow(points([[0,0],[0,3]]),points([[0,0],[.8,0],[.2,.7]])),.84)
  assert.throws(()=>follow(points([[0,0],[.04,0],[.04,1]]),profile))
})
test('Unione, intersezione e differenza 3D con quote diverse, senza modificare gli originali',()=>{
  const a=cube(),b=cube(.5,.4,.7),saved=structuredClone([a,b])
  check(boolean(a,b,'union'),1.91)
  check(boolean(a,b,'intersect'),.09)
  check(boolean(a,b,'subtract'),.91)
  check(boolean(a,cube(1),'union'),2,10)
  check(boolean(a,a,'intersect'),1,6)
  assert.throws(()=>boolean(a,cube(2),'intersect'),/vuoto/)
  assert.throws(()=>boolean(a,cube(1,1,1),'union'),/chiuso/)
  assert.throws(()=>boolean(a,a,'subtract'),/vuoto/)
  assert.deepEqual([a,b],saved)
})
test('Foro passante, cavità chiusa, taglio lungo un piano inclinato',()=>{
  const a=cube()
  check(boolean(a,cube(.25,.25,-.25,.5,1.5),'subtract'),.75,7.5)
  check(boolean(a,cube(.25,.25,.25,.5),'subtract'),.875,7.5)
  const wedge=asMesh(cube(-1,-1,-1,3,1))
  for(const p of wedge.vertices)if(p.z===0)p.z=.25+.5*p.x
  check(boolean(a,wedge,'intersect'),.5)
})
test('Spingi e tira su ogni faccia conservano la tenuta, il colore e il materiale',()=>{
  const a=asMesh(cube())
  for(let f=0;f<a.faces.length;f++){
    const extruded=push(a,f,.2)
    assert.equal(extruded.material,a.material)
    assert.equal(extruded.id,a.id)
    assert.equal(extruded.faces.length,6)
    assert.equal(extruded.vertices.length,8)
    check(extruded,1.2,6.8)
    check(push(a,f,-.25),.75,5)
  }
  check(a,1,6)
  assert.throws(()=>push(a,1,-1),/vuoto/)
  assert.throws(()=>push(a,72,.25),/faccia/)
})
test('Selezione faccia visibile e sezione orizzontale con foro, quote e finiture',()=>{
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{
    get:(o,k)=>o[k]??((...args)=>{assert.ok(args.every(a=>typeof a!=='number'||Number.isFinite(a)),String(k))})
  })
  const view={unit:145,az:.5,el:.35,dx:0,dy:0,center:{x:.5,y:.5,z:.5}}
  const c=camera(800,600,{...view,plan:true})
  const a=asMesh(cube()),b=boolean(a,cube(.25,.25,-.25,.5,1.5),'subtract')
  const draw=(body,section,cam=c)=>render(ctx,{items:[body]},cam,{sun:.6,section,selection:new Set(['box'])})
  const pick=draw(a,null)
  assert.equal(pick(400,300),'box')
  assert.equal(pick.face(400,300),1)
  assert.equal(draw(a,1).face(400,300),1)
  assert.equal(draw(a,-1)(400,300),null)
  assert.equal(draw({...cube(),h:0},null)(400,300),'box')
  const cut=draw(b,.5)
  assert.equal(cut(400,300),null)
  assert.equal(cut(338,300),'box')
  assert.equal(cut.face(338,300),null)
  for(const material of ['rovere','noce','pietra','marmo','cemento','mattone','intonaco','metallo','vetro','tegole','erba']){
    draw({...b,material},.75,camera(800,600,{...view,plan:false}))
  }
})

test('Disegno locale sulla faccia superiore e sulle due facce laterali visibili',async()=>{
  const {pianoFaccia}=await import('../../../public/quaderno-3d/v1/editor/faccia.js')
  const cam=camera(821,600,{plan:false,unit:237,az:.59,el:.55,dx:69,dy:-26,center:{x:.5,y:.5,z:.5}})
  const box=cube(),initial=structuredClone(box)
  for(const [index,start,end] of [
    [1,[.25,.25,1],[.75,.75,1]],
    [3,[1,.25,.25],[1,.75,.75]],
    [4,[.75,1,.25],[.25,1,.75]]
  ]){
    const plane=pianoFaccia(box,index,cam)
    const a=plane.local(cam.project(...start)),b=plane.local(cam.project(...end))
    near(a.x,.25);near(a.y,.25);near(b.x,.75);near(b.y,.75)
    const q=plane.world(a)
    near(q.x,start[0]);near(q.y,start[1]);near(q.z,start[2])
    check(plane.estrudi(a,b,.2),1.05,6.4)
    check(plane.estrudi(b,a,-.25),.9375,6.5)
    check(plane.estrudi(a,b,-2),.75,7.5)
  }
  assert.deepEqual(box,initial)
  assert.throws(()=>pianoFaccia(box,2,cam),/nascosta/)
  assert.throws(()=>pianoFaccia(box,8,cam),/faccia/)
  assert.throws(()=>pianoFaccia({...box,h:0},1,cam),/spessore/)
})
test('Il foro circolare usa il diametro inscritto e attraversa una mesh chiusa',async()=>{
  const {pianoFaccia}=await import('../../../public/quaderno-3d/v1/editor/faccia.js')
  const cam=camera(800,600,{plan:false,unit:220,az:.59,el:.55,dx:0,dy:0,center:{x:.5,y:.5,z:.5}})
  const box=asMesh(cube())
  const plane=pianoFaccia(box,4,cam)
  const a={x:.25,y:.1},b={x:.75,y:.9}
  const area=24*.25**2*Math.sin(Math.PI/24)
  check(plane.estrudi(a,b,-1.2,true),1-area)
  check(plane.estrudi(b,a,.2,true),1+.2*area)
  assert.throws(()=>plane.estrudi(a,b,0),/spessore/)
  assert.throws(()=>plane.estrudi(a,{x:1.04,y:.92},-.1),/esce/)
  assert.throws(()=>plane.estrudi(a,a,.2),/angoli/)
})
test('Rilievo su falda obliqua, vista di taglio e rettangolo che attraversa una rientranza',async()=>{
  const {pianoFaccia}=await import('../../../public/quaderno-3d/v1/editor/faccia.js')
  const cam=camera(800,600,{plan:true,unit:50,dx:0,dy:0,center:{x:1,y:1,z:0}})
  const box=asMesh(cube())
  for(const p of box.vertices)if(p.z===1)p.z+=p.y
  const p=pianoFaccia(box,1,cam)
  const a=p.local(cam.project(.25,.25,1.25)),b=p.local(cam.project(.75,.75,1.75))
  near(p.world(a).z,1.25)
  check(p.estrudi(a,b,.2),1.5+.05*Math.SQRT2)
  assert.throws(()=>pianoFaccia(box,3,cam),/taglio/)
  const recess={...cube(),points:points([[0,0],[3,0],[3,3],[2,3],[2,1],[1,1],[1,3],[0,3]])}
  const u=pianoFaccia(recess,1,cam)
  assert.throws(()=>u.estrudi({x:.5,y:1.5},{x:2.5,y:2.5},.1),/esce/)
  check(u.estrudi({x:0,y:0},{x:1,y:3},.3),7.9)
})
