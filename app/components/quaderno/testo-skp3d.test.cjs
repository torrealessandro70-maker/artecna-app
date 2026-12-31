/* eslint-disable @typescript-eslint/no-require-imports -- Archivio classico sintetico. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
const {create,parseSkp:originale}=require('openskp')
let parseSkp,leggiSKP
before(async()=>{
  ;({parseSkp}=await import('../../../public/quaderno-3d/v1/vendor/lettori/skp-reader.js'))
  ;({leggiSKP}=await import('../../../public/quaderno-3d/v1/editor/leggi-skp.js'))
})

// Gli spigoli precedono CText. Spostiamo la sola CFace nel campo di ancoraggio
// del testo e lasciamo il riferimento al suo slot nell'elenco principale.
function esempio(classeNota){
  const m=create(),p=[[0,0,0],[10,0,0],[0,20,0]]
  if(classeNota)m.addFace(p.map(([x,y])=>[x,y,5]))
  m.addPolyline([...p,p[0]])
  m.addText('Etichetta',[.25,.25,0])
  m.addFace(p)
  m.addConstructionPoint([50,10,5])
  const b=Buffer.from(m.toBytes()),{root}=originale(b)
  const tipo=b.indexOf(Buffer.from('0100000004000000','hex'),b.indexOf('CSkFont'))
  const classe=Buffer.alloc(2)
  classe.writeUInt16LE(0x8000|(root.faces[0].id-1))
  const inizio=classeNota?b.indexOf(classe,tipo+32):b.indexOf('CFace')-6
  const fine=b.indexOf('CConstructionPoint')-6
  assert.ok(tipo>0&&inizio>tipo+34&&fine>inizio)
  const rif=Buffer.alloc(2)
  rif.writeUInt16LE(root.faces.at(-1).id)
  b.writeUInt32LE(7,tipo)
  const pos=tipo+32
  const bytes=Buffer.concat([b.subarray(0,pos),b.subarray(inizio,fine),
    b.subarray(pos+2,inizio),rif,b.subarray(fine)])
  return {bytes,pos,root}
}

test('SKP classico · un testo può definire una faccia prima del suo riferimento',()=>{
  for(const nota of [true,false]){
    const {bytes,root}=esempio(nota)
    const modello=parseSkp(bytes)
    assert.equal(modello.unreadRootEntities,0)
    assert.deepEqual(modello.root.faces,root.faces)
    assert.deepEqual(modello.root.edges,root.edges)
    assert.deepEqual(modello.root.constructionPoints,root.constructionPoints)
    assert.equal(modello.root.texts[0].text,'Etichetta')
    assert.deepEqual(modello.root.texts[0].point,[2.5,5,0])
    const {scene}=leggiSKP(bytes,'Etichetta.skp')
    assert.equal(scene.items.filter(i=>i.kind==='face').length,root.faces.length)
  }
})

test('SKP classico · un ancoraggio troncato o di classe errata resta bloccato',()=>{
  const {bytes,pos}=esempio(true)
  assert.throws(()=>leggiSKP(bytes.subarray(0,pos+12),'Troncato.skp'),/incomplet/)
  const errato=Buffer.concat([bytes.subarray(0,pos),bytes.subarray(bytes.indexOf('CConstructionPoint')-6)])
  assert.ok(parseSkp(errato).unreadRootEntities>0)
  assert.throws(()=>leggiSKP(errato,'Errato.skp'),/incompleta/)
})
