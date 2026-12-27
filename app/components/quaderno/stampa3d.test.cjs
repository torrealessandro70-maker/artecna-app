/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let makeRoom,makeWall,printLayout,printTile,planPDF,setUnit
before(async()=>{
  const base='../../../public/quaderno-3d/v1/'
  ;({makeRoom,makeWall}=await import(base+'editor/geometry.js'))
  ;({printLayout,printTile,planPDF}=await import(base+'editor/stampa.js'))
  ;({setUnit}=await import(base+'units.js'))
})
const point=(x,y)=>({x,y})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const line=(x,y=0)=>({items:[{kind:'path',points:[point(0,0),point(x,y)]}]})

test('Stampa · un segmento di 50 mm sul foglio a ogni scala e unità',()=>{
  try{
    for(const unit of ['cm','m','mm'])for(const k of [1,20,25,50,75,100,200,'25,5']){
      setUnit(unit)
      const n=Number(String(k).replace(',','.')),length=n*.05
      const sheet=printLayout(line(length),k)
      const {cam}=printTile(sheet,1)
      assert.equal(sheet.scale,n)
      assert.equal(sheet.count,1)
      assert.equal(cam.plan,true)
      const u=cam.project(0,0),v=cam.project(length,0),w=cam.project(0,length,8)
      near((v.x-u.x)/cam.w*(sheet.width-20),50)
      near((w.y-u.y)/cam.h*(sheet.height-48),50)
    }
  }finally{setUnit('cm')}
})

test('Stampa · A4, A3 automatico e orientamento senza modificare il modello',()=>{
  const scene={items:makeRoom(point(0,0),point(5.2,4.1),2.8,.16)}
  const original=structuredClone(scene)
  const a=printLayout(scene,20),b=printLayout(scene,50)
  assert.equal(a.format,'A3')
  assert.equal(a.direction,'orizzontale')
  assert.equal(a.count,1)
  assert.equal(b.format,'A4')
  assert.equal(printLayout(scene,20,'A4').count>1,true)
  const c=printLayout(line(0,4),20,'A4')
  assert.equal(c.direction,'verticale')
  assert.equal(c.count,1)
  assert.deepEqual(scene,original)
})

test('Stampa · scala reale 1:1 a pagine numerate con bordi combacianti e suggerimento',()=>{
  const scene=line(.4,.25)
  const s=printLayout(scene,1,'A4','orizzontale')
  assert.equal(s.count,4)
  assert.equal(s.cols,2)
  assert.equal(s.rows,2)
  const [a,b,c,d]=[1,2,3,4].map(i=>printTile(s,i).cam)
  near(a.ground(point(a.w,0)).x,b.ground(point(0,0)).x)
  near(a.ground(point(0,a.h)).y,c.ground(point(0,0)).y)
  near(a.ground(point(a.w,a.h)).x,d.ground(point(0,0)).x)
  near(a.ground(point(a.w,a.h)).y,d.ground(point(0,0)).y)
  assert.equal(printLayout(scene,s.fit,'A4','orizzontale').count,1)
  for(const n of [0,1.5,5])assert.throws(()=>printTile(s,n))
})

test('Stampa · apertura della porta, quota manuale e guida infinita',()=>{
  const w=makeWall(point(0,0),point(1.2,0),2.8,.15)
  const scene={items:[w]}
  assert.equal(printLayout(scene,5,'A4','orizzontale').count,1)
  w.openings.push({id:'p',kind:'door',at:.6,w:.9,h:2.1,sill:0})
  assert.ok(printLayout(scene,5,'A4','orizzontale').rows>1)
  const marks=[{type:'guide',points:[point(-190,0),point(190,0)]}]
  assert.equal(printLayout({items:[],meta:{marks}},50),null)
  marks.push({type:'dim',points:[point(0,0),point(1,0)],offset:24})
  assert.equal(printLayout({items:[],meta:{marks}},5).count,1)
})

test('Stampa · valori non validi non ripiegano su una scala diversa',()=>{
  for(const value of [0,-5,Infinity,NaN,'','1e2','1:25','10,1234','10,5m',10001]){
    assert.throws(()=>printLayout(line(1),value),/denominatore/)
  }
  assert.throws(()=>printLayout(line(1),25,'A0'))
  assert.equal(printLayout({items:[]},1),null)
})

test('Stampa · il foglio suggerito contiene anche le quote spostate',()=>{
  const scene=line(2,2)
  scene.meta={marks:[{type:'dim',points:[point(0,2),point(2,2)],offset:300}]}
  const sheet=printLayout(scene,1,'A4','orizzontale')
  assert.equal(sheet.fit,29)
  assert.equal(printLayout(scene,sheet.fit,'A4','orizzontale').count,1)
})

test('Stampa · PDF multipagina con dimensioni fisiche esatte e riferimenti binari coerenti',async()=>{
  const jpg=Uint8Array.of(255,216,255,217)
  const file=planPDF([jpg,jpg],{width:420,height:297})
  const text=Buffer.from(await file.arrayBuffer()).toString('latin1')
  assert.match(text,/\/PrintScaling \/None/)
  assert.match(text,/\/Count 2 \/Kids \[3 0 R 6 0 R\]/)
  assert.equal(text.match(/\/MediaBox \[0 0 1190\.55118 841\.88976\]/g).length,2)
  assert.equal(text.match(/1190\.55118 0 0 841\.88976 0 0 cm \/Plan Do/g).length,2)
  const xref=Number(text.match(/startxref\n(\d+)/)[1])
  const entries=text.slice(xref).split('\n')
  assert.equal(entries[0],'xref')
  for(let n=1;n<=8;n++){
    const offset=Number(entries[n+2].slice(0,10))
    assert.ok(text.startsWith(n+' 0 obj',offset))
  }
})
