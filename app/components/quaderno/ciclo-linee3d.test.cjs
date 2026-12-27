/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let strokeContour,draftContact,project,planeArea
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({strokeContour,draftContact}=await import(base+'ciclo-linee.js'))
  project=await import(base+'project.js')
  ;({planeArea}=await import(base+'kernel.js'))
})
const p=(x,y,z=0)=>({x,y,z})
const tail=p(-2,0),a=p(0,0),b=p(3,0),c=p(3,2),d=p(0,2),past=p(0,-1)
const lengths=result=>result.rest.map(r=>project.lineLength(r.item.points)).sort()
const close=(paths,pts)=>{
  const before=structuredClone([paths,pts])
  const match=strokeContour(paths,pts)
  assert.ok(match)
  assert.deepEqual([paths,pts],before)
  assert.equal(project.check({name:'Verifica',items:[match.face,...match.rest.map(r=>r.item)]}),'')
  return match
}
test('Anello interno · ritorno su un vertice della bozza, su un lato o oltre il lato',()=>{
  for(const [pts,residual] of [[[tail,a,b,c,d,a],[2]],[[tail,b,c,d,a],[2]],[[tail,b,c,d,past],[1,2]]]){
    const match=close([],pts)
    assert.equal(match.face.kind,'solid')
    assert.equal(match.face.h,0)
    assert.deepEqual(lengths(match),residual)
    assert.equal(planeArea(match.face.points.map(q=>({...q,z:0}))),6)
    assert.deepEqual(match.ids,[])
  }
})
test('Anello interno · le due eccedenze di un lato esistente conservano categoria, colore, gruppo e piano',()=>{
  const old=project.path([tail,p(4,0)])
  old.label='Base';old.color='#123a96'
  const other=project.path([d,p(-3,4)])
  const scene={name:'Base',items:[old,other]},m=project.meta(scene)
  project.group(scene,[old.id],'Test')
  m.tags.push({id:'c',name:'Categoria',ids:[old.id],hidden:false})
  m.storeys=[{id:'p',name:'Piano',z:0,ids:[old.id,other.id],hidden:false}]
  m.activeStorey='p'
  const initial=structuredClone(scene)
  const match=close(scene.items,[b,c,d,a])
  assert.deepEqual(lengths(match),[1,2])
  const next=project.replaceContour(scene,match)
  assert.deepEqual(scene,initial)
  assert.equal(project.check(next),'')
  assert.deepEqual(next.items[0],other)
  const all=next.items.slice(1).map(i=>i.id)
  assert.deepEqual(next.meta.groups[0].ids,all)
  assert.deepEqual(next.meta.tags[0].ids,all)
  assert.deepEqual(next.meta.storeys[0].ids,[other.id,...all])
  assert.ok(next.items.slice(1,3).every(i=>i.label==='Base'&&i.color===old.color))
})
test('Anello interno · lati verticali e inclinati, attraversamento nello spazio e incrocio solo apparente',()=>{
  for(const slope of [0,1]){
    const pts=[tail,b,c,d,past].map(({x,y})=>p(x,slope*y,y))
    const result=close([],pts)
    assert.equal(result.face.kind,'face')
    assert.ok(Math.abs(planeArea(result.face.points)-6*Math.hypot(slope,1))<1e-8)
  }
  assert.equal(strokeContour([],[tail,b,c,p(0,2,1),p(0,-1,1)]),null)
  assert.equal(strokeContour([],[tail,b,c,p(0,2,1),a]),null)
  assert.equal(strokeContour([],[tail,b,c,d,p(0,.01)]),null)
  assert.equal(strokeContour([],[a,b,a]),null)
})
test('Anello interno · il segmento nuovo attraversa entrambi i lati di una U già disegnata',()=>{
  const u=project.path([past,d,c,p(3,-1)])
  const result=close([u],[tail,p(5,0)])
  assert.deepEqual(lengths(result),[1,1,2,2])
  assert.equal(result.face.points.length,4)
  assert.deepEqual(result.ids,[u.id])
})
test('Anello interno · il contatto in pixel si adatta allo zoom e rispetta la direzione bloccata',()=>{
  const cam={project:(x,y)=>p(100*x,100*y)}
  const identity=q=>q
  assert.deepEqual(draftContact([tail,a,b,c,d],p(4,4),cam,identity),a)
  assert.deepEqual(draftContact([tail,b,c,d],p(0,6),cam,identity),a)
  assert.equal(draftContact([tail,b,c,d],p(0,11),cam,identity),null)
  assert.equal(draftContact([tail,b,c,d],p(0,3),cam,q=>({...q,y:2})),null)
})
