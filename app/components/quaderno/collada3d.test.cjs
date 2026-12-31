/* eslint-disable @typescript-eslint/no-require-imports -- Verifica locale di geometria e XML. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
const {SaxesParser}=require('saxes')
let esportaDAE,geometriaScambio,makeWall,asMesh
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({esportaDAE,geometriaScambio}=await import(dir+'esporta-cad.js'))
  ;({makeWall}=await import(dir+'geometry.js'))
  ;({asMesh}=await import(dir+'kernel.js'))
})
const p=(x,y)=>({x,y})
function modello(){
  const muro=makeWall(p(0,0),p(6,0),3,.2)
  muro.phase='demo'
  muro.color='#ff8000'
  muro.label='Parete <A> & "B"'
  muro.openings=[{id:'p',kind:'door',at:1,w:1,h:2.1,sill:0},{id:'v',kind:'window',at:3,w:1.2,h:1.4,sill:.9},
    {id:'x',kind:'void',at:5,w:1,h:1,sill:.5}]
  const pav={id:'f',kind:'floor',points:[p(0,0),p(5,0),p(5,4),p(0,4)],h:.2,material:'rovere'}
  const linea={id:'l',kind:'path',points:[p(0,0),p(1,1),{x:1,y:2,z:1.2}]}
  return {name:"L'unità",items:[muro,pav,linea],meta:{storeys:[{id:'pt',name:'Piano terra',ids:[muro.id],z:0},
    {id:'p1',name:'1° piano',z:3.2,ids:['f','l'],hidden:true}]},underlay:{source:{jpeg:'dato-privato'}}}
}

test('Scambio 3D · metri, quota applicata una volta, volume netto, porte, finestre e foro libero',()=>{
  const s=modello(),copia=structuredClone(s)
  const [pt,p1]=geometriaScambio(s)
  assert.deepEqual(pt.oggetti.map(o=>o.nome),[s.items[0].label,'Porta','Finestra'])
  assert.ok(pt.oggetti.every(o=>o.fase==='Da demolire'))
  const [pav,linea]=p1.oggetti
  assert.equal(pav.colore,'#dec299')
  assert.equal(pav.facce.length,6)
  assert.equal(pav.triangoli.length,12)
  assert.deepEqual(linea.linee,[[0,1],[1,2]])
  assert.deepEqual(linea.vertici.map(v=>v.z),[3.2,3.2,4.4])
  let volume=0
  for(const o of [...pt.oggetti,pav])for(const t of o.triangoli){
    const [a,b,c]=t.map(k=>o.vertici[k])
    volume+=(a.x*(b.y*c.z-b.z*c.y)+a.y*(b.z*c.x-b.x*c.z)+a.z*(b.x*c.y-b.y*c.x))/6
  }
  const previsto=(18-2.1-1.2*1.4-1)*.2+(2.1+1.2*1.4)*.06+5*4*.2
  assert.ok(Math.abs(volume-previsto)<1e-7)
  assert.deepEqual(s,copia)
})

test('COLLADA · XML 1.4.1, riferimenti locali, colori e indici di linee e triangoli',async()=>{
  const s=modello(),copia=structuredClone(s)
  const blob=esportaDAE(s),xml=await blob.text()
  assert.equal(blob.type,'model/vnd.collada+xml')
  assert.match(xml,/<COLLADA xmlns="http:\/\/www.collada.org\/2005\/11\/COLLADASchema" version="1.4.1">/)
  assert.match(xml,/<unit meter="1" name="meter"\/><up_axis>Z_UP<\/up_axis>/)
  assert.match(xml,/Da_demolire/)
  assert.match(xml,/<color>1 0.501960784 0 1<\/color>/)
  assert.doesNotMatch(xml,/dato-privato|NaN|Infinity|<A>/)
  const parser=new SaxesParser(),ids=new Set(),refs=[]
  let campo,n,totale,larghezza,geometrie=0,istanze=0
  parser.on('opentag',({name,attributes:a})=>{
    if(a.name)assert.match(a.name,/^[a-zA-Z_][\w.-]*$/)
    if(a.id){assert.ok(!ids.has(a.id));ids.add(a.id)}
    for(const k of ['source','target','url'])if(a[k])refs.push(a[k])
    if(name==='geometry')geometrie++
    if(name==='instance_geometry')istanze++
    if(name==='float_array')n=Number(a.count)/3
    if(name==='lines'||name==='triangles'){
      larghezza=name==='lines'?2:3
      totale=Number(a.count)*larghezza
    }
    campo=name
  })
  parser.on('text',text=>{
    if(!text.trim())return
    if(campo==='float_array')assert.equal(text.split(' ').length,3*n)
    if(campo==='p'){
      const indici=text.split(' ').map(Number)
      assert.equal(indici.length,totale)
      assert.ok(indici.every(k=>Number.isInteger(k)&&k>=0&&k<n))
      if(larghezza===2)assert.deepEqual(indici,[0,1,1,2])
    }
  })
  parser.write(xml).close()
  assert.equal(geometrie,5)
  assert.equal(istanze,geometrie)
  for(const ref of refs)assert.ok(ref.startsWith('#')&&ids.has(ref.slice(1)),ref)
  assert.deepEqual(s,copia)
})

test('COLLADA · profilo concavo, faccia verticale e rifiuto di scene vuote o dati non finiti',()=>{
  const mesh=asMesh({id:'m',kind:'solid',h:1.2,z:2,points:[p(0,0),p(2,0),p(2,1),p(1,1),p(1,2),p(0,2)]})
  const faccia={kind:'face',id:'s',points:[{x:0,y:3,z:0},{x:2,y:3,z:0},{x:0,y:3,z:1}]}
  const [piano]=geometriaScambio({items:[mesh,faccia]})
  assert.deepEqual(piano.oggetti.map(o=>o.triangoli.length),[20,1])
  assert.throws(()=>esportaDAE({items:[]}),/geometria/)
  assert.throws(()=>esportaDAE({items:[{id:'l',kind:'path',points:[p(0,0),p(Infinity,1)]}]}),/coordinate/)
})
