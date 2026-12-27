/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let ext,catalog,project,kernel
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ext=await import(base+'oggetto-esterno.js')
  catalog=await import(base+'catalogo.js')
  project=await import(base+'project.js')
  kernel=await import(base+'kernel.js')
})
const bytes=text=>new TextEncoder().encode(text).buffer
const dxf=(entities,blocks=[])=>ext.readModel('esempio.DXF',bytes([0,'SECTION',2,'HEADER',9,'$INSUNITS',70,4,0,'ENDSEC',
  0,'SECTION',2,'BLOCKS',...blocks,0,'ENDSEC',0,'SECTION',2,'ENTITIES',...entities,0,'ENDSEC',0,'EOF'].join('\r\n')))
const near=(x,y)=>assert(Math.abs(x-y)<1e-7,x+' ≠ '+y)
test('Catalogo · oltre duecento modelli con identificativi unici, misure configurabili e volumi chiusi',()=>{
  const {catalogo,creaOggetto}=catalog
  assert.ok(catalogo.length>=217)
  assert.equal(new Set(catalogo.map(m=>m.key)).size,catalogo.length)
  assert.ok(new Set(catalogo.map(m=>m.cat)).size>=14)
  for(const entry of catalogo.filter(m=>/^(ed|in)-/.test(m.key))){
    for(const k of ['w','d','h','z'])assert(entry.fields.some(([key])=>key===k))
    const {items}=creaOggetto(entry.key)
    const b=ext.personalLayout(items)
    for(const [i,field] of entry.fields.slice(0,3).entries())near(b.sizes[i],field[2])
    for(const item of items){
      if(item.kind==='mesh')kernel.asMesh(item)
      assert.ok(kernel.meshStats(item).volume>0,entry.key)
    }
  }
})
test('Importazione · DXF con INSERT ruotato, scala, base del blocco e coordinate di rilievo',()=>{
  const obj=dxf([0,'INSERT',2,'Tratto',10,500000,20,111111,41,2,42,3,50,90],
    [0,'BLOCK',2,'Tratto',10,100,20,200,0,'LINE',10,100,20,200,11,1100,21,2200,0,'ENDBLK'])
  const b=ext.layout(obj)
  assert.equal(obj.unit,'mm')
  near(b.sizes[0],6);near(b.sizes[1],2)
  const {items}=ext.createExternal(b)
  assert.equal(items[0].kind,'path')
  const [a,c]=items[0].points
  near(a.x,3);near(a.y,-1);near(c.x,-3);near(c.y,1)
  assert.equal(project.check({name:'Blocco',items}),'')
})
test('Importazione · contorno DXF chiuso, arco, cerchio, polilinea curva e avviso per le entità omesse',()=>{
  const obj=dxf([0,'LWPOLYLINE',70,1,90,4,10,0,20,0,10,500,20,0,10,500,20,700,10,0,20,700,
    0,'CIRCLE',10,100,20,200,40,40,0,'ARC',10,0,20,0,40,100,50,300,51,60,
    0,'POLYLINE',70,0,0,'VERTEX',10,10,20,0,42,1,0,'VERTEX',10,50,20,0,0,'SEQEND',
    0,'TEXT',1,'Nota'])
  const {items,warnings}=ext.createExternal(ext.layout(obj))
  assert.equal(items.length,4)
  assert.equal(items[0].points.length,5)
  assert.equal(items[1].points.length,49)
  assert.equal(items[2].points.length,17)
  assert.ok(items[3].points.length>2)
  assert.match(warnings.join(' '),/TEXT/)
})
test('Importazione · OBJ con verso irregolare diventa solido, le copie hanno misure e quote indipendenti',()=>{
  const obj=ext.readModel('Ingresso.OBJ',bytes('v 0 0 0\nv 2 0 0\nv 0 3 0\nv 0 0 1\nf 1 2 3\nf 1 2 4\nf 1 3 4\nf 2 3 4'))
  const b=ext.layout(obj)
  assert.deepEqual(b.sizes,[2,1,3])
  const {items}=ext.createExternal(b)
  assert.equal(items[0].kind,'mesh')
  near(kernel.meshStats(items[0]).volume,1)
  const snapshot=structuredClone(items),copy=ext.resizedCopy(items,ext.personalLayout(items),[1,2,6],1.2)
  assert.notEqual(copy[0].id,items[0].id)
  const sized=ext.personalLayout(copy)
  near(sized.z,1.2)
  near(kernel.meshStats(copy[0]).volume,2)
  assert.deepEqual(items,snapshot)
  assert.equal(project.check({name:'Due copie',items:[...items,...copy]}),'')
})
test('Importazione · le superfici aperte restano senza volume e si possono correggere unità e asse',()=>{
  const raw=ext.readModel('lato.obj',bytes('v 0 0 0\nv 600 0 0\nv 0 450 0\nf 1 2 3'))
  assert.throws(()=>ext.createExternal(ext.layout(raw)),/Unità|unità/)
  const b=ext.layout(raw,'mm','Z')
  assert.deepEqual(b.sizes,[.6,.45,0])
  const {items,warnings}=ext.createExternal(b)
  assert.equal(items[0].kind,'face')
  assert.match(warnings.join(' '),/senza volume/)
  near(kernel.planeArea(items[0].points),.135)
  assert.throws(()=>ext.createExternal(b,[.2,-1,0]))
  assert.throws(()=>ext.createExternal(b,b.sizes,Infinity))
})
test('Importazione · file non supportato e blocchi ricorsivi non producono oggetti',()=>{
  assert.throws(()=>ext.readModel('x.dwg',bytes('AC1032')),/DXF/)
  assert.throws(()=>dxf([0,'LINE',10,'NaN',20,0,11,10,21,10]))
  assert.throws(()=>dxf([0,'INSERT',2,'X',10,0,20,0],[0,'BLOCK',2,'X',10,0,20,0,0,'INSERT',2,'X',10,0,20,0,0,'ENDBLK']),/complesso/)
})

test('Importazione · gradini e mobili a contatto restano solidi distinti con lo stesso volume',()=>{
  for(const key of ['scala','in-modulo-lineare','in-lavatrice','ed-finestra-arco','in-scaldasalviette']){
    const original=catalog.creaOggetto(key),src=[]
    let offset=1
    for(const part of original.items){
      const {vertices,faces}=kernel.asMesh(part)
      for(const v of vertices)src.push('v '+v.x+' '+v.y+' '+v.z)
      for(const f of faces)src.push('f '+f.map(i=>i+offset).join(' '))
      offset+=vertices.length
    }
    const model=ext.readModel('elementi.obj',bytes(src.join('\n')))
    const result=ext.createExternal(ext.layout(model,'m','Z'))
    assert.deepEqual(result.warnings,[],key)
    assert.equal(result.items.length,original.items.length,key)
    assert.ok(result.items.every(m=>m.kind==='mesh'))
    const volume=items=>items.reduce((sum,m)=>sum+kernel.meshStats(m).volume,0)
    near(volume(original.items),volume(result.items))
  }
})
