/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con node:test. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let localLibrary,keys,catalogo,creaOggetto,makeWall,path,closedLine,check,center
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({localLibrary}=await import(base+'libreria.js'))
  ;({catalogo,creaOggetto}=await import(base+'catalogo.js'))
  ;({makeWall}=await import(base+'geometry.js'))
  ;({path,closedLine,check,center}=await import(base+'project.js'))
  keys=catalogo.map(m=>m.key)
})
const memory=()=>({
  value:null,
  getItem(){return this.value},
  setItem(key,value){assert.equal(key,'artecna.quaderno3d.libreria.v1');this.value=value}
})
const p=(x,y,z=0)=>({x,y,z})
function selection(){
  const wall=makeWall(p(3,4),p(8,4))
  wall.openings.push({id:'porta',kind:'door',w:.9,h:2.1,sill:0,at:1})
  const face=closedLine([p(4,4),p(6,4),p(6,4,2),p(4,4,2)])
  const line=path([p(3,4),p(4,5,1)])
  return [wall,face,line,...creaOggetto('tetto').items,...creaOggetto('tavolo').items]
}

test('Libreria · i modelli iniziali restano disponibili, senza mutazioni del catalogo',()=>{
  const snapshot=structuredClone(catalogo)
  const storage=memory(),lib=localLibrary(keys,storage)
  assert.equal(lib.entries().length,0)
  assert.equal(storage.value,null)
  for(const key of keys){
    const model=creaOggetto(key)
    assert.equal(check(model),'')
    lib.toggle(key)
    assert(lib.favorite(key))
  }
  const restored=localLibrary(keys,storage)
  assert(keys.every(k=>restored.favorite(k)))
  restored.toggle('scala');assert(!restored.favorite('scala'))
  assert.deepEqual(catalogo,snapshot)
})

test('Libreria · selezione in pianta centrata, quote, vani e identificativi indipendenti',()=>{
  const original=selection(),snapshot=structuredClone(original)
  const storage=memory(),lib=localLibrary(keys,storage)
  const key=lib.save('  Facciata <A> & "B"  ',original)
  const entry=lib.entries()[0]
  assert.equal(entry.name,'Facciata <A> & "B"')
  assert.deepEqual(original,snapshot)
  assert.deepEqual(center(entry.items),{x:0,y:0})
  assert.deepEqual(Object.keys(JSON.parse(storage.value).objects[0]).sort(),['id','items','name'])
  const restored=localLibrary(keys,storage)
  const first=restored.place(key),second=restored.place(key)
  assert.deepEqual(Object.keys(first).sort(),['items','name'])
  assert.equal(check({name:'Verifica',items:[...original,...entry.items,...first.items,...second.items]}),'')
  assert.equal(first.items[1].points[2].z,2)
  assert.equal(first.items[2].points[1].z,1)
  assert.deepEqual(first.items[3].faces,original[3].faces)
  assert.equal(first.items[0].openings[0].sill,0)
  assert.notEqual(first.items[0].openings[0].id,second.items[0].openings[0].id)
  first.items[0].a.x=99
  assert.notEqual(restored.place(key).items[0].a.x,99)
  original[3].vertices[0].z=100
  assert.notEqual(restored.place(key).items[3].vertices[0].z,100)
})

test('Libreria · nome, preferiti, rimozione e copie preesistenti restano separati',()=>{
  const storage=memory(),lib=localLibrary(keys,storage)
  const a=lib.save('Uno',selection()),b=lib.save('Due',selection())
  lib.toggle('scala');lib.toggle(a);lib.toggle(b)
  const model=lib.place(a)
  lib.rename(a,'Modificato')
  assert.equal(model.name,'Uno')
  assert.equal(lib.place(a).name,'Modificato')
  assert(lib.favorite(a))
  lib.remove(a)
  assert.equal(check(model),'')
  const reopened=localLibrary(keys,storage)
  assert(!reopened.favorite(a));assert(reopened.favorite(b));assert(reopened.favorite('scala'))
  assert.throws(()=>reopened.place(a))
  assert.throws(()=>reopened.remove('scala'))
  assert.equal(reopened.entries().length,1)
})

test('Libreria · rifiuta nomi, metadati estranei, selezioni invalide e mesh aperte',()=>{
  const storage=memory(),lib=localLibrary(keys,storage)
  for(const name of ['   ','a'.repeat(71),'A\nB',null])assert.throws(()=>lib.save(name,selection()))
  const line=selection()[2]
  for(const bad of [[],[line,line],[{...line,underlay:'file PDF'}],[{...line,meta:{prices:{}}}],[{...line,color:'red'}]]){
    assert.throws(()=>lib.save('Oggetto',bad))
  }
  const mesh=selection()[3]
  mesh.faces.pop()
  assert.throws(()=>lib.save('Errore',[mesh]))
  assert.equal(storage.value,null)
  assert.equal(lib.entries().length,0)
})

test('Libreria · archivio non valido, storage bloccato e quota esaurita non cancellano dati',()=>{
  const storage=memory(),lib=localLibrary(keys,storage)
  const key=lib.save('Salvato',selection()),before=storage.value
  storage.setItem=()=>{throw Object.assign(Error(),{name:'QuotaExceededError'})}
  assert.throws(()=>lib.save('Nuovo',selection()),/Spazio/)
  assert.throws(()=>lib.rename(key,'Altro'),/Spazio/)
  assert.throws(()=>lib.remove(key),/Spazio/)
  assert.throws(()=>lib.toggle(key),/Spazio/)
  assert.equal(lib.entries()[0].name,'Salvato')
  assert.equal(lib.entries().length,1)
  assert(!lib.favorite(key));assert.equal(storage.value,before)
  assert.throws(()=>localLibrary(keys,{getItem(){throw Error()}}),/browser/)
  for(const raw of ['{','{}','null',before.replace('Salvato',''),before.replace(key,'scala'),before.replace('"favorites":[]','"favorites":["assente"]')]){
    storage.value=raw
    assert.throws(()=>localLibrary(keys,storage),/leggibile/)
    assert.equal(storage.value,raw)
  }
})

test('Libreria · una seconda scheda non sovrascrive le modifiche della prima',()=>{
  const storage=memory(),first=localLibrary(keys,storage),second=localLibrary(keys,storage)
  first.save('Oggetto nuovo',selection())
  assert.throws(()=>second.toggle('trave'),/altra scheda/)
  assert.equal(localLibrary(keys,storage).entries()[0].name,'Oggetto nuovo')
})
