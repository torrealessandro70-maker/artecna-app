import {id} from './geometry.js'

// Le guide storiche conservano i due punti XY e lo scostamento firmato
// nella direzione (-uy, ux). La quota è opzionale su ciascun punto.
const within=(n,max)=>Number.isFinite(n)&&Math.abs(n)<=max
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&(p.z===undefined||Number.isFinite(p.z))
const vector=(a,b)=>({x:b.x-a.x,y:b.y-a.y,z:(b.z??0)-(a.z??0)})
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
const move=(p,n,d)=>({x:p.x+n.x*d,y:p.y+n.y*d,z:(p.z??0)+(n.z??0)*d})
function point(p){
  if(!finite(p)||!within(p.x,200)||!within(p.y,200)||!within(p.z??0,200))throw Error('Indica un punto entro ±200 m.')
  return p.z?{x:p.x,y:p.y,z:p.z}:{x:p.x,y:p.y}
}
function normal(a,b){
  const {x,y,z}=vector(a,b),length=Math.hypot(x,y)
  if(length)return {x:-y/length,y:x/length,z:0}
  if(z)return {x:1,y:0,z:0}
  throw Error('Indica due punti distinti per la guida.')
}
function read(g){
  if(g?.type!=='guide'||typeof g.id!=='string'||!/^[a-zA-Z0-9_-]{1,96}$/.test(g.id)||
     Object.hasOwn(Object.prototype,g.id)||!Array.isArray(g.points)||g.points.length!==2||!within(g.offset,300))
    throw Error('Seleziona una guida valida.')
  const [a,b]=g.points.map(point)
  return {a,b,n:normal(a,b)}
}

export function along3(a,b,d){
  if(!finite(a)||!finite(b)||!Number.isFinite(d))throw Error('Indica una misura valida.')
  const v=vector(a,b),length=Math.hypot(v.x,v.y,v.z)
  if(!length)throw Error('Indica una direzione per la misura.')
  return move(a,v,d/length)
}

// La perpendicolare passa per il secondo punto e rimane alla sua quota.
// Dopo una misura verticale è una retta orizzontale parallela a X.
function perpendicularEnd(a,b){
  const dy=b.x-a.x,dx=a.y-b.y||(!dy?Math.abs((b.z??0)-(a.z??0)):0)
  const room=(v,d)=>d===0?Infinity:(Math.sign(d)*200-v)/d
  for(const sign of [1,-1]){
    const x=sign*dx,y=sign*dy
    const t=Math.min(1,room(b.x,x),room(b.y,y))
    if(t<=0)continue
    const q=move(b,{x,y},t<1?t/2:t)
    if(q.x!==b.x||q.y!==b.y)return point(q)
  }
  throw Error('La perpendicolare esce dai limiti del disegno. Sposta il punto finale.')
}
export function guidePoints(a,b,perpendicular=false){
  const p=point(a),q=point(b)
  normal(p,q)
  return perpendicular?[q,perpendicularEnd(p,q)]:[p,q]
}
export function measuredGuide(a,b,perpendicular=false,spatial=false){
  const xy=p=>({x:p?.x,y:p?.y})
  const points=guidePoints(spatial?a:xy(a),spatial?b:xy(b),perpendicular)
  return {id:id(),type:'guide',points,offset:0}
}

export function guideEnds(g){
  const {a,b,n}=read(g)
  return [a,b].map(p=>{
    const q=move(p,n,g.offset)
    if(!q.z)delete q.z
    return q
  })
}

// Per una guida orizzontale in quota il gesto naturale in 3D è
// alzare o abbassare il riferimento. Le frecce prevalgono sempre.
export function guideAxis({source,axis,plan}){
  if(axis)return axis
  const [a,b]=source.points
  return !plan&&a.z&&a.z===b.z?'Z':null
}

// Le frecce scelgono una traslazione parallela agli assi del disegno.
// Una traslazione lungo la guida stessa non sposta la retta infinita.
export function guideDirection(g,axis,angle=0){
  const {a,b,n}=read(g)
  if(!axis)return n
  const c=Math.cos(angle),s=Math.sin(angle)
  const dir=axis==='Z'?{x:0,y:0,z:1}:axis==='Y'?{x:-s,y:c,z:0}:{x:c,y:s,z:0}
  const v=vector(a,b)
  if(dot(v,dir)**2>=dot(v,v)*(1-1e-14))
    throw Error('La guida è parallela all’asse '+axis+'. Scegli un altro asse per spostarla.')
  return dir
}

export function guideDistance(g,target,axis=null,angle=0){
  if(!finite(target))throw Error('Indica un punto valido.')
  const [a,b]=guideEnds(g),u=vector(a,b),v=vector(a,target),n=guideDirection(g,axis,angle)
  // Elimina la componente lungo la retta prima di calcolare lo
  // spostamento. Lo snap conserva la quota anche su una guida obliqua.
  const k=dot(u,n)/dot(u,u)
  const d=(dot(v,n)-k*dot(v,u))/(1-k*dot(n,u))
  if(!Number.isFinite(d))throw Error('Distanza non valida.')
  return d
}

export function offsetGuide(g,d,duplicate=false,axis=null,angle=0){
  const {a,b}=read(g)
  if(!Number.isFinite(d))throw Error('Indica una distanza valida.')
  const offset=axis?g.offset:g.offset+d
  if(!within(offset,300))throw Error('Lo scostamento totale della guida deve restare entro ±300 m.')
  const dir=axis&&guideDirection(g,axis,angle)
  const points=axis?[a,b].map(p=>point(move(p,dir,d))):[a,b]
  return {id:duplicate?id():g.id,type:'guide',points,offset}
}

export function guideSeries(g,d,count,axis=null,angle=0){
  if(!Number.isInteger(count)||count<1||count>511)throw Error('Indica da 1 a 511 copie.')
  if(!Number.isFinite(d)||d===0)throw Error('Indica un passo diverso da zero.')
  return Array.from({length:count},(_,i)=>offsetGuide(g,d*(i+1),true,axis,angle))
}
