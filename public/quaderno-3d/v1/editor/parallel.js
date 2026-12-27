// La distanza è metrica sul piano di lavoro. La scelta del lato, invece,
// avviene sulla proiezione corrente, anche quando si guarda il retro di una faccia.
import {offset,planeArea} from './kernel.js'
import {fresh,path,transform} from './project.js'

const EPS=1e-7
const diff=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:(a.z??0)-(b.z??0)})
const shift=(a,b,k)=>({x:a.x+b.x*k,y:a.y+b.y*k,z:(a.z??0)+(b.z??0)*k})
const dot=(a,b)=>a.x*b.x+a.y*b.y+(a.z??0)*(b.z??0)
const cross=(a,b)=>a.x*b.y-a.y*b.x
const length=a=>Math.hypot(a.x,a.y,a.z??0)
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z??0)
const invalid=()=>{throw Error('La linea contiene segmenti nulli, sovrapposti o incrociati.')}
const edgeOn=()=>{throw Error('Il profilo è di taglio. Ruota la vista con Orbita.')}
function unit(a){
  const n=length(a)
  if(!(n>EPS))invalid()
  return {x:a.x/n,y:a.y/n,z:(a.z??0)/n}
}

function basis(points,cam){
  const o=points[0],u=unit(diff(points[1],o))
  let v
  // Cerchiamo il vertice più distante dal primo asse, non necessariamente
  // il terzo. Un percorso aperto può iniziare con tratti collineari.
  for(const p of points){
    const r=diff(p,o),q=shift(r,u,-dot(r,u))
    if(!v||length(q)>length(v))v=q
  }
  if(length(v)<=EPS){
    // Un segmento isolato non individua un piano. A quota costante si
    // trasla in XY. Per una verticale si usa l'orizzontale dello schermo.
    v=Math.hypot(u.x,u.y)>EPS?{x:-u.y,y:u.x,z:0}:
      {x:Math.cos(cam.az||0),y:-Math.sin(cam.az||0),z:0}
  }
  v=unit(v)
  const world=p=>shift(shift(o,u,p.x),v,p.y)
  const local=points.map(p=>{
    const a=diff(p,o),q={x:dot(a,u),y:dot(a,v)}
    if(length(diff(world(q),p))>2*EPS)throw Error('Per la parallela scegli una linea su un unico piano.')
    return q
  })
  const project=p=>cam.project(p.x,p.y,p.z)
  const origin=project(o),x=diff(project(shift(o,u,1)),origin),y=diff(project(shift(o,v,1)),origin)
  const det=cross(x,y)
  if(!Number.isFinite(det)||Math.abs(det)<=EPS*Math.max(dot(x,x),dot(y,y),EPS))edgeOn()
  return {world,local,screen:points.map(project),orientation:Math.sign(det)}
}

function chooseSide(points,closed,p){
  let inside=false,best=Infinity,side=0
  for(let i=0;i<points.length-(closed?0:1);i++){
    const a=points[i],b=points[(i+1)%points.length]
    const x=b.x-a.x,y=b.y-a.y,n=Math.hypot(x,y)
    if(!(n>EPS))edgeOn()
    const dx=p.x-a.x,dy=p.y-a.y,k=Math.max(0,Math.min(1,(x*dx+y*dy)/(n*n)))
    const distance=Math.hypot(dx-k*x,dy-k*y),s=(x*dy-y*dx)/n
    if(distance<best-EPS||(Math.abs(distance-best)<=EPS&&Math.abs(s)>Math.abs(side))){
      best=distance;side=s
    }
    if(closed&&(a.y>p.y)!==(b.y>p.y)&&dx<x*dy/y)inside=!inside
  }
  if(best<EPS||(!closed&&Math.abs(side)<EPS))throw Error('Indica un punto sul lato desiderato, fuori dalla linea.')
  return closed?(inside?1:-1):Math.sign(side)
}

// Le estremità di una traccia aperta restano sul piano perpendicolare al
// rispettivo tratto. Nel raccordo si intersecano le due rette traslate.
function checkOpen(ps){
  for(let i=0;i+1<ps.length;i++){
    const a=ps[i],b=ps[i+1],u=diff(b,a)
    if(length(u)<EPS)invalid()
    for(let j=i+2;j+1<ps.length;j++){
      const c=ps[j],d=ps[j+1]
      if(Math.max(a.x,b.x)<Math.min(c.x,d.x)-EPS||Math.min(a.x,b.x)>Math.max(c.x,d.x)+EPS||
         Math.max(a.y,b.y)<Math.min(c.y,d.y)-EPS||Math.min(a.y,b.y)>Math.max(c.y,d.y)+EPS)continue
      const v=diff(d,c)
      if(cross(u,diff(c,a))*cross(u,diff(d,a))<=0&&cross(v,diff(a,c))*cross(v,diff(b,c))<=0)invalid()
    }
  }
}
function openOffset(ps){
  checkOpen(ps)
  const normals=ps.slice(1).map((p,i)=>{
    const u=unit(diff(p,ps[i]))
    return {x:-u.y,y:u.x}
  })
  const joins=ps.map((_,i)=>{
    const a=normals[i-1],b=normals[i]
    if(!a||!b)return a||b
    const scale=1+dot(a,b)
    if(scale<EPS)invalid()
    return {x:(a.x+b.x)/scale,y:(a.y+b.y)/scale}
  })
  return distance=>{
    const out=ps.map((p,i)=>shift(p,joins[i],distance))
    for(let i=1;i<ps.length;i++){
      if(dot(diff(out[i],out[i-1]),diff(ps[i],ps[i-1]))<=EPS*EPS)
        throw Error('La distanza annulla o inverte un segmento. Riducila.')
    }
    checkOpen(out)
    return out
  }
}

export function prepareParallel(item,cam){
  const kind=item?.kind,wall=kind==='wall',track=kind==='path'
  if(!wall&&!track&&!['solid','floor','face'].includes(kind))
    throw Error('Scegli una linea, un muro o un contorno.')
  const raw=wall?[item.a,item.b]:item.points
  if(!Array.isArray(raw)||raw.length<2||!raw.every(finite))invalid()
  const z=(item.z??0)+(kind==='solid'?item.h:0)
  const points=raw.map(p=>({x:p.x,y:p.y,z:track||kind==='face'?p.z??0:z}))
  const closed=!wall&&(!track||length(diff(points[0],points.at(-1)))<1e-6)
  if(closed&&track)points.pop()
  if(closed)planeArea(points)
  const {world,local,screen,orientation}=basis(points,cam)
  const open=closed?null:openOffset(local)
  // Una stessa distanza produce al massimo due profili, anche con molti
  // eventi del puntatore. Ogni anteprima riceve comunque identificativi nuovi.
  let last
  const cache=new Map()
  return (p,d)=>{
    if(!Number.isFinite(d)||d<EPS)throw Error('Inserisci una distanza positiva.')
    if(!finite(p))throw Error('Indica il lato della parallela.')
    const side=chooseSide(screen,closed,p)
    const hint=closed?(side>0?'Interno':'Esterno'):(side>0?'Destra':'Sinistra')
    if(last!==d){cache.clear();last=d}
    if(!cache.has(side)){
      const flat=closed?offset(local,d*side):open(d*side*orientation)
      const result=flat.map(world)
      if(result.some(q=>!finite(q)||Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))>200))
        throw Error('La parallela supera il limite di 200 m. Riduci la distanza.')
      if(closed)result.push(result[0])
      cache.set(side,result)
    }
    const result=cache.get(side)
    if(wall){
      const {x,y}=diff(result[0],item.a)
      return {item:transform(fresh([item]),{x,y})[0],hint}
    }
    const next=path(result)
    if(track)next.color=item.color
    return {item:next,hint}
  }
}
