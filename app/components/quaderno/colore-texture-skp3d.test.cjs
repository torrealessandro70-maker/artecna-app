/* eslint-disable @typescript-eslint/no-require-imports -- Verifica indipendente dello scrittore per il browser. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
const {create:originale,parseSkp}=require('openskp')
let create
before(async()=>{
  ;({create}=await import('../../../public/quaderno-3d/v1/vendor/lettori/skp.js'))
})

// PNG sintetico di due pixel, colore medio RGB (130,100,110).
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGNgNTrx//80kf8AEh8Ep1gzH1AAAAAASUVORK5CYII=','base64')
function esempio(crea,extra={}){
  const m=crea()
  m.setGuid('00112233-4455-6677-8899-aabbccddeeff')
  const material=m.addTextureMaterialBytes('Tessuto',png,{
    filename:'Prova.png',appliedWidth:5,appliedHeight:7,opacity:.6,...extra
  })
  m.addFace([[0,0,0],[1,0,0],[0,2,0]],{material})
  return Buffer.from(m.toBytes())
}

test('SKP · senza opzioni di colore lo scrittore produce gli stessi byte di OpenSKP',()=>{
  assert.deepEqual(esempio(create),esempio(originale))
})

test('SKP · colore del materiale, modalità di tinta e bitmap restano distinti',()=>{
  for(const [skpColorized,skpColorizeType] of [[false,0],[true,0],[true,1]]){
    const skpColor=[30,50,100,255]
    const bytes=esempio(create,{skpColor,skpColorized,skpColorizeType})
    assert.ok(bytes.includes(Buffer.from([130,100,110,255,0,...skpColor])))
    const modello=parseSkp(bytes)
    assert.equal(modello.unreadRootEntities,0)
    const mat=modello.materialsById.get(modello.root.faces[0].materialId)
    assert.deepEqual(mat.color,{r:30,g:50,b:100,a:255})
    assert.equal(mat.colorized,skpColorized)
    assert.equal(mat.colorizeType,skpColorizeType)
    assert.equal(mat.transparency,.6)
    assert.equal(mat.texture.width,5)
    assert.equal(mat.texture.height,7)
    assert.equal(mat.texture.filename,'Prova.png')
    assert.deepEqual(Buffer.from(mat.texture.data),png)
  }
})
