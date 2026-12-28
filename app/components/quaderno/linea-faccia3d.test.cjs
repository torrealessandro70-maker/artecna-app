/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let divisione,contorni,nomiParti,suFaccia,orientaLinea,rivestiMuro,destinazione,finituraLato,camera
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({divisione,contorni,nomiParti,suFaccia,orientaLinea}=await import(dir+'linea-faccia.js'))
  ;({destinazione,finituraLato,rivestiMuro}=await import(dir+'destinazione-muro.js'))
  ;({camera}=await import(dir+'view.js'))
})
const point=(x,z)=>({x,z})
const muro=()=>({id:'m',kind:'wall',a:{x:1,y:2},b:{x:5,y:2},t:.25,z:3.4,h:2.8,color:'#efede4',openings:[],
  coatings:{'side+':{material:'pv_metro',color:'#af6622',band:{height:1.2,upper:{material:'intonaco',color:'#ddccff'}}}}})
test('Dividi faccia · segmenti interni e tracciamento inverso danno lo stesso taglio',()=>{
  const a=point(1,1.2),b=point(2,1.2)
  assert.deepEqual(divisione(4,2.8,a,b),{height:1.2})
  assert.deepEqual(contorni(4,2.8,divisione(4,2.8,b,a)).taglio,[point(0,1.2),point(4,1.2)])
  const c=point(1,2.5),v=divisione(4,2.8,c,a)
  assert.deepEqual(nomiParti(v),['Verso A','Verso B'])
  assert.deepEqual(contorni(4,2.8,v).taglio,[point(1,0),point(1,2.8)])
  assert.deepEqual(orientaLinea(a,point(2,1.9),'horizontal'),b)
  assert.deepEqual(orientaLinea(a,point(2,2.5),'ortho'),c)
})
test('Dividi faccia · diagonale nei vertici, linea di bordo, punti fuori e coincidenti',()=>{
  const origin=point(0,0),p=point(4,2.8),cut=divisione(4,2.8,p,origin)
  const {taglio,sotto,sopra}=contorni(4,2.8,cut)
  assert.deepEqual(taglio,[origin,p])
  assert.equal(sotto.length,3);assert.equal(sopra.length,3)
  for(const end of [origin,point(0,2.8),point(4,0),point(-1,1)])assert.throws(()=>divisione(4,2.8,origin,end))
})
test('Dividi faccia · dal puntatore si ricavano le misure locali su entrambi i lati rialzati',()=>{
  const w=muro()
  for(const az of [.7,Math.PI+.7]){
    const c=camera(900,600,{plan:false,center:{x:1,y:3,z:4},dx:14,dy:7,az,el:.55,unit:90})
    const f=suFaccia(w,az<1?'side+':'side-',c)
    assert(f.front)
    const p=f.local(f.pos(point(1.33,1.2)))
    assert(Math.abs(p.x-1.33)<1e-8&&Math.abs(p.z-1.2)<1e-8)
  }
})
test('Dividi faccia · dipingere un campo lascia intatti linea e campo opposto',()=>{
  const w=muro(),d=destinazione({items:[w]},[w],new Map([['m','side+']]))
  const c=w.coatings['side+']
  const prima=structuredClone(c.band)
  rivestiMuro(w,d,{color:'#333333'})
  assert.deepEqual(c.band,prima)
  d.band='upper'
  rivestiMuro(w,d,{material:'cemento',color:'#dddddd'})
  assert.equal(finituraLato(w,d).material,'cemento')
  assert.equal(c.material,'pv_metro');assert.equal(c.color,'#333333')
  d.band='both'
  rivestiMuro(w,d,{material:'marmo',color:'#cccccc'})
  assert.equal(c.band.height,1.2);assert.equal(c.band.upper.material,c.material)
})
