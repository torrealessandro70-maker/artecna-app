/* eslint-disable @typescript-eslint/no-require-imports -- Rilettura binaria dei file SKP creati in locale. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
const {create,parseSkp,buildScene}=require('openskp')
let esportaSKP,makeWall
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({esportaSKP}=await import(base+'esporta-skp.js'))
  ;({makeWall}=await import(base+'geometry.js'))
})
const p=(x,y)=>({x,y})
const vicino=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b)
const leggi=async s=>new Uint8Array(await esportaSKP(s,create).arrayBuffer())

test('SKP · rilettura di gruppi, aperture, materiali, tag e quote su due piani',async()=>{
  const muro=makeWall(p(0,0),p(6,0),3,.2)
  muro.phase='demo'
  muro.color='#2184ee'
  muro.openings=[{id:'p',kind:'door',at:1,w:1,h:2.1,sill:0}]
  const solaio={kind:'floor',id:'f',points:[p(0,0),p(2,0),p(2,1),p(0,1)],h:.2,phase:'new'}
  const linea={kind:'path',id:'l',points:[p(0,0),p(1,2),{x:3,y:2,z:1.75}]}
  const originale={name:'Verifica',items:[muro,solaio,linea],meta:{storeys:[
    {name:'Terra',z:0,ids:[muro.id]},{name:'Primo',z:3.2,ids:['f','l']}
  ]}}
  const copia=structuredClone(originale),bytes=await leggi(originale)
  assert.deepEqual(originale,copia)
  const modello=parseSkp(bytes),istanze=modello.root.instances
  assert.equal(modello.version,'{17.0.1}')
  assert.equal(modello.unreadRootEntities,0)
  assert.equal(modello.definitions.size,4)
  assert.equal(new Set(istanze.map(i=>i.refIdx)).size,4)
  assert.ok(istanze.every(i=>i.isGroup))
  assert.deepEqual(istanze.map(i=>i.name),['Muro','Porta','Solaio','Linea'])
  assert.match(istanze[0].layer,/Terra · Da demolire/)
  assert.equal(istanze[0].layer,istanze[1].layer)
  assert.match(istanze[2].layer,/Primo · Nuova costruzione/)
  const [parete,porta,pavimento]=istanze.map(i=>modello.definitions.get(i.refIdx))
  const materiale=modello.materials.find(m=>m.id===parete.faces[0].materialId)
  assert.deepEqual(materiale.color,{r:33,g:132,b:238,a:255})
  assert.equal(pavimento.faces.length,6)
  vicino(Math.min(...pavimento.vertices.map(v=>v.z))*.0254,3)
  vicino(Math.max(...porta.vertices.map(v=>v.z))*.0254,2.1)
  const vista=buildScene(bytes)
  vicino(vista.bounds.size[0],6)
  vicino(vista.bounds.size[1],3.2)
  assert.equal(vista.curveSets.length,1)
  assert.deepEqual(vista.curveSets[0].pointsM.at(-1),[3,4.95,-2])
  const [panoramica]=modello.pages
  assert.equal(panoramica.name,'Vista generale')
  assert.ok(panoramica.selected)
  panoramica.target.forEach((v,k)=>vicino(v*.0254,[3,.95,2.475][k]))
})

test('SKP · tracciato chiuso senza facce e nessun lato duplicato',async()=>{
  const item={id:'a',kind:'path',points:[p(0,0),p(2,0),p(1,1),p(0,0)]}
  const bytes=await leggi({items:[item]})
  const [linea]=parseSkp(bytes).definitions.values()
  assert.equal(linea.edges.length,3)
  assert.equal(linea.faces.length,0)
  assert.equal(buildScene(bytes).curveSets[0].closed,true)
})

test('SKP · un foglio vuoto non produce un file privo di geometria',()=>{
  assert.throws(()=>esportaSKP({items:[]},create),/geometria/)
})
