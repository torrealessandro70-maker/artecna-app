/* eslint-disable @typescript-eslint/no-require-imports -- Geometrie sintetiche, nessun file utente. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let poligoni,planeArea,faceNormal
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({poligoni}=await import(base+'poligoni-skp.js'))
  ;({planeArea,faceNormal}=await import(base+'kernel.js'))
})
const rettangolo=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
const esterno=rettangolo(0,0,10,10)
function prepara(profili,mappa=([x,y])=>({x,y,z:0})){
  const vertices=[]
  const loops=profili.map(r=>r.map(p=>vertices.push(mappa(p))-1))
  return {vertices,loops}
}
function vicino(x,y){
  assert.ok(Math.abs(x-y)<1e-8,x+' ≠ '+y)
}

test('SKP · due fori sovrapposti su una faccia inclinata o specchiata sottraggono una sola volta la parte comune',()=>{
  for(const segno of [-1,1]){
    const {loops,vertices}=prepara([esterno,rettangolo(1,1,4,4),rettangolo(3,3,3,4)],
      ([u,v])=>({x:segno*u,y:v,z:.2*u+.3*v}))
    const pezzi=poligoni(loops,vertices).map(f=>f.map(i=>vertices[i]))
    assert.equal(vertices.length,14)
    for(const p of vertices)vicino(p.z,.2*segno*p.x+.3*p.y)
    vicino(pezzi.reduce((sum,p)=>sum+planeArea(p),0),(100-16-12+4)*Math.hypot(1,.2,.3))
    for(const p of pezzi){
      assert.equal(Math.sign(faceNormal(p).z),segno)
      const x=segno*p.reduce((s,v)=>s+v.x,0)/p.length,y=p.reduce((s,v)=>s+v.y,0)/p.length
      assert.ok(!(x>1&&x<5&&y>1&&y<5||x>3&&x<6&&y>3&&y<7))
    }
  }
})

test('SKP · foro ripetuto o contenuto, superficie netta invariata',()=>{
  const foro=rettangolo(1,1,4,4)
  for(const secondo of [foro,rettangolo(2,2,2,2)]){
    const {loops,vertices}=prepara([esterno,foro,secondo])
    const faces=poligoni(loops,vertices)
    vicino(faces.reduce((sum,f)=>sum+planeArea(f.map(i=>vertices[i])),0),84)
  }
})

test('SKP · profilo ripiegato con due contatti conserva tutti i tratti e le tre superfici',()=>{
  const profilo=[[0,0],[1,0],[1,4],[5,4],[5,0],[6,0],[6,.1],[5,.1],[4.9,3.9],[1.1,3.9],[1,.1],[0,.1]]
  const {loops,vertices}=prepara([profilo],([x,z])=>({x,y:1,z}))
  const faces=poligoni(loops,vertices)
  assert.deepEqual(new Set(faces.flat()),new Set(loops[0]))
  assert.equal(faces.length,3)
  vicino(faces.reduce((sum,f)=>sum+planeArea(f.map(i=>vertices[i])),0),.98)
})

test('SKP · un foro fuori dal contorno blocca la lettura e non lascia nuovi vertici',()=>{
  const {loops,vertices}=prepara([esterno,rettangolo(7,7,2,2),rettangolo(8,8,4,4)])
  const prima=structuredClone(vertices)
  assert.throws(()=>poligoni(loops,vertices),/contorno|fori/)
  assert.deepEqual(vertices,prima)
})
