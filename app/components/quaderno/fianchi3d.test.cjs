/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let preparaFianchi,misuraFaccia,makeWall,makeRoom,spigoli
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({preparaFianchi,misuraFaccia,spigoli}=await import(dir+'misura-faccia.js'))
  ;({makeRoom,makeWall}=await import(dir+'geometry.js'))
})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const p=(x,y)=>({x,y})
const wall=(a,b,c,d,h=3,t=.2)=>makeWall(p(a,b),p(c,d),h,t)
const fascia=(w,band)=>{w.coatings={'side+':{band},'side-':{band}}}

test('Fianchi · bagno 170 × 260 cm, spessore variabile e porta da 80 cm',()=>{
  for(const t of [.1,.15,.25]){
    const [, ...walls]=makeRoom(p(0,0),p(1.7,2.6),2.8,t)
    walls[0].openings.push({kind:'door',at:.85,w:.8,sill:0,h:2.1})
    for(const w of walls)fascia(w,{height:1.2})
    const original=structuredClone(walls),calcola=preparaFianchi(walls)
    let tiles=0,plaster=0,external=0,base=0
    for(const [j,w] of walls.entries()){
      const inside=calcola(w,j<2?'side+':'side-')
      const outside=calcola(w,j<2?'side-':'side+')
      tiles+=inside.lower
      plaster+=inside.net-inside.lower
      base+=inside.skirting
      external+=outside.gross
    }
    near(tiles,9.36)
    near(plaster,8.6*1.6-.8*.9)
    near(base,7.8)
    near(external,(8.6+8*t)*2.8)
    assert.deepEqual(walls,original)
  }
})

test('Fianchi · netto, vuoto per pieno e soglia per singolo vano, battiscopa invariato',()=>{
  const w=wall(0,0,5,0)
  w.openings.push({kind:'window',at:3,w:1,sill:.8,h:1},{kind:'door',at:1,w:1,sill:0,h:2.1})
  fascia(w,{height:1.2})
  const calcola=preparaFianchi([w])
  for(const [rule,total,low] of [[false,11.9,4.4],[true,15,6],[o=>o.w*o.h<=1,12.9,4.8]]){
    const m=calcola(w,'side+',rule)
    near(m.gross,15)
    near(m.net,11.9)
    near(m.effective,total)
    near(m.lower,low)
    near(m.skirting,4)
  }
})

test('Fianchi · un muro a T copre solo un lato, sia fino in asse che a filo',()=>{
  for(const y of [0,.1]){
    const w=wall(0,0,4,0),v=wall(2,y,2,2,2,.3)
    const scene={items:[w,v]},calcola=preparaFianchi(scene.items)
    const m=calcola(w,'side+')
    near(m.covered,.6)
    near(m.net,11.4)
    near(m.skirting,3.7)
    near(calcola(w,'side-').net,12)
    near(calcola(v,'side+').net,3.8)
    near(calcola(v,'side-').net,3.8)
    const note=misuraFaccia(w,'side+',scene,calcola)
    near(note.area,m.net)
    near(note.grossArea,m.gross)
    near(note.perimeter,14)
    assert.deepEqual(spigoli(w,scene),calcola.spigoli(w))
  }
})

test('Fianchi · incrocio a 45° e taglio inclinato mantengono le proiezioni esatte',()=>{
  const w=wall(0,0,4,0),v=wall(0,-2,4,2)
  fascia(w,{line:{nx:-.6,nz:.8,d:0}})
  const calcola=preparaFianchi([w,v]),width=.2*Math.SQRT2
  for(const [side,x] of [['side+',2.1],['side-',1.9]]){
    const m=calcola(w,side)
    near(m.net,(4-width)*3)
    near(m.lower,6-width*x*.75)
    near(m.skirting,4-width)
  }
})

test('Fianchi · contatti sovrapposti, pareti di altezze diverse, porta parzialmente coperta',()=>{
  const w=wall(0,0,4,0),a=wall(2,0,2,3,2,.4),b=wall(2.1,0,2.1,3,1,.4)
  w.openings.push({kind:'door',at:1.5,w:1,sill:0,h:2.1})
  fascia(w,{line:{nx:1,nz:0,d:2}})
  const m=preparaFianchi([w,a,b])(w,'side+')
  // Intervalli coperti x=1,8..2,3 fino a 1 m e x=1,8..2,2 fino a 2 m.
  near(m.covered,.9)
  near(m.net,12-.9-(2.1-.4))
  near(m.lower,6-2.1)
  near(m.skirting,4-1.3)
  const gross=preparaFianchi([w,b,a])(w,'side+',true)
  near(gross.effective,12-.9)
  near(gross.lower,6-.4)
})

test('Fianchi · pareti affiancate a quote diverse e finestra sul muro adiacente',()=>{
  const w=wall(0,0,4,0),v=wall(3,.2,1,.2,2)
  v.z=1.5
  v.openings.push({kind:'window',at:1,w:1,sill:1,h:1})
  const m=preparaFianchi([w,v])(w,'side+')
  near(m.covered,2*1.5-.5)
  near(m.net,9.5)
  near(m.skirting,4)
  v.z=3
  near(preparaFianchi([w,v])(w,'side+').net,12)
  v.z=0;v.a.y=v.b.y=.201
  near(preparaFianchi([w,v])(w,'side+').net,12)
})

test('Fianchi · passaggio nel muro attraversato e maschera delle parti piene',()=>{
  const w=wall(0,0,4,0),v=wall(2,-2,2,2)
  v.openings.push({kind:'void',at:2,w:1,sill:0,h:2})
  const calcola=preparaFianchi([w,v])
  for(const side of ['side+','side-']){
    near(calcola(w,side).covered,.2)
    near(calcola(w,side).skirting,4)
    near(calcola(v,side).net,12-2-.2)
  }
})

test('Fianchi · tratti collineari anche invertiti e coincidenti solo in parte',()=>{
  const w=wall(0,0,4,0),v=wall(5,0,2,0,4)
  const calcola=preparaFianchi([w,v])
  for(const side of ['side+','side-']){
    near(calcola(w,side).net,12)
    near(calcola(v,side).net,6)
    near(calcola(v,side).skirting,1)
  }
})

test('Fianchi · tagli espliciti estendono la fascia fino alle testate, anche oltre A o B',()=>{
  const w=wall(0,0,4,0)
  Object.assign(w,{cutA:-.15,cutB:.08})
  fascia(w,{line:{nx:1,nz:0,d:2}})
  const calcola=preparaFianchi([w])
  near(calcola(w,'side+').lower,2.15*3)
  near(calcola(w,'side-').lower,1.85*3)
  near(calcola(w,'side+').net,4.23*3)
  near(calcola(w,'side-').net,3.77*3)
})
