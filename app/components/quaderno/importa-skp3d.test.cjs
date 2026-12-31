/* eslint-disable @typescript-eslint/no-require-imports -- File binari generati solo in memoria. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
const {create,createVff,parseSkp}=require('openskp')
let leggiSKP,check,transform,planeArea,extrudePlane,meshStats,esportaSKP,apriSKP
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({leggiSKP}=await import(base+'leggi-skp.js'))
  ;({apriSKP}=await import(base+'apri-skp.js'))
  ;({check,transform}=await import(base+'project.js'))
  ;({planeArea,extrudePlane,meshStats}=await import(base+'kernel.js'))
  ;({esportaSKP}=await import(base+'esporta-skp.js'))
})
const pollice=.0254
const vicino=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b)
const quadrato=[[0,0,0],[10,0,0],[10,10,0],[0,10,0]]
const lettura=m=>leggiSKP(m.toBytes(),'Piano è · 1.SkP').scene
for(const [versione,crea] of [['classico',create],['moderno',createVff]]){
  test('Apri SKP '+versione+' · foro verticale, colore ereditato, tag e rotazione di istanze annidate',()=>{
    const m=crea()
    const red=m.addMaterial('Rosso',[241,13,16]),layer=m.addLayer('Edificio')
    const parete=m.addComponentDefinition('Parete',g=>g.addFace([[0,0,0],[40,0,0],[40,0,100],[0,0,100]],
      {holes:[[[10,0,10],[20,0,10],[20,0,60],[10,0,60]]]}))
    m.addGroup(g=>g.addInstance(parete,{translation:[10,0,0]}),
      {name:'Piano',translation:[0,20,0],material:red,layer,matrix3x3:[0,-1,0,1,0,0,0,0,1]})
    const s=lettura(m)
    assert.equal(check(s),'')
    assert.equal(s.name,'Piano è · 1')
    assert.equal(s.meta.tags[0].name,'Edificio')
    assert.deepEqual(s.meta.groups[0].ids,s.items.map(i=>i.id))
    assert.ok(s.items.every(i=>i.color==='#f10d10'&&i.kind==='face'&&i.points.every(p=>p.x===0)))
    const pts=s.items.flatMap(i=>i.points)
    vicino(Math.min(...pts.map(p=>p.y)),30*pollice)
    vicino(Math.max(...pts.map(p=>p.y)),70*pollice)
    vicino(s.items.reduce((a,i)=>a+planeArea(i.points),0),3500*pollice**2)
  })
  test('Apri SKP '+versione+' · componenti indipendenti, sposta, spingi/tira, salva e riapri SKP',async()=>{
    const m=crea(),base=m.addComponentDefinition('Base',g=>g.addFace(quadrato))
    m.addInstance(base,{translation:[0,0,2]})
    m.addInstance(base,{translation:[40,0,2]})
    const s=lettura(m)
    assert.equal(s.items.length,2)
    const seconda=structuredClone(s.items[1])
    transform([s.items[0]],{x:1,z:2})
    assert.deepEqual(s.items[1],seconda)
    s.items[0]=extrudePlane(s.items[0],.4)
    assert.equal(check(s),'')
    vicino(meshStats(s.items[0]).volume,(10*pollice)**2*.4)
    const bytes=await esportaSKP(s,create).arrayBuffer()
    assert.equal(parseSkp(bytes).unreadRootEntities,0)
    const r=leggiSKP(bytes,'Copia.skp').scene
    assert.deepEqual(r.items.map(i=>i.kind),['mesh','face'])
    vicino(Math.min(...r.items[0].vertices.map(v=>v.x)),1)
    vicino(meshStats(r.items[0]).volume,(10*pollice)**2*.4)
    assert.equal(check(JSON.parse(JSON.stringify(r))),'')
  })
}
test('Apri SKP · quote e segmenti liberi restano in metri, centri comuni per file lontani',()=>{
  const m=create()
  m.addPolyline([[10000,0,0],[10010,10,5],[10020,20,15]])
  m.addPolyline([[10050,20,5],[10060,10,2]])
  const {scene,spostato}=leggiSKP(m.toBytes(),'Prova.skp')
  assert.equal(spostato,true)
  assert.equal(scene.items.length,2)
  assert.ok(scene.items.every(i=>i.kind==='path'))
  const linea=scene.items.find(i=>i.points.length===2)
  const spezzata=scene.items.find(i=>i.points.length===3)
  vicino(linea.points[0].x-spezzata.points[0].x,50*pollice)
  vicino(spezzata.points[2].z,15*pollice)
  assert.equal(check(scene),'')
})
test('Apri SKP · rifiuta file falsi, incompleti, senza geometria o fuori scala',()=>{
  const m=createVff()
  assert.throws(()=>leggiSKP(new TextEncoder().encode('{"scene":{}}'),'Falso.skp'),/non valido/)
  assert.throws(()=>leggiSKP(m.toBytes().slice(0,200),'Troncato.skp'),/incompleto/)
  assert.throws(()=>lettura(m),/geometrie/)
  const grande=create()
  grande.addPolyline([[0,0,0],[20000,0,0]])
  assert.throws(()=>lettura(grande),/400 m/)
  assert.throws(()=>apriSKP({size:0}),/vuoto/)
  assert.throws(()=>apriSKP({size:32*1024*1024+1}),/32 MB/)
})
test('Apri SKP · annullamento e fine lettura rilasciano il worker del singolo file',async t=>{
  const workers=[]
  let terminati=0
  const originale=global.Worker
  t.after(()=>{if(originale)global.Worker=originale;else delete global.Worker})
  global.Worker=class{
    constructor(url,options){
      assert.equal(options.type,'module')
      assert.match(url.pathname,/lettore-skp-worker\.js$/)
      workers.push(this)
    }
    postMessage(file){this.file=file}
    terminate(){terminati++}
  }
  const file=new File(['prova'],'test.skp'),controller=new AbortController()
  const pending=apriSKP(file,controller.signal)
  assert.equal(workers[0].file,file)
  controller.abort()
  await assert.rejects(pending,/annullata/)
  const prossima=apriSKP(file)
  workers[1].onmessage({data:{errore:'File non valido'}})
  await assert.rejects(prossima,/File non valido/)
  assert.equal(terminati,2)
})
