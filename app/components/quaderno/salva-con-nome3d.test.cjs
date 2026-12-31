/* eslint-disable @typescript-eslint/no-require-imports -- Verifica l'esportazione su dispositivo. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
const {parseSkp}=require('openskp')
let nomeEsportazione,fileModello,leggiPacchetto,makeWall,markup
before(async()=>{
  global.window={addEventListener(){}}
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({nomeEsportazione}=await import(base+'salva-con-nome.js'))
  ;({fileModello,leggiPacchetto}=await import(base+'archivio.js'))
  ;({makeWall}=await import(base+'geometry.js'))
  ;({markup}=await import(base+'panel.js'))
})
test('Salva con nome · nella barra principale subito dopo Salva, con un pulsante indipendente',()=>{
  const barra=markup().split('class="cadActions"')[1].split('</div>')[0]
  assert.match(barra,/data-act="save".*?<\/button><button [^>]+data-act="saveAs"[^>]+aria-label="Salva con nome"/)
  assert.equal(barra.match(/data-act="saveAs"/g).length,1)
  assert.match(barra,/data-act="print"/)
})
test('Salva con nome · conserva gli accenti e rimuove le estensioni duplicate',()=>{
  assert.equal(nomeEsportazione('  Bagno città · v.2.SKP.skp '),'Bagno città · v.2')
  assert.equal(nomeEsportazione('Rilievo.dae'),'Rilievo')
  assert.equal(nomeEsportazione('Giardino.ifc.JSON'),'Giardino')
  for(const s of ['  ','NUL','COM1.dxf','../allegato','pianta:1','.json','prova.','<test>','a'.repeat(91)])
    assert.throws(()=>nomeEsportazione(s),/nome valido/)
})
test('Salva con nome · il file scelto è leggibile, con geometria locale e sorgente invariata',async()=>{
  const muro=makeWall({x:0,y:0},{x:4,y:0},2.7,.1)
  const scene={name:'Vista cortile',items:[muro]}
  const prima=structuredClone(scene)
  const json=await fileModello(scene,'json')
  assert.deepEqual(leggiPacchetto(await json.text()),prima)
  const skp=await fileModello(scene,'skp')
  const dati=parseSkp(new Uint8Array(await skp.arrayBuffer()))
  assert.equal(dati.root.instances.length,1)
  assert.equal(dati.unreadRootEntities,0)
  assert.match(await (await fileModello(scene,'dae')).text(),/<COLLADA /)
  assert.match(await (await fileModello(scene,'dxf')).text(),/3DFACE/)
  assert.match(await (await fileModello(scene,'ifc')).text(),/IFCWALL/)
  await assert.rejects(fileModello(scene,'altro'),/formato/)
  assert.deepEqual(scene,prima)
})
