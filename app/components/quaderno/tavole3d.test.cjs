/* eslint-disable @typescript-eslint/no-require-imports -- Verifiche geometriche con Node. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let preparaTavole,tracceIniziali,proiezione,sezione,impagina,aspetto,disegnaTavola,makeRoom,makeWall,asMesh,area
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({preparaTavole,tracceIniziali,proiezione,sezione}=await import(base+'tavole-geometria.js'))
  ;({impagina,aspetto,disegnaTavola}=await import(base+'tavole-carta.js'))
  ;({makeRoom,makeWall,area}=await import(base+'geometry.js'))
  ;({asMesh}=await import(base+'kernel.js'))
})
const p=(x,y)=>({x,y})
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' ≠ '+y)
const scena=()=>({items:makeRoom(p(0,0),p(4,3),2.8,.2)})
const superficie=fs=>fs.reduce((n,f)=>n+area(f.v),0)
test('Tavole · sezioni trasversali e oblique sulle aperture, inversione verso, profilo reale',()=>{
  const m=makeWall(p(0,0),p(6,0),3,.2)
  m.openings=[{id:'p',kind:'door',at:1,w:1,h:2.1,sill:0},{id:'v',kind:'window',at:3,w:1.2,h:1.4,sill:.9}]
  for(const [x,h] of [[1,.9],[3,1.6],[5,3]]){
    const t=[p(x,-2),p(x,2)]
    near(superficie(sezione([m],t)),.2*h)
    near(superficie(sezione([m],t.reverse())),.2*h)
    near(superficie(sezione([m],[p(x-1,-1),p(x+1,1)])),.2*h*Math.SQRT2)
  }
  near(superficie(sezione([m],[p(-1,0),p(7,0)])),18-2.1-1.2*1.4)
  assert.throws(()=>sezione([m],[p(0,0),p(0,0)]),/distinti/)
})
test('Tavole · stratigrafia del muro e solaio, scontorno dei solai concavi',()=>{
  const strata=[{ratio:.25,material:'mattone'},{ratio:.75,material:'pietra'}]
  const pav={id:'f',kind:'floor',points:[p(0,0),p(5,0),p(5,4),p(4,4),p(4,1),p(1,1),p(1,4),p(0,4)],z:1,h:.4,strata}
  const seg=sezione([pav],[p(-1,3),p(6,3)])
  assert.equal(seg.length,4)
  near(superficie(seg),.8)
  near(superficie(seg.filter(f=>f.tinta.material==='mattone')),.2)
  const muro={...makeWall(p(0,0),p(5,0),3,.2),strata}
  const muri=sezione([muro],[p(2,-1),p(2,2)])
  near(superficie(muri),.6)
  near(superficie(muri.filter(f=>f.tinta.material==='mattone')),.15)
})
test('Tavole · sezione di un volume estruso e della sua mesh triangolata',()=>{
  const s={id:'s',kind:'solid',h:2.5,z:.3,points:[p(0,0),p(4,0),p(4,3),p(0,3)]}
  const taglio=[p(0,1.5),p(4,1.5)]
  near(superficie(sezione([s],taglio)),10)
  near(superficie(sezione([asMesh(s)],taglio)),10)
})
test('Tavole · prospetti interni misurano il vano, esterni comprendono i raccordi',()=>{
  const s=scena(),mod=preparaTavole(s,'compare'),tr=tracceIniziali(s)
  for(const d of ['nord','sud','est','ovest']){
    const interno=proiezione(mod,'i-'+d,tr),esterno=proiezione(mod,d,tr)
    const w=d==='nord'||d==='sud'?4:3
    near(interno.r.X-interno.r.x,w)
    near(interno.r.Y-interno.r.y,2.8)
    near(esterno.r.X-esterno.r.x,w+.4)
  }
  const pa=proiezione(mod,'pianta',tr)
  near(pa.r.X-pa.r.x,4.4)
  near(pa.r.Y-pa.r.y,3.4)
})
test('Tavole · il punto di osservazione determina il locale adiacente',()=>{
  const s=scena()
  s.items.push(makeWall(p(1,0),p(1,3),2.8,.2))
  const mod=preparaTavole(s,'compare'),tr=tracceIniziali(s)
  for(const [x,w] of [[.5,.9],[3,2.9]]){
    const {r}=proiezione(mod,'i-nord',{...tr,interno:p(x,2)})
    near(r.X-r.x,w)
  }
})
test('Tavole · fasi, quote dei piani, colori di confronto e modello invariato',()=>{
  const s=scena()
  const sopra={...makeWall(p(0,0),p(4,0)),phase:'new'}
  const sotto=s.items[1];sotto.phase='demo'
  s.meta={storeys:[{id:'a',z:0,name:'Terra',ids:s.items.map(i=>i.id)},{id:'b',name:'Piano 1',z:3.1,ids:[sopra.id]}]}
  s.items.push(sopra)
  const copia=structuredClone(s),tr=tracceIniziali(s)
  const mod=preparaTavole(s,'compare','b'),ante=preparaTavole(s,'before','a'),post=preparaTavole(s,'after','a')
  assert.equal(mod.livelloAttivo.items.length,1)
  assert.equal(ante.byId.has(sopra.id),false)
  assert.equal(post.byId.has(sotto.id),false)
  near(proiezione(mod,'B',tr).r.y,-5.9)
  near(proiezione(ante,'B',tr).r.y,-2.8)
  assert.equal(aspetto(sopra,{},'compare').colore,'#eb3835')
  assert.equal(aspetto(sotto,{},'compare').colore,'#ffbf13')
  assert.equal(aspetto(sotto,{tinta:{material:'mattone'}},'before').retino,'laterizio')
  assert.deepEqual(s,copia)
})
test('Tavole · cartiglio, scala comune e stampa da una a quattro viste',()=>{
  const s=scena(),tr=tracceIniziali(s),mod=preparaTavole(s,'compare')
  const viste=['pianta','A','B','sud'],proiezioni=viste.map(k=>proiezione(mod,k,tr))
  const testi=[]
  const ctx=new Proxy({measureText:()=>({width:8}),fillText:s=>testi.push(s)},{get:(o,k)=>o[k]??(()=>{})})
  const canvas={getContext:()=>ctx}
  for(const verticale of [true,false])for(let n=1;n<=4;n++){
    const foglio=impagina(proiezioni.slice(0,n),{formato:'A4',verticale})
    disegnaTavola(canvas,foglio,mod,tr,{viste,quote:true,impresa:'Impresa',titolo:'Test',tecnico:'Tizio'})
    assert.equal(canvas.width,(verticale?210:297)*9)
    assert.equal(canvas.height,(verticale?297:210)*9)
    assert.equal(foglio.celle.length,n)
    for(const c of foglio.celle){
      assert.ok(c.w>1000*(c.vista.r.X-c.vista.r.x)/foglio.scala)
      assert.ok(c.h>1000*(c.vista.r.Y-c.vista.r.y)/foglio.scala)
    }
  }
  assert.ok(testi.includes('Tizio')&&testi.includes('Sezione A–A'))
  assert.throws(()=>impagina(proiezioni,{scala:1}),/superano/)
  assert.throws(()=>impagina([]),/Scegli/)
})
