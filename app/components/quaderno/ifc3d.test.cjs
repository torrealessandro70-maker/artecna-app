/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let leggiIFC
before(async()=>{
  ;({leggiIFC}=await import('../../../public/quaderno-3d/v1/editor/leggi-ifc.js'))
})
const bytes=s=>new TextEncoder().encode(s).buffer
const file=bytes("ISO-10303-21; HEADER; FILE_SCHEMA(('IFC4')); ENDSEC; DATA; ENDSEC; END-ISO-10303-21;")
const base='https://example.test/lettori/'

// Dati di prova dell'interfaccia Web-IFC. I test possono girare anche se
// i binari WebAssembly non sono stati ancora copiati nel sito.
function reader({indices=[0,1,2],count=indices.length,empty=false}={}){
  const events=[]
  const points=[0,0,0, 0,0,1, 1000,0,0, 0,0,1, 0,2000,0, 0,0,1, 500,0,0, 0,0,1]
  function piece(x){
    return {geometryExpressID:3,color:{x:.5,y:0,z:1},
      flatTransformation:[.001,0,0,0, 0,.001,0,0, 0,0,.001,0, x,8,-2,1]}
  }
  class IfcAPI{
    SetWasmPath(path,absolute){events.push([path,absolute])}
    Init(_,single){events.push(single)}
    SetLogLevel(level){events.push(level)}
    OpenModel(){return 0}
    StreamAllMeshes(model,emit,metres){
      events.push([model,metres])
      if(empty)return
      emit({expressID:7,geometries:{size:()=>2,get:i=>piece(5+i)}})
      emit({expressID:8,geometries:{size:()=>1,get:()=>piece(9)}})
    }
    GetLineType(_,id){return id}
    GetNameFromTypeCode(t){return t===7?'IfcWallStandardCase':'IfcWindow'}
    GetLine(_,id){return id===7?{Name:{value:' Muro\nEst '}}:{}}
    GetGeometry(){return {
      GetVertexData:()=>1,GetVertexDataSize:()=>points.length,
      GetIndexData:()=>2,GetIndexDataSize:()=>count,delete:()=>events.push('delete')
    }}
    GetVertexArray(){return points}
    GetIndexArray(){return indices}
    CloseModel(id){events.push('close '+id)}
    Dispose(){events.push('dispose')}
  }
  return {events,read:()=>leggiIFC(file,{IfcAPI,LogLevel:{LOG_LEVEL_OFF:4}},base)}
}

test('IFC · conserva categorie, trasformazioni per istanza, colori e unità in metri con Z verticale',async()=>{
  const {events,read}=reader()
  const [wall,window]=await read()
  assert.deepEqual(events,[[base,true],true,4,[0,true],'delete','delete','delete','close 0','dispose'])
  assert.deepEqual([wall.name,wall.expressID,wall.category,wall.unit,wall.up],['Muro Est #7',7,'Muri','m','Z'])
  assert.deepEqual(wall.vertices.slice(0,3),[{x:5,y:2,z:8},{x:6,y:2,z:8},{x:5,y:2,z:10}])
  assert.deepEqual(wall.vertices[3],wall.vertices[1])
  assert.deepEqual(wall.faces,[[0,1,2],[3,4,5]])
  assert.deepEqual(wall.colors,['#8000ff','#8000ff'])
  assert.deepEqual([window.name,window.category,window.vertices[0].x],['IfcWindow #8','Finestre',9])
})
test('IFC · gli scarti allineati della triangolazione non generano facce o colori aggiuntivi',async()=>{
  const [wall]=await reader({indices:[0,1,3, 0,1,2, 0,0,1]}).read()
  assert.equal(wall.faces.length,2)
  assert.equal(wall.colors.length,2)
  assert.equal(wall.warnings.length,1)
})
test('IFC · rifiuta input incompleti prima di avviare il lettore',async()=>{
  for(const buffer of [bytes(''),file.slice(0,-12),file.slice(2)])await assert.rejects(leggiIFC(buffer,{},base),/non è leggibile/)
})
test('IFC · libera le risorse anche se il file è vuoto, supera il limite o contiene indici errati',async()=>{
  for(const [options,re] of [[{empty:true},/non contiene/],[{count:1500003},/troppo complesso/],[{indices:[0,1,4]},/non è leggibile/]]){
    const {events,read}=reader(options)
    await assert.rejects(read(),re)
    assert.deepEqual(events.slice(-2),['close 0','dispose'])
    if(!options.empty)assert.equal(events.at(-3),'delete')
  }
})
