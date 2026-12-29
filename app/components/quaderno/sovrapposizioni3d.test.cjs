/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let prepara,makeRoom
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({preparaSovrapposizioni:prepara}=await import(base+'sovrapposizioni.js'))
  ;({makeRoom}=await import(base+'geometry.js'))
})
const vicino=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b)
const p=(x,y)=>({x,y})
const rett=(x,y,l,h)=>[p(x,y),p(x+l,y),p(x+l,y+h),p(x,y+h)]
const pav=(x,y,l,h,z=0)=>({kind:'floor',points:rett(x,y,l,h),h:.08,z})
const cubo=(x,y,z=0,h=1)=>({kind:'solid',points:rett(x,y,1,1),h,z})
const muro=(a,b,z=0,h=3,t=.2)=>({kind:'wall',a,b,z,h,t,openings:[]})
const somma=(items,misura)=>items.reduce((v,i)=>v+misura(i),0)

test('Q1 · geometrie duplicate contando direzione, ordine dei vertici, vani e quote',()=>{
  const porta={kind:'door',w:1,h:2.1,sill:0,at:1}
  const a={...muro(p(0,0),p(4,0)),id:'a',openings:[porta],cutA:.02,cutB:-.08}
  const b={...a,id:'b',a:a.b,b:a.a,cutA:a.cutB,cutB:a.cutA,openings:[{...porta,at:3}]}
  const c={...b,z:3,id:'c'}
  const f=pav(0,0,4,3),g={...f,points:f.points.slice().reverse()}
  g.points.push(g.points.shift())
  const tracciato={kind:'path',points:[p(1,1),p(2,2),p(4,2)]}
  const input=[a,b,c,f,g,tracciato,{...tracciato,points:tracciato.points.slice().reverse()}]
  const copia=structuredClone(input),r=prepara(input)
  assert.equal(r.duplicati,3)
  assert.deepEqual(r.items,[a,c,f,tracciato])
  assert.equal(r.items[0],a)
  assert.equal(r.items[2],f)
  vicino(r.muro(a),1.98)
  vicino(r.muro(c),1.98)
  vicino(r.muro(b),0)
  assert.deepEqual(input,copia)
})

test('Q1 · i quattro raccordi di una stanza non riducono la cubatura in asse',()=>{
  const stanza=makeRoom(p(0,0),p(1.7,2.6),2.8,.15)
  const {muro,pavimento,esclusioni}=prepara(stanza)
  vicino(pavimento(stanza[0]),4.42)
  vicino(somma(stanza.slice(1),muro),9.2*2.8*.15)
  assert.equal(esclusioni,0)
})

test('Q1 · intersezioni a T, in croce e tra muri complanari con altezze diverse',()=>{
  const a=muro(p(0,0),p(4,0)),t=muro(p(2,0),p(2,2)),b=muro(p(2,-2),p(2,2))
  vicino(prepara([a,t]).muro(t),1.9*.2*3)
  vicino(prepara([a,b]).muro(b),3.8*.2*3)
  const c=muro(p(2,0),p(6,0),2)
  vicino(prepara([a,c]).muro(c),4*.2*3-2*.2)
  const assi=[a,b,c]
  vicino(somma(assi,prepara(assi).muro),somma(assi,prepara(assi.slice().reverse()).muro))
})

test('Q1 · un attraversamento sottrae soltanto il pieno, anche con una porta',()=>{
  const a=muro(p(0,0),p(4,0)),b=muro(p(2,-2),p(2,2))
  a.openings=[{kind:'door',w:1,h:2,sill:0,at:2}]
  vicino(prepara([a,b]).muro(b),2.4-.2*.2)
  b.openings=[{kind:'window',w:1,h:1,sill:2,at:2}]
  vicino(prepara([a,b]).muro(b),2.4-.2)
  vicino(prepara([b,a]).muro(a),2)
})

test('Q1 · pavimenti concavi e tripla copertura, priorità alla prima superficie',()=>{
  const a=pav(0,0,3,3),b=pav(1,1,3,3),c=pav(1,1,4,4),d=pav(0,0,3,3,3)
  a.points=[p(0,0),p(3,0),p(3,1),p(1,1),p(1,3),p(0,3)]
  const r=prepara([a,b,c,d])
  vicino(r.pavimento(a),5)
  vicino(r.pavimento(b),9)
  vicino(r.pavimento(c),7)
  vicino(r.pavimento(d),9)
  assert.equal(r.esclusioni,1)
  const primo=pav(0,0,2,2)
  vicino(prepara([primo,a]).pavimento(a),2)
})

test('Q1 · superfici non orizzontali, verso opposto e piani paralleli distinti',()=>{
  const faccia=(x,d=0)=>({kind:'face',points:rett(x,0,2,3).map(p=>({...p,z:p.x+d}))})
  const a=faccia(0),b=faccia(1),c=faccia(0,.1)
  b.points.reverse()
  const r=prepara([a,b,c])
  vicino(r.pavimento(a),6*Math.SQRT2)
  vicino(r.pavimento(b),3*Math.SQRT2)
  vicino(r.pavimento(c),6*Math.SQRT2)
  const vert=x=>({kind:'face',points:rett(x,0,2,3).map(p=>({x:1,y:p.x,z:p.y}))})
  const v=vert(0),w=vert(1)
  vicino(prepara([v,w]).pavimento(w),3)
})

test('Q1 · coincidenza su quote o fasi diverse non produce detrazioni spurie',()=>{
  const f=pav(0,0,3,2)
  const g={...f,phase:'demo'},a={...f,kind:'solid',h:0},b={kind:'face',points:f.points.map(p=>({...p,z:0}))}
  const r=prepara([f,g,a,b])
  vicino(r.pavimento(f),6)
  vicino(r.pavimento(g),6)
  vicino(r.pavimento(a),6)
  vicino(r.pavimento(b),0)
})

test('Q1 · volume e sole superfici esterne di solidi adiacenti, sovrapposti o interni',()=>{
  const a=cubo(0,0),b=cubo(1,0),c=cubo(0,0,1)
  const adiacenti=[a,b,c],r=prepara(adiacenti)
  vicino(somma(adiacenti,r.superficieSolido),14)
  vicino(somma(adiacenti,r.solido),3)
  const sovrapposti=[a,cubo(.5,.5,.5)],s=prepara(sovrapposti)
  vicino(somma(sovrapposti,s.superficieSolido),10.5)
  vicino(somma(sovrapposti,s.solido),1.875)
  const interno={...cubo(.3,.3,.3,.4),points:rett(.3,.3,.4,.4)}
  const annidati=[a,interno],t=prepara(annidati)
  vicino(somma(annidati,t.superficieSolido),6)
  vicino(t.solido(interno),0)
})

test('Q1 · mesh identiche con indici rinumerati e orientamento invertito',()=>{
  const vertices=[{x:0,y:0,z:0},{x:1,y:0,z:0},{x:0,y:1,z:0},{x:0,y:0,z:1}]
  const a={kind:'mesh',vertices,faces:[[0,1,2],[0,2,3],[0,3,1],[1,3,2]]}
  const b={kind:'mesh',vertices:vertices.slice().reverse(),faces:a.faces.map(f=>f.map(k=>3-k).reverse())}
  const r=prepara([a,b])
  assert.equal(r.duplicati,1)
  assert.equal(r.items[0],a)
})
