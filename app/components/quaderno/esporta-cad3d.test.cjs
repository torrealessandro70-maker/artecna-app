/* eslint-disable @typescript-eslint/no-require-imports -- Verifica dati CAD offline. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let esportaDXF,esportaIFC,leggiDXF,makeWall,asMesh
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({esportaDXF,esportaIFC}=await import(base+'esporta-cad.js'))
  ;({leggiDXF}=await import(base+'leggi-dxf.js'))
  ;({makeWall}=await import(base+'geometry.js'))
  ;({asMesh}=await import(base+'kernel.js'))
})
const p=(x,y)=>({x,y})
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' ≠ '+y)
function esempio(){
  const m=makeWall(p(0,0),p(6,0),3,.2)
  m.openings=[{id:'p',kind:'door',at:1,w:1,h:2.1,sill:0},{id:'v',kind:'window',at:3,w:1.2,h:1.4,sill:.9},
    {id:'x',kind:'void',at:5,w:1,h:1,sill:.5}]
  m.phase='demo'
  m.strata=[{ratio:.5,material:'mattone'},{ratio:.5,material:'cemento'}]
  const pav={id:'f',kind:'floor',points:[p(0,0),p(5,0),p(5,4),p(0,4)],h:.2,material:'rovere'}
  const linea={id:'l',kind:'path',points:[p(0,0),p(1,1),{x:1,y:2,z:1.2}]}
  return {name:"L'unità",items:[m,pav,linea],meta:{storeys:[{id:'pt',name:'Piano terra',ids:[m.id],z:0},
    {id:'p1',name:'1° piano',z:3.2,ids:['f','l'],hidden:true}]}}
}
test('Export DXF · rientro nel lettore con unità, strati, aperture e quote piano reali',async()=>{
  const s=esempio(),copia=structuredClone(s)
  const blob=esportaDXF(s),d=leggiDXF(await blob.arrayBuffer())
  assert.equal(d.unit,'m')
  assert.deepEqual(d.warnings,[])
  assert.deepEqual(d.paths,[[{x:0,y:0,z:3.2},{x:1,y:1,z:3.2},{x:1,y:2,z:4.4}]])
  assert.match(await blob.text(),/P1_PIANO_TERRA_MURO_DA_DEMOLIRE/)
  assert.match(await blob.text(),/P2_1_PIANO_SOLAIO_ESISTENTE/)
  let volume=0
  for(const f of d.faces)for(let k=2;k<f.length;k++){
    const [a,b,c]=[f[0],f[k-1],f[k]].map(i=>d.vertices[i])
    volume+=(a.x*(b.y*c.z-b.z*c.y)+a.y*(b.z*c.x-b.x*c.z)+a.z*(b.x*c.y-b.y*c.x))/6
  }
  near(volume,(18-2.1-1.2*1.4-1)*.2+(2.1+1.2*1.4)*.06+5*4*.2)
  assert.deepEqual(s,copia)
})
test('Export IFC4 · gerarchia e relazioni di tre vani con due infissi e un foro vuoto',async()=>{
  const s=esempio(),copia=structuredClone(s)
  const doc=await esportaIFC(s).text()
  assert.match(doc,/^ISO-10303-21;/)
  assert.match(doc,/FILE_SCHEMA\(\('IFC4'\)\)/)
  assert.match(doc,/END-ISO-10303-21;\s*$/)
  assert.equal(doc.match(/=IFCBUILDINGSTOREY\(/g).length,2)
  assert.equal(doc.match(/=IFCRELVOIDSELEMENT\(/g).length,3)
  assert.equal(doc.match(/=IFCRELFILLSELEMENT\(/g).length,2)
  assert.equal(doc.match(/=IFCMATERIALLAYER\(/g).length,2)
  for(const type of ['WALL','WINDOW','DOOR','SLAB','ANNOTATION'])assert.ok(doc.includes('=IFC'+type+'('))
  assert.ok(doc.includes("L''unità".replace('à','\\X2\\00E0\\X0\\')))
  assert.ok(doc.includes("IFCLABEL('Da demolire')"))
  assert.ok(doc.includes('IFCCARTESIANPOINT((0.,0.,3.2))'))
  const refs=new Set([...doc.matchAll(/^(#\d+)=/gm)].map(m=>m[1]))
  for(const ref of doc.matchAll(/#\d+/g))assert.ok(refs.has(ref[0]))
  const ids=[...doc.matchAll(/\('([0-3][a-zA-Z0-9_$]{21})',/g)].map(m=>m[1])
  assert.ok(ids.length>13);assert.equal(ids.length,new Set(ids).size)
  assert.deepEqual(copia,s)
})
test('Export CAD · volume mesh, superficie verticale e poligono concavo',async()=>{
  const solido={id:'v',kind:'solid',h:1.2,z:2,points:[p(0,0),p(2,0),p(2,1),p(1,1),p(1,2),p(0,2)]}
  const faccia={kind:'face',id:'s',points:[{x:0,y:3,z:0},{x:2,y:3,z:0},{x:0,y:3,z:1}]}
  const s={items:[asMesh(solido),faccia]}
  const d=leggiDXF(await esportaDXF(s).arrayBuffer())
  assert.equal(d.faces.length,15)
  near(Math.max(...d.vertices.map(v=>v.z)),3.2)
  const testo=await esportaIFC(s).text()
  assert.equal(testo.match(/=IFCTRIANGULATEDFACESET\(/g).length,2)
})
test('Export CAD · non scarica un contenitore vuoto',()=>{
  for(const esporta of [esportaIFC,esportaDXF])assert.throws(()=>esporta({items:[]}),/geometria/)
})
