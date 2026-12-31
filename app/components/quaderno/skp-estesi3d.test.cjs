/* eslint-disable @typescript-eslint/no-require-imports -- File binari di prova costruiti in memoria. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
const {create,createVff}=require('openskp')
let leggiSKP,check,spazioMuri,group,transform,levelChange,levelSelection,clip,makeWall,
  archivio,planeArea,ricomponi,poligoni,maxElementi
before(async()=>{
  global.window={addEventListener(){}}
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({leggiSKP}=await import(base+'leggi-skp.js'))
  ;({check,spazioMuri,group,transform,maxElementi}=await import(base+'project.js'))
  ;({levelChange,levelSelection}=await import(base+'livelli.js'))
  ;({makeWall}=await import(base+'geometry.js'))
  ;({planeArea}=await import(base+'kernel.js'))
  ;({poligoni}=await import(base+'poligoni-skp.js'))
  ;({ricomponi}=await import(base+'contorni-skp.js'))
  clip=await import(base+'trasferisci.js')
  archivio=await import(base+'archivio.js')
})
const vicino=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b)
async function riapri(scene){
  const skp=await archivio.fileModello(scene,'skp')
  return leggiSKP(await skp.arrayBuffer(),'Copia.skp').scene
}

test('SKP · oltre 640 istanze indipendenti, gruppo e piano completi, modifica, copia e riapertura',async()=>{
  const modello=createVff(),n=1300
  const tag=modello.addLayer('Facciata')
  const base=modello.addComponentDefinition('Pannello',g=>g.addFace([[0,0,0],[10,0,0],[10,0,12],[0,0,12]]))
  for(let i=0;i<n;i++)modello.addInstance(base,{translation:[11*(i%50),0,13*Math.floor(i/50)],layer:tag})
  const {scene}=leggiSKP(modello.toBytes(),'Facciata.skp')
  assert.equal(scene.items.length,n)
  assert.equal(spazioMuri(scene),640)
  const ids=scene.items.map(i=>i.id)
  assert.equal(new Set(ids).size,n)
  assert.deepEqual(levelSelection(scene,scene.meta.tags[0].id,true).ids,ids)
  const seconda=structuredClone(scene.items[1])
  transform([scene.items[0]],{y:1})
  assert.deepEqual(scene.items[1],seconda)
  group(scene,ids,'Intera facciata')
  const copia=clip.prepare(scene,clip.capture(scene,scene.items,'A'),'A')
  assert.equal(copia.next.items.length,2*n)
  assert.equal(copia.next.meta.tags[0].ids.length,2*n)
  assert.equal(check(copia.next),'')
  const s=levelChange(scene,'edit',{id:'base',z:1})
  assert.deepEqual(levelSelection(s,'base').ids,ids)
  const json=archivio.pacchetto(s)
  assert.deepEqual(archivio.leggiPacchetto(json),s)
  const r=await riapri(s)
  assert.equal(r.items.length,n)
  vicino(r.items[0].points[0].y,1)
  vicino(Math.min(...r.items[0].points.map(p=>p.z)),1)
})

test('SKP · le superfici concave mantengono il contorno, i vertici intermedi e le quote in SKP',async()=>{
  const m=create()
  m.addFace([[0,0,0],[10,0,0],[20,0,0],[20,10,0],[7,10,0],[7,20,0],[0,20,0]])
  const {scene}=leggiSKP(m.toBytes(),'Profilo.skp')
  const a=scene.items[0]
  assert.equal(a.points.length,7)
  const r=await riapri(scene)
  assert.equal(r.items.length,1)
  assert.equal(r.items[0].points.length,7)
  vicino(planeArea(r.items[0].points),270*.0254**2)
})

test('SKP · ricomposizione senza riempire il foro né spostare i bordi',()=>{
  const v=[[0,0],[10,0],[10,10],[0,10],[2,2],[4,2],[4,6],[2,6]].map(([x,y])=>({x,y,z:2}))
  const t=poligoni([[0,1,2,3],[4,5,6,7]],v)
  const pezzi=ricomponi(t,v)
  assert.ok(pezzi.length>1&&pezzi.length<t.length)
  vicino(pezzi.reduce((a,f)=>a+planeArea(f.map(i=>v[i])),0),92)
  const bordi=new Set()
  for(const f of pezzi)for(const [j,a] of f.entries()){
    const b=f[(j+1)%f.length]
    if(!bordi.delete(b+'-'+a))bordi.add(a+'-'+b)
  }
  assert.deepEqual(bordi,new Set(['0-1','1-2','2-3','3-0','4-7','7-6','6-5','5-4']))
})

test('SKP · limiti distinti per elementi, costo geometrico e oggetti parametrici',()=>{
  const scene={name:'Verifica',items:Array.from({length:640},()=>makeWall({x:0,y:0},{x:1,y:0}))}
  assert.equal(check(scene),'')
  assert.equal(spazioMuri(scene),0)
  scene.items.push(makeWall({x:0,y:0},{x:1,y:0}))
  assert.match(check(scene),/complesso/)
  const linea=n=>Array.from({length:n},(_,x)=>({x:x/10,y:0}))
  const tracce=(n,punti)=>Array.from({length:n},(_,j)=>({id:'i'+j,kind:'path',color:'#112233',points:punti}))
  scene.items=tracce(200,linea(500))
  assert.match(check(scene),/complesso/)
  scene.items=tracce(maxElementi+1,linea(2))
  assert.match(check(scene),/complesso/)
  assert.equal(spazioMuri(scene),0)
})
