/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let leggi3D
before(async()=>{
  ;({leggi3D}=await import('../../../public/quaderno-3d/v1/editor/leggi-3d.js'))
})
const bytes=s=>new TextEncoder().encode(s).buffer
const read=doc=>leggi3D('gltf',bytes(JSON.stringify(doc)))
const v=(x,y,z)=>({x,y,z})
const points=[[0,0,0],[1,0,0],[0,1,0]]
const obj=points.map(p=>'v '+p.join(' ')).join('\n')+'\n'
const facet=['facet normal 0 0 1','outer loop',...points.map(p=>'vertex '+p.join(' ')),'endloop','endfacet'].join('\r\n')
function binarySTL(){
  const buffer=new ArrayBuffer(134)
  new Uint8Array(buffer).set(new TextEncoder().encode('solid intestazione binaria'))
  const view=new DataView(buffer)
  view.setUint32(80,1,true)
  points.flat().forEach((value,i)=>view.setFloat32(96+4*i,value,true))
  return buffer
}

test('Importazione OBJ · riferimenti relativi, UV e normali, poligoni, commenti e più oggetti',()=>{
  const source='\ufeffmtllib materiali.mtl\no Primo\n'+obj+'v -2.5e-2 .5 +3\n'+
    'f -4//1 -3/2/1 -2/3 -1 # quadrilatero\no Secondo\nf 1 3 2 1'
  const m=leggi3D('OBJ',bytes(source))
  assert.deepEqual(m.vertices,[...points.map(p=>v(...p)),v(-.025,.5,3)])
  assert.deepEqual(m.faces,[[0,1,2,3],[0,2,1]])
  assert.equal(m.unit,'m')
  assert.equal(m.up,'Y')
  assert.match(m.warnings.join(' '),/MTL/)
})
test('Importazione OBJ · rifiuta indici inesistenti, coordinate non finite, poligoni malformati e file senza superfici',()=>{
  for(const s of ['f 0 1 2','f -4 1 2','f 1 2 3/','f 1 2 3x','f 1 2','f 1 1 2','f 1 2 4','l 1 2 3',
    'v NaN 2 3\nf 1 2 3','v 1e500 2 3\nf 1 2 3','v 1 2\nf 1 2 3']){
    assert.throws(()=>leggi3D('obj',bytes(obj+s)))
  }
})
test('Importazione STL · triangoli ASCII in più blocchi e binario con intestazione solid',()=>{
  const tri='solid esempio\n'+facet+'\nendsolid esempio\n'
  const ascii=leggi3D('stl',bytes(tri+tri.toUpperCase()))
  const binary=leggi3D('stl',binarySTL())
  for(const m of [ascii,binary]){
    assert.equal(m.unit,'mm')
    assert.equal(m.up,'Z')
    assert.deepEqual(m.vertices.slice(0,3),points.map(p=>v(...p)))
    assert.deepEqual(m.faces[0],[0,1,2])
  }
  assert.deepEqual(ascii.faces,[[0,1,2],[3,4,5]])
  assert.equal(binary.faces.length,1)
})
test('Importazione STL · rileva troncamenti, facce incomplete e coordinate non numeriche',()=>{
  const data=binarySTL()
  new DataView(data).setFloat32(96,Infinity,true)
  for(const input of [data,data.slice(0,-1),bytes('solid a\n'+facet),bytes('solid a\nvertex 0 0 1\nendsolid'),
    bytes('solid a\n'+facet.replace('vertex 0 0 0','')+'\nendsolid a')]){
    assert.throws(()=>leggi3D('stl',input))
  }
})

// Posizioni intercalate e indici con scarto sia della vista sia del descrittore.
function fixture(){
  const data=Buffer.alloc(64)
  points.forEach((p,i)=>p.forEach((n,j)=>data.writeFloatLE(n,8+i*16+j*4)))
  for(let i=0;i<3;i++)data.writeUInt16LE(i,58+i*2)
  const doc={
    asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{translation:[2,3,4],children:[1]},{mesh:0}],
    buffers:[{byteLength:data.length,uri:'data:application/octet-stream;base64,'+data.toString('base64')}],
    bufferViews:[{buffer:0,byteOffset:4,byteLength:52,byteStride:16},{buffer:0,byteOffset:56,byteLength:8}],
    accessors:[
      {bufferView:0,byteOffset:4,count:3,type:'VEC3',componentType:5126},
      {bufferView:1,byteOffset:2,count:3,type:'SCALAR',componentType:5123}
    ],
    meshes:[{primitives:[{attributes:{POSITION:0},indices:1,material:0}]}],
    materials:[{pbrMetallicRoughness:{baseColorFactor:[1,.5,0,1]}}]
  }
  return {doc,data}
}
function makeGLB(doc,data){
  delete doc.buffers[0].uri
  const json=Buffer.from(JSON.stringify(doc))
  const words=(...numbers)=>{
    const b=Buffer.alloc(numbers.length*4)
    numbers.forEach((n,i)=>b.writeUInt32LE(n,i*4))
    return b
  }
  const padded=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)])
  const file=Buffer.concat([words(0x46546c67,2,28+padded.length+data.length,padded.length,0x4e4f534a),
    padded,words(data.length,0x004e4942),data])
  return file.buffer.slice(file.byteOffset,file.byteOffset+file.length)
}
test('Importazione glTF e GLB · geometria incorporata, scala, rotazione, gerarchia e colore sRGB',()=>{
  const {doc,data}=fixture()
  doc.nodes[1].scale=[2,3,1]
  doc.nodes[1].rotation=[0,0,Math.SQRT1_2,Math.SQRT1_2]
  const actual=read(doc)
  assert.deepEqual(leggi3D('glb',makeGLB(doc,data)),actual)
  const rounded=actual.vertices.map(p=>Object.values(p).map(n=>Number(n.toFixed(5))))
  assert.deepEqual(rounded,[[2,3,4],[2,5,4],[-1,3,4]])
  assert.deepEqual(actual.faces,[[0,1,2]])
  assert.deepEqual(actual.colors,['#ffbc00'])
  assert.equal(actual.up,'Y')
  assert.equal(actual.unit,'m')
})
test('Importazione glTF · rispetta la scena attiva, le istanze, le matrici riflesse e il verso dei triangoli',()=>{
  const {doc}=fixture()
  doc.nodes.push({mesh:0,matrix:[-1,0,0,0,0,1,0,0,0,0,1,0,5,0,0,1]},{mesh:0})
  doc.scenes[0].nodes.push(2)
  doc.scenes.push({nodes:[3]})
  delete doc.meshes[0].primitives[0].indices
  const out=read(doc)
  assert.deepEqual(out.vertices.slice(3),[v(5,0,0),v(4,0,0),v(5,1,0)])
  assert.deepEqual(out.faces,[[0,1,2],[3,5,4]])
  assert.deepEqual(out.colors,['#ffbc00','#ffbc00'])
  assert.match(out.warnings.join(' '),/scena predefinita/)
})
test('Importazione glTF · triangoli a striscia o ventaglio e scene senza indici espliciti',()=>{
  const {doc}=fixture()
  const p=doc.meshes[0].primitives[0]
  delete p.indices
  delete doc.scenes
  delete doc.scene
  doc.bufferViews[0]={buffer:0,byteLength:64,byteStride:16}
  doc.accessors[0]={bufferView:0,count:4,type:'VEC3',componentType:5126}
  const data=Buffer.alloc(64)
  ;[...points,[1,1,0]].forEach((pt,i)=>pt.forEach((n,j)=>data.writeFloatLE(n,i*16+j*4)))
  doc.buffers[0].uri='data:application/gltf-buffer;base64,'+data.toString('base64')
  p.mode=5
  assert.deepEqual(read(doc).faces,[[0,1,2],[1,3,2]])
  p.mode=6
  assert.deepEqual(read(doc).faces,[[0,1,2],[0,2,3]])
})
test('Importazione glTF · rifiuta risorse esterne, compressioni, gerarchie errate, animazioni e dati fuori limite',()=>{
  for(const change of [
    d=>{d.buffers[0].uri='https://example.invalid/triangolo.bin'},
    d=>{d.images=[{uri:'../texture.jpg'}]},
    d=>{d.buffers[0].uri='data:application/octet-stream;base64,!'},
    d=>{d.nodes[1].children=[0]},d=>{d.nodes[0].children=[1,1]},
    d=>{d.nodes[0].translation=[null,0,0]},d=>{d.nodes[1].mesh=100},
    d=>{d.nodes[1].scale=[1,0,1]},d=>{d.animations=[{}]},
    d=>{d.extensionsRequired=['KHR_draco_mesh_compression']},
    d=>{d.meshes[0].primitives[0].targets=[{}]},
    d=>{d.bufferViews[0].byteStride=4},d=>{d.bufferViews[0].byteOffset=63},
    d=>{d.accessors[0].count=50001},d=>{d.accessors[0].sparse={}},
    d=>{d.accessors[1].count=6},d=>{d.accessors[1].componentType=5126},
    d=>{d.materials[0].pbrMetallicRoughness.baseColorFactor=[1,2,3,4]}
  ]){
    const {doc}=fixture()
    change(doc)
    assert.throws(()=>read(doc),String(change))
  }
})
test('Importazione GLB · lunghezze, magic, JSON, indici fuori intervallo e vertici non finiti',()=>{
  const {doc,data}=fixture()
  const good=makeGLB(doc,data)
  for(const offset of [0,4,8,12,16,20]){
    const bad=good.slice()
    new DataView(bad).setUint32(offset,0,true)
    assert.throws(()=>leggi3D('glb',bad))
  }
  data.writeUInt16LE(3,60)
  assert.throws(()=>leggi3D('glb',makeGLB(doc,data)),/vertice/)
  data.writeUInt16LE(1,60)
  data.writeFloatLE(Infinity,8)
  assert.throws(()=>leggi3D('glb',makeGLB(doc,data)),/Coordinata/)
})
test('Importazione 3D · soglie controllate prima della conversione nel modello nativo',()=>{
  assert.throws(()=>leggi3D('obj',new ArrayBuffer(0)),/vuoto/)
  assert.throws(()=>leggi3D('obj',new ArrayBuffer(12*1024*1024+1)),/12 MiB/)
  assert.throws(()=>leggi3D('obj',bytes(obj+'f 1 2 3\n'.repeat(12001))),/complesso/)
  assert.throws(()=>leggi3D('obj',bytes('v 0 0 0\n'.repeat(50001))),/complesso/)
  assert.throws(()=>leggi3D('obj',bytes(obj+'v 1 1 1\nv 1 2 3\nf 1 2 3 4 5\n'.repeat(10001))),/complesso/)
  assert.throws(()=>leggi3D('xyz',bytes('prova')),/Formato/)
})
