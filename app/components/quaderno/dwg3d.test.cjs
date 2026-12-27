/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let leggiDWG,layout,createExternal
before(async()=>{
  ;({leggiDWG}=await import('../../../public/quaderno-3d/v1/editor/leggi-dwg.js'))
  ;({layout,createExternal}=await import('../../../public/quaderno-3d/v1/editor/oggetto-esterno.js'))
})
const bytes=s=>new TextEncoder().encode(s).buffer
const file=bytes('AC1032  DWG')
const point=(x,y,z=0)=>({x,y,z})
const line=(name='0')=>({objectName:'LINE',layer:{name},startPoint:point(1,2),endPoint:point(4,2)})
// CadObjectCollection di acad-ts è iterabile e indica la lunghezza con count.
const list=items=>({count:items.length,*[Symbol.iterator](){yield* items}})
function read(items,insUnits=4){
  const doc={modelSpace:{entities:list(items)},header:{insUnits}}
  return leggiDWG(file,{DwgReader:{readFromStream:()=>doc}})
}
test('DWG · unità e coordinate dello spazio modello fino alla posa',()=>{
  const [a,b]=read([line('Assi'),line('Muri')],1)
  assert.equal(a.unit,'in')
  assert.equal(a.up,'Z')
  assert.deepEqual([a.category,b.category],['Assi','Muri'])
  assert.deepEqual(a.paths,[[point(1,2),point(4,2)]])
  const source=layout(a)
  assert.equal(source.sizes[0],3*.0254)
  assert.equal(createExternal(source).items.length,1)
  assert.match(read([line()],0)[0].warnings.join(' '),/scala/)
})
test('DWG · istanze annidate, base, rotazione, scala e layer ereditato',()=>{
  const inner={objectName:'INSERT',block:{name:'Interno',entities:list([line(),line('Altro')])},insertPoint:point(0,0,1)}
  const block={name:'Porta',entities:list([inner]),blockEntity:{basePoint:point(1,2)}}
  const [a,b,c,d]=read([{objectName:'INSERT',block,layer:{name:'Infissi'},insertPoint:point(10,20,3),
    rotation:Math.PI/2,xScale:2,zScale:4,columnCount:2,columnSpacing:15}])
  assert.deepEqual([a.category,b.category,c.category,d.category],['Infissi','Altro','Infissi','Altro'])
  assert.deepEqual(a.paths[0],[point(10,20,7),point(10,26,7)])
  assert.equal(c.paths[0][0].y,35)
  assert.ok(a.name.startsWith('Porta'))
  assert.notEqual(a.name,c.name)
})
test('DWG · arco oltre lo zero, cerchio verticale e polilinea chiusa a quota',()=>{
  const [a,c,p]=read([
    {objectName:'ARC',center:point(0,0),radius:2,startAngle:1.5*Math.PI,endAngle:0},
    {objectName:'CIRCLE',center:point(0,0,7),radius:3,normal:point(1,0)},
    {objectName:'LWPOLYLINE',isClosed:true,vertices:[{bulge:1},{},{}],
      getPoints:()=>[point(1,2,7),point(5,2,7),point(5,3,7)]}
  ])
  assert.ok(a.paths[0].every(p=>p.x>=-1e-10&&p.y<=1e-10))
  assert.ok(c.paths[0].every(p=>p.x===7))
  assert.deepEqual(c.paths[0][0],c.paths[0].at(-1))
  assert.deepEqual(p.paths[0].at(-1),point(1,2,7))
})
test('DWG · mesh poliedrica, indici firmati, facce e colore',()=>{
  const vertices=[point(0,0),point(10,0),point(10,10),point(0,10)]
  const [mesh,face]=read([
    {objectName:'POLYLINE',flags:64,vertices:vertices.map(location=>({location})),
      faces:[{index1:1,index2:-2,index3:3,index4:4}],getActiveColor:()=>({getRgb:()=>[0,128,255]})},
    {objectName:'3DFACE',firstCorner:vertices[0],secondCorner:vertices[1],thirdCorner:vertices[2],fourthCorner:vertices[2]}
  ])
  assert.deepEqual(mesh.faces,[[0,1,2],[0,2,3]])
  assert.deepEqual(mesh.colors,['#0080ff','#0080ff'])
  assert.deepEqual(face.faces,[[0,1,2]])
  assert.equal(createExternal(layout(mesh)).items.length,2)
})
test('DWG · separa i layer, al massimo 250 tratti a parte e 512 vertici a tracciato',()=>{
  const [a,b,c]=read([...Array.from({length:251},()=>line('A')),line('B')])
  assert.deepEqual([a.paths.length,b.paths.length,c.paths.length],[250,1,1])
  assert.equal(c.category,'B')
  const vertices=Array.from({length:515},(_,i)=>({location:point(i,2,i)}))
  const [p]=read([{objectName:'POLYLINE',flags:8,vertices}])
  assert.deepEqual(p.paths.map(ps=>ps.length),[512,4])
  assert.deepEqual(p.paths[0].at(-1),p.paths[1][0])
})
test('DWG · esclude layer spenti, cicli e tipologie non supportate avvisando',()=>{
  const ref={objectName:'INSERT'}
  ref.block={entities:list([ref])}
  const parts=read([ref,{objectName:'3DSOLID'},{...line(),layer:{isOn:false}},line()])
  assert.equal(parts.length,1)
  const warnings=parts[0].warnings.join(' ')
  assert.match(warnings,/3DSOLID/)
  assert.match(warnings,/ciclici/)
  assert.match(warnings,/spenti/)
  assert.throws(()=>read([{objectName:'3DSOLID'}]),/Nessuna geometria/)
})
test('DWG · ferma prima dei cicli i file illeggibili e le matrici eccessive',()=>{
  assert.throws(()=>leggiDWG(bytes('nessun disegno')),/Formato DWG/)
  assert.throws(()=>leggiDWG(file,{DwgReader:{readFromStream(){throw Error('parse')}}}),/non è leggibile/)
  assert.throws(()=>read([{objectName:'INSERT',block:{entities:list([line()])},rowCount:1e6}]),/troppo complesso/)
})
