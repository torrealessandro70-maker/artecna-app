import {id} from './geometry.js'

// Il modello memorizza due punti sul piano XY e uno scostamento in metri.
// Come in longGuide, il segno positivo segue la normale (-uy, ux).
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)
const within=(n,max)=>Number.isFinite(n)&&Math.abs(n)<=max
function xy(p){
  if(!finite(p)||!within(p.x,200)||!within(p.y,200))throw Error('Indica un punto entro ±200 m.')
  return {x:p.x,y:p.y}
}
function normal(a,b){
  const x=b.x-a.x,y=b.y-a.y,length=Math.hypot(x,y)
  if(!length)throw Error('Indica due punti distinti sul piano della guida.')
  return {x:-y/length,y:x/length}
}
function read(g){
  if(g?.type!=='guide'||typeof g.id!=='string'||!/^[a-zA-Z0-9_-]{1,96}$/.test(g.id)||
     Object.hasOwn(Object.prototype,g.id)||!Array.isArray(g.points)||g.points.length!==2||!within(g.offset,300))
    throw Error('Seleziona una guida valida.')
  const [a,b]=g.points.map(xy)
  return {a,b,n:normal(a,b)}
}
const move=(p,n,d)=>({x:p.x+n.x*d,y:p.y+n.y*d})

// Una guida è infinita. Se il secondo estremo esce dai limiti del modello
// accorciamo il tratto di riferimento o lo orientiamo nel verso opposto.
function perpendicularEnd(a,b){
  const dx=a.y-b.y,dy=b.x-a.x
  const room=(v,d)=>d===0?Infinity:(Math.sign(d)*200-v)/d
  for(const sign of [1,-1]){
    const x=sign*dx,y=sign*dy
    const t=Math.min(1,room(b.x,x),room(b.y,y))
    if(t<=0)continue
    const q=move(b,{x,y},t<1?t/2:t)
    if(q.x!==b.x||q.y!==b.y)return xy(q)
  }
  throw Error('La perpendicolare esce dai limiti del disegno. Sposta il punto finale.')
}

export function measuredGuide(a,b,perpendicular=false){
  const p=xy(a),q=xy(b)
  normal(p,q)
  const points=perpendicular?[q,perpendicularEnd(p,q)]:[p,q]
  return {id:id(),type:'guide',points,offset:0}
}

export function guideEnds(g){
  const {a,b,n}=read(g)
  return [move(a,n,g.offset),move(b,n,g.offset)]
}

export function guideDistance(g,point){
  const {a,n}=read(g)
  if(!finite(point))throw Error('Indica un punto valido.')
  const d=(point.x-a.x)*n.x+(point.y-a.y)*n.y-g.offset
  if(!Number.isFinite(d))throw Error('Distanza non valida.')
  return d
}

export function offsetGuide(g,d,duplicate=false){
  const {a,b}=read(g)
  if(!Number.isFinite(d))throw Error('Indica una distanza valida.')
  const offset=g.offset+d
  if(!within(offset,300))throw Error('Lo scostamento totale della guida deve restare entro ±300 m.')
  return {id:duplicate?id():g.id,type:'guide',points:[a,b],offset}
}

export function guideSeries(g,d,count){
  if(!Number.isInteger(count)||count<1||count>511)throw Error('Indica da 1 a 511 copie.')
  if(!Number.isFinite(d)||d===0)throw Error('Indica un passo diverso da zero.')
  return Array.from({length:count},(_,i)=>offsetGuide(g,d*(i+1),true))
}
