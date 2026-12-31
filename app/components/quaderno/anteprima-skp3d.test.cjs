/* eslint-disable @typescript-eslint/no-require-imports -- Archivio classico sintetico. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
const {create}=require('openskp')
let parseSkp,leggiSKP
before(async()=>{
  ;({parseSkp}=await import('../../../public/quaderno-3d/v1/vendor/lettori/skp-reader.js'))
  ;({leggiSKP}=await import('../../../public/quaderno-3d/v1/editor/leggi-skp.js'))
})

// Lo scrittore crea CThumbnail senza immagine. Sostituiamo il riferimento
// nullo con un CDib sintetico, prima del conteggio e della classe CGroup.
function classico(qualita,numero=1){
  const m=create()
  m.addGroup(g=>g.addFace([[0,0,0],[10,0,0],[10,20,0],[0,20,0]]),{name:'Tavolo'})
  const bytes=Buffer.from(m.toBytes())
  const marker=Buffer.from('000001000000ffff010006004347726f7570','hex')
  const pos=bytes.indexOf(marker,bytes.indexOf('CThumbnail'))
  assert.ok(pos>0)
  const classe=Buffer.from('ffff0300040043446962','hex')
  const jpeg=Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9','hex')
  const header=Buffer.alloc(8)
  header.writeUInt32LE(1)
  header.writeUInt32LE(jpeg.length,4)
  const campi=Buffer.alloc(qualita===null?4:8)
  if(qualita!==null)campi.writeUInt32LE(qualita)
  campi.writeUInt32LE(numero,campi.length-4)
  return Buffer.concat([bytes.subarray(0,pos),classe,header,jpeg,campi,bytes.subarray(pos+6)])
}

test('SKP classico · distingue la qualità JPEG di una miniatura dal numero di entità',()=>{
  for(const qualita of [70,90,100,null]){
    const input=classico(qualita)
    const model=parseSkp(input)
    assert.equal(model.unreadRootEntities,0)
    assert.deepEqual(model.root.instances.map(i=>i.name),['Tavolo'])
    const {scene}=leggiSKP(input,'Tavolo.skp')
    assert.equal(scene.items.length,1)
    assert.equal(scene.items[0].kind,'face')
    assert.equal(scene.items[0].points.length,4)
  }
})
test('SKP classico · un elenco incompleto dopo la miniatura rimane bloccato',()=>{
  const input=classico(90,11)
  assert.ok(parseSkp(input).unreadRootEntities>0)
  assert.throws(()=>leggiSKP(input,'Incompleto.skp'),/incompleta/)
})
