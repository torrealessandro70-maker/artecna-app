/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let leggiBIM,assembleParts,layout,createExternal,isCAD
before(async()=>{
  ;({leggiBIM,assembleParts,isCAD}=await import('../../../public/quaderno-3d/v1/editor/formati-cad.js'))
  ;({layout,createExternal}=await import('../../../public/quaderno-3d/v1/editor/oggetto-esterno.js'))
})
const encode=s=>new TextEncoder().encode(JSON.stringify(s)).buffer
const mesh={mesh_id:3,coordinates:[0,0,0,1,0,0,0,2,0,0,0,3],indices:[0,2,1,0,1,3,1,2,3,2,0,3]}
const element=(x=0)=>({mesh_id:3,type:'Scala',vector:{x,y:0,z:0},rotation:{qx:0,qy:0,qz:0,qw:1},color:{r:35,g:100,b:240,a:255},info:{Name:'Gradino '+x}})
const file=(...elements)=>({schema_version:'1.1.0',meshes:[mesh],elements})
const parse=(...elements)=>leggiBIM(encode(file(...elements)))
test('DWG, IFC, IFCZIP e dotbim attivano il lettore dedicato',()=>{
  for(const name of ['dwg','ifc','ifczip','bim'])assert.equal(isCAD(name),true)
  for(const name of ['obj','rvt','pln','dxf','exe'])assert.equal(isCAD(name),false)
})
test('dotbim conserva posizione relativa, nome, colore e quota di istanze adiacenti',()=>{
  const parts=parse(element(),element(1))
  const model=layout(assembleParts(parts))
  assert.deepEqual(model.sizes,[2,2,3])
  const {items}=createExternal(model,[4,4,6],1)
  assert.deepEqual(items.map(i=>i.kind),['mesh','mesh'])
  assert.deepEqual(items.map(i=>i.label),['Gradino 0','Gradino 1'])
  assert.deepEqual(items.map(i=>i.color),['#2364f0','#2364f0'])
  assert.deepEqual(items.map(i=>Math.min(...i.vertices.map(p=>p.x))),[-2,0])
  assert.deepEqual(items.map(i=>Math.max(...i.vertices.map(p=>p.z))),[7,7])
})
test('dotbim ruota prima di traslare e mantiene i colori sulle facce',()=>{
  const e=element(2)
  e.rotation={qx:0,qy:0,qz:1,qw:1}
  e.face_colors=Array(4).fill([10,16,254,255]).flat()
  const [part]=parse(e)
  assert.ok(Math.abs(part.vertices[1].x-2)<1e-8)
  assert.ok(Math.abs(part.vertices[1].y-1)<1e-8)
  assert.equal(part.colors[3],'#0a10fe')
  assert.equal(part.category,'Scala')
})
test('dotbim esclude solo il triangolo nullo e lo segnala',()=>{
  const doc=file(element())
  doc.meshes=[{...mesh,indices:[0,0,1,...mesh.indices]}]
  const {items,warnings}=createExternal(layout(assembleParts(leggiBIM(encode(doc)))))
  assert.equal(items[0].kind,'mesh')
  assert.match(warnings.join(' '),/allineati/)
})
test('file danneggiati, indici impossibili o trasformazioni mancanti non producono modelli',()=>{
  const doc=file(element())
  for(const item of [{},file(),file({...element(),mesh_id:4}),file({...element(),rotation:{}}),
    {...doc,meshes:[mesh,mesh]},{...doc,meshes:[{...mesh,indices:[0,1,44]}]}])
    assert.throws(()=>leggiBIM(encode(item)),/dotbim/)
})
test('i percorsi e le superfici di layer diversi usano la stessa origine e restano separati',()=>{
  const base={name:'Profilo',unit:'mm',up:'Z',paths:[[{x:0,y:0,z:0},{x:500,y:0,z:0}]],vertices:[],faces:[]}
  const solid={...parse(element(1500))[0],unit:'mm'}
  const data=layout(assembleParts([base,solid]))
  assert.ok(Math.abs(data.sizes[0]-1.501)<1e-10)
  const {items}=createExternal(data)
  assert.deepEqual(items.map(i=>i.kind),['path','mesh'])
  assert.equal(items[0].label,'Profilo')
  assert.throws(()=>assembleParts(Array(641).fill(base)),/singolo elemento/)
  assert.throws(()=>assembleParts([]),/Nessun elemento/)
})
