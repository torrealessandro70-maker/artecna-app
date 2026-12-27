/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let project,selectedContour
before(async()=>{
  project=await import('../../../public/quaderno-3d/v1/editor/project.js')
  ;({selectedContour}=await import('../../../public/quaderno-3d/v1/editor/contorno.js'))
})
const a={x:0,y:0},b={x:3,y:0},c={x:3,y:2},d={x:0,y:2}
function drawing(){
  const {path,meta}=project
  const lines=[path([a,b]),path([b,c]),path([c,d,a])]
  const ids=lines.map(i=>i.id)
  const other=path([b,{x:6,y:1}])
  const scene={name:'Chiusura',items:[...lines,other]}
  const m=meta(scene)
  m.groups.push({name:'Perimetro',id:'gruppo',component:null,angle:0,scale:1,ids:[...ids]})
  m.tags.push({name:'Progetto',id:'categoria',hidden:false,ids:[other.id,ids[0],ids[2]]})
  m.activeStorey='terra'
  m.storeys=[{name:'Terra',id:'terra',z:0,hidden:false,ids:[...ids,other.id]},
    {name:'Primo',id:'primo',z:3,hidden:false,ids:[]}]
  assert.equal(project.check(scene),'')
  return {scene,lines,other,m,match:selectedContour(lines)}
}
test('Chiusura · gruppo, categoria e piano seguono la faccia una volta sola. La scena precedente resta disponibile per Annulla',()=>{
  const {scene,other,match}=drawing()
  const old=structuredClone(scene)
  const next=project.replaceContour(scene,match)
  assert.deepEqual(scene,old)
  assert.deepEqual(next.items,[other,match.face])
  assert.deepEqual(next.meta.groups[0].ids,[match.face.id])
  assert.deepEqual(next.meta.tags[0].ids,[other.id,match.face.id])
  assert.deepEqual(next.meta.storeys[0].ids,[other.id,match.face.id])
  assert.deepEqual(next.meta.storeys[1],old.meta.storeys[1])
  assert.equal(project.check(JSON.parse(JSON.stringify(next))),'')
})
test('Chiusura · non sostituisce linee nascoste, di un altro piano o di gruppi diversi',()=>{
  const {scene,m,match}=drawing()
  m.tags[0].hidden=true
  assert.throws(()=>project.replaceContour(scene,match),/visibili/)
  m.tags[0].hidden=false
  m.activeStorey='primo'
  assert.throws(()=>project.replaceContour(scene,match),/visibili/)
  m.activeStorey='terra'
  m.groups[0].ids.pop()
  assert.throws(()=>project.replaceContour(scene,match),/gruppo/)
  assert.equal(scene.items.length,4)
})
test('Chiusura · le intersezioni vengono segnalate prima di scartare i tratti del disegno',()=>{
  const points=[a,{x:4,y:3},d,b]
  assert.throws(()=>project.closedLine(points))
  assert.equal(project.check({name:'Traccia',items:[project.path([...points,a])]}),'')
})
test('Chiusura · un contorno orizzontale complesso conserva tutti i vertici',()=>{
  const points=Array.from({length:61},(_,i)=>({x:3*Math.cos(i*2*Math.PI/61),y:3*Math.sin(i*2*Math.PI/61),z:2}))
  const face=project.closedLine([...points,points[0]])
  assert.deepEqual(face.points,points)
  assert.equal(project.check({name:'Area',items:[face]}),'')
})
