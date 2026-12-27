/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let prismaMuro,pareteVerticale,muroConVani,corpiParete,anelloMuro,asMesh,meshStats,boolean,extrudePlane,closedLine,validate,makeWall
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({prismaMuro,pareteVerticale,muroConVani,corpiParete,anelloMuro}=await import(base+'prisma-muro.js'))
  ;({asMesh,meshStats,boolean,extrudePlane}=await import(base+'kernel.js'))
  ;({closedLine}=await import(base+'project.js'))
  ;({validate,makeWall}=await import(base+'geometry.js'))
})
const point=(x,y,z=0)=>({x,y,z})
const box=(x=0,y=0,z=3,l=6,t=.2,h=3)=>({
  id:'m',kind:'solid',h,z,color:'#edccba',
  points:[{x,y},{x:x+l,y},{x:x+l,y:y+t},{x,y:y+t}]
})
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' ≠ '+y)
const len=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function rotate(body,r){
  const c=Math.cos(r),s=Math.sin(r)
  return {...body,vertices:body.vertices.map(({x,y,z})=>point(50+x*c-y*s,-12+x*s+y*c,z))}
}
function triangulate(m){
  return {...m,faces:m.faces.flatMap(f=>f.length===4?[[f[0],f[1],f[2]],[f[0],f[2],f[3]]]:[f])}
}
function validWall(item,w){
  const {a,b,t,h,openings}=w
  const wall=makeWall(a,b,h,t)
  wall.openings=openings.map((o,i)=>({...o,id:'foro'+i}))
  assert.equal(validate({name:'Parete',items:[wall]}),'')
  near(meshStats(item).volume,t*(len(a,b)*h-openings.reduce((n,o)=>n+o.w*o.h,0)))
}
const cut=(m,x,sill,w,h)=>boolean(m,box(x,-.1,3+sill,w,.4,h),'subtract')

test('Parete verticale · usa i due estremi della base, compresi i segmenti collineari',()=>{
  const face=closedLine([point(1,2,-1),point(4,6,-1),point(7,10,-1),point(7,10,1.8),point(1,2,1.8)])
  const source=structuredClone(face),r=pareteVerticale(face)
  assert.deepEqual(face,source)
  assert.deepEqual(r,{a:{x:1,y:2},b:{x:7,y:10},z:-1,h:2.8})
  assert.deepEqual(pareteVerticale({...face,points:face.points.slice().reverse()}),{...r,a:r.b,b:r.a})
})
test('Parete verticale · conserva la sagoma dopo spinta in uno dei due versi',()=>{
  const face=closedLine([point(0,0,.4),point(3,4,.4),point(3,4,3.2),point(0,0,3.2)])
  for(const d of [.15,-.15]){
    const body=extrudePlane(face,d)
    const result=prismaMuro(body)
    near(result.z,.4);near(result.h,2.8)
    assert.equal(result.points.length,4)
    for(const p of result.points){
      assert.deepEqual(Object.keys(p),['x','y'])
      assert(body.vertices.some(v=>len(v,p)<1e-8))
    }
  }
})
test('Corpo 3D · base concava e facce triangolate ruotate in pianta',()=>{
  const item=box()
  item.points=[{x:0,y:0},{x:4,y:0},{x:4,y:.2},{x:.2,y:.2},{x:.2,y:3},{x:0,y:3}]
  for(const src of [asMesh(item),triangulate(asMesh(box()))]){
    const body=rotate(src,.35),copy=structuredClone(body)
    const r=prismaMuro(body)
    assert.deepEqual(body,copy)
    assert.equal(r.points.length,src.vertices.length/2)
    near(meshStats({...item,...r}).volume,meshStats(body).volume)
  }
})
test('Parete verticale · nessuna proiezione forzata di piani inclinati o trapezi',()=>{
  for(const ps of [
    [point(0,0),point(4,0),point(4,.01,2.8),point(0,.01,2.8)],
    [point(0,0),point(4,0),point(4,0,2.8),point(0,0,2.7)],
    [point(0,0),point(4,0),point(4,1),point(0,1)]
  ])assert.throws(()=>pareteVerticale(closedLine(ps)),/verticale/)
})
test('Vani · porta e finestre passanti in un muro a quota positiva anche ruotato',()=>{
  const m=cut(cut(cut(asMesh(box()),1,-.05,.9,2.15),3,.8,1.3,1.5),4.8,1.2,.7,.9)
  for(const angle of [0,.63,Math.PI/2,Math.PI,4.81]){
    const item=rotate(m,angle),before=structuredClone(item)
    assert.throws(()=>prismaMuro(item))
    const result=muroConVani(item)
    assert.deepEqual(item,before)
    const {a,b,t,h,z,openings}=result
    near(len(a,b),6);near(t,.2);near(z,3);near(h,3)
    const direct=Math.cos(angle)>=-1e-7
    const list=direct?openings:openings.slice().reverse()
    assert.deepEqual(list.map(i=>i.kind),['door','window','window'])
    for(const [j,[at,w,sill,height]] of [[1.45,.9,0,2.1],[3.65,1.3,.8,1.5],[5.15,.7,1.2,.9]].entries()){
      const opening=list[j]
      near(opening.at,direct?at:6-at)
      near(opening.h,height);near(opening.w,w);near(opening.sill,sill)
    }
    validWall(item,result)
  }
})
test('Vani · conserva un foro singolo al centro senza modificare lo spessore',()=>{
  const item=cut(asMesh(box()),2.5,.9,1,1.3)
  const result=muroConVani(item)
  validWall(item,result)
  assert.equal(result.openings.length,1)
  near(result.openings[0].at,3)
  near(result.a.y,.1);near(result.b.y,.1)
})
test('Vani · finestra senza architrave, spalle più corte dello spessore e tagli rettangolari misti',()=>{
  const m=asMesh(box())
  for(const angle of [0,.5,Math.PI/2,4.2]){
    const item=rotate(cut(m,.1,.9,5.8,2.4),angle),w=muroConVani(item)
    validWall(item,w)
    const [window]=w.openings
    assert.equal(window.kind,'window')
    near(window.at,3);near(window.h,2.1);near(window.w,5.8);near(window.sill,.9)
    const mixed=rotate(cut(cut(cut(m,.8,-.1,.9,2.2),2.6,.8,1,1.3),4.4,1,.8,2.1),angle)
    const result=muroConVani(mixed)
    validWall(mixed,result)
    assert.equal(result.openings.length,3)
    const windows=result.openings.filter(o=>o.kind==='window')
    assert.equal(windows.length,2)
    assert(windows.some(o=>o.sill===1&&o.h===2))
  }
})
test('Corpo 3D · il taglio a tutta altezza conserva i due tronconi e il vano non interrotto',()=>{
  const item=cut(cut(asMesh(box()),2.8,-.1,.4,3.2),1,-.05,.9,2.15)
  for(const angle of [0,.59,Math.PI/4,Math.PI/2]){
    const m=rotate(item,angle),prev=structuredClone(m),parts=corpiParete(m)
    assert.deepEqual(m,prev)
    assert.equal(parts.length,2)
    near(parts.reduce((v,p)=>v+meshStats(p).volume,0),meshStats(m).volume)
    const [door,plain]=parts.sort((a,b)=>b.vertices.length-a.vertices.length)
    const w=muroConVani(door)
    validWall(door,w)
    near(len(w.a,w.b),2.8);near(w.t,.2);near(w.z,3)
    assert.equal(w.openings.length,1)
    const prism=prismaMuro(plain)
    assert.equal(prism.points.length,4)
    near(prism.z,3);near(prism.h,3)
  }
})
test('Corpo 3D · componenti separate anche a quote diverse, nessun muro nei vuoti interni',()=>{
  const m=asMesh(box()),body=boolean(m,box(0,0,7,5,.3,1.8),'union')
  const prisms=corpiParete(body).map(prismaMuro).sort((a,b)=>a.z-b.z)
  assert.equal(prisms.length,2)
  near(prisms[0].z,3);near(prisms[0].h,3);near(prisms[1].z,7);near(prisms[1].h,1.8)
  assert.throws(()=>corpiParete(boolean(m,box(1,.05,4,1,.1,1),'subtract')),/interni/)
  const niche=boolean(m,box(1,-.1,4,1,.2,3),'subtract')
  assert.equal(corpiParete(niche).length,1)
  assert.throws(()=>muroConVani(niche))
})
test('Vani · le dimensioni al limite restano valide dopo una rotazione',()=>{
  for(const t of [.04,.8]){
    const body=boolean(box(0,0,3,6,t,3),box(1,-.1,4,.1,t+.2,.1),'subtract')
    const item=rotate(body,.49),result=muroConVani(item)
    assert.equal(result.t,t)
    assert.equal(result.openings[0].w,.1)
    assert.equal(result.openings[0].h,.1)
    validWall(item,result)
  }
})
test('Anello · il vuoto della stanza resta intatto con quattro spessori e in pianta ruotata',async()=>{
  const {geometry}=await import('../../../public/quaderno-3d/v1/editor/render.js')
  const {area}=await import('../../../public/quaderno-3d/v1/editor/geometry.js')
  const body=boolean(box(0,0,3,7,5,3),box(.12,.25,2,6.53,4.35,5),'subtract')
  for(const angle of [0,.45,Math.PI/2,1.9,-2.16]){
    const m=rotate(body,angle),prev=structuredClone(m),parts=anelloMuro(m)
    assert.deepEqual(m,prev)
    assert.deepEqual(parts.map(w=>w.t).sort((a,b)=>a-b),[.12,.25,.35,.4])
    assert(parts.every(w=>w.h===3&&w.z===3))
    const scene={name:'Stanza',items:parts.map(w=>({...makeWall(w.a,w.b,w.h,w.t),z:w.z}))}
    const {faces}=geometry({plan:true,az:0,el:Math.PI/2},scene,{})
    assert.equal(faces.length,4)
    near(faces.reduce((sum,f)=>sum+area(f.v),0)*3,meshStats(m).volume)
    const c=Math.cos(angle),s=Math.sin(angle)
    const rectangles=faces.map(f=>{
      const xs=f.v.map(p=>(p.x-50)*c+(p.y+12)*s),ys=f.v.map(p=>(p.y+12)*c-(p.x-50)*s)
      const x=Math.min(...xs),X=Math.max(...xs),y=Math.min(...ys),Y=Math.max(...ys)
      near(area(f.v),(X-x)*(Y-y))
      return {x,X,y,Y}
    })
    for(const x of [-.01,.06,3.8,6.78,7.01])for(const y of [-.01,.1,2.4,4.8,5.01]){
      const count=rectangles.filter(r=>x>r.x&&x<r.X&&y>r.y&&y<r.Y).length
      assert.equal(count,Number(x>0&&x<7&&y>0&&y<5&&(x<.12||x>6.65||y<.25||y>4.6)))
    }
  }
})
test('Anello · esclude solai con piccoli fori, scavi ciechi, vuoti multipli e contorni non paralleli',()=>{
  const outer=box(0,0,3,7,5,3)
  const angled=box(.2,.2,2,6.6,4.6,5)
  angled.points[0].x+=.1
  for(const cutter of [box(2,1,2,1,1,5),box(.2,.2,3.5,6.6,4.6,5),box(.02,.2,2,6.6,4.6,5),angled]){
    const body=boolean(outer,cutter,'subtract')
    assert.throws(()=>anelloMuro(body))
  }
  const left=boolean(outer,box(.2,.2,2,3,4.6,5),'subtract')
  const pair=boolean(left,box(3.4,.2,2,3.4,4.6,5),'subtract')
  assert.throws(()=>anelloMuro(pair))
})
test('Corpo 3D · nicchie, vuoti interni, fori verticali, falde e corpi slegati rimangono inalterati',()=>{
  const m=asMesh(box()),slope=structuredClone(m)
  for(const p of slope.vertices)if(p.z===6)p.z+=p.x/10
  for(const body of [
    boolean(m,box(1,-.1,4,1,.2,1),'subtract'),
    boolean(m,box(1,.05,4,1,.1,1),'subtract'),
    boolean(m,box(1,.05,2,1,.1,5),'subtract'),
    boolean(m,box(8,0,3,1,.2,3),'union'),
    cut(cut(m,1,.5,1,.5),1,1.5,1,.5),
    {...m,faces:m.faces.slice(1)},slope
  ]){
    const original=structuredClone(body)
    assert.throws(()=>prismaMuro(body))
    assert.throws(()=>muroConVani(body))
    assert.deepEqual(body,original)
  }
})
