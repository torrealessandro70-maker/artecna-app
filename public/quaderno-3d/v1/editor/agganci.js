import {geometry} from './render.js'

// Le tolleranze sono in pixel CSS. Lo stesso punto della faccia deve restare
// agganciabile a qualsiasi zoom, anche su uno spigolo verticale o inclinato.
const radius=10, tile=96, epsilon=1e-7
const cell=x=>Math.floor(x/tile)
const squared=(p,q)=>(p.x-q.x)**2+(p.y-q.y)**2
const measure=(p,a,b)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
const xyz=p=>({x:p.x,y:p.y,z:p.z??0})
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:(a.z??0)+((b.z??0)-(a.z??0))*t})

// Coordinate affini su una faccia ortografica. Il test di appartenenza usa
// tutto il contorno, anche se la superficie è concava.
function plane(screen){
  const a=screen[0]
  let b=a,c=a,det=0
  for(const p of screen)if(squared(a,p)>squared(a,b))b=p
  for(const p of screen){
    const d=measure(p,a,b)
    if(Math.abs(d)>Math.abs(det)){c=p;det=d}
  }
  return Math.abs(det)<epsilon?null:{a,b,c,det}
}

function faceHit(face,p){
  const {minX,maxX,minY,maxY,screen,basis}=face
  if(!basis||p.x<minX-epsilon||p.x>maxX+epsilon||p.y<minY-epsilon||p.y>maxY+epsilon)return null
  let inside=false,prev=screen.at(-1)
  for(const q of screen){
    if(Math.abs(measure(p,prev,q))<=epsilon&&
      (p.x-q.x)*(p.x-prev.x)+(p.y-q.y)*(p.y-prev.y)<=epsilon){inside=true;break}
    if((q.y>p.y)!==(prev.y>p.y)&&p.x<(prev.x-q.x)*(p.y-q.y)/(prev.y-q.y)+q.x)inside=!inside
    prev=q
  }
  if(!inside)return null
  const {a,b,c,det}=basis
  const u=measure(p,c,a)/det,v=measure(p,a,b)/det
  const value=(x,y,z)=>x+u*(y-x)+v*(z-x)
  const A=a.world,B=b.world,C=c.world
  return {x:value(A.x,B.x,C.x),y:value(A.y,B.y,C.y),z:value(A.z,B.z,C.z),d:value(a.d,b.d,c.d)}
}

// Lo studio sostituisce gli oggetti modificati. Si riutilizza la proiezione
// finché non cambiano oggetti visibili, taglio o inquadratura.
let last
function projection(cam,scene,cut,section){
  const o=cam.project(0,0,0)
  const view=[cam.plan,cam.az,cam.el,cam.unit,o.x,o.y,o.d,cut,section]
  const {items}=scene
  if(last&&view.every((v,i)=>v===last.view[i])&&items.length===last.items.length&&
    items.every((v,i)=>v===last.items[i]))return last

  const cells=new Map(),large=[],owners=new Map(),floorIds=new Set()
  const at=(x,y)=>x+','+y
  const project=p=>({...cam.project(p.x,p.y,p.z??0),world:p})
  function index(id,faceIndex,screen,path=false){
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,depth=-Infinity
    for(const q of screen){
      minX=Math.min(minX,q.x);maxX=Math.max(maxX,q.x)
      minY=Math.min(minY,q.y);maxY=Math.max(maxY,q.y);depth=Math.max(depth,q.d)
    }
    const entry={id,owner:owners.get(id),floor:floorIds.has(id),faceIndex,screen,path,minX,maxX,minY,maxY,depth,basis:path?null:plane(screen)}
    const x0=cell(minX-radius),y0=cell(minY-radius),x1=cell(maxX+radius),y1=cell(maxY+radius)
    if((x1-x0+1)*(y1-y0+1)>24){large.push(entry);return}
    for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
      const key=at(x,y)
      if(!cells.has(key))cells.set(key,[])
      cells.get(key).push(entry)
    }
  }
  for(const i of items){
    if(i.kind==='floor')floorIds.add(i.id)
    for(const opening of i.openings||[])owners.set(opening.id,i.id)
    if(i.kind==='path'){
      const ps=i.points.map(project)
      for(let j=1;j<ps.length;j++)index(i.id,null,[ps[j-1],ps[j]],true)
    }
  }
  const {floors,faces}=geometry(cam,scene,{cut,section})
  for(const group of [floors,faces])for(const f of group)index(f.id,f.faceIndex,f.v.map(project))
  last={items:items.slice(),view,near:p=>large.concat(cells.get(at(cell(p.x),cell(p.y)))||[])}
  return last
}

export function targetAt(p,cam,scene,{exclude=[],only=[],faces=true,cut=false,section=null}={}){
  const skip=new Set(exclude),include=new Set(only)
  const near=projection(cam,scene,cut,section).near(p).filter(f=>
    !skip.has(f.id)&&!skip.has(f.owner)&&(!include.size||include.has(f.id)||include.has(f.owner))&&
    p.x>=f.minX-radius&&p.x<=f.maxX+radius&&p.y>=f.minY-radius&&p.y<=f.maxY+radius)
  const targets=[]
  let surface=null
  function candidate(f,a,b,t,rank,tol,hint){
    const point={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}
    const distance=squared(p,point)
    if(distance>tol*tol)return
    targets.push({f,point,distance,d:a.d+(b.d-a.d)*t,rank,hint,world:t===0?xyz(a.world):mix(a.world,b.world,t)})
  }
  for(const f of near){
    if(faces&&f.basis&&(!surface||f.depth>=surface.d)){
      const hit=faceHit(f,p)
      if(hit&&(!surface||hit.d>surface.d||hit.d===surface.d&&(!f.floor||surface.f.floor)))surface={...hit,f}
    }
    const {screen}=f
    for(let i=0;i<screen.length;i++){
      const a=screen[i],b=screen[(i+1)%screen.length]
      candidate(f,a,a,0,0,radius,'Vertice')
      // I tagli interni della triangolazione non sono spigoli del modello.
      if(f.path?i>0:a.world.edge===false)continue
      const len=squared(a,b)
      if(len<epsilon)continue
      candidate(f,a,b,.5,1,8,'Punto medio')
      const t=((p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y))/len
      if(t>0&&t<1)candidate(f,a,b,t,2,7,'Spigolo')
    }
  }
  // Un vertice del solido prevale sull'angolo del pavimento sottostante.
  targets.sort((a,b)=>a.rank-b.rank||a.f.floor-b.f.floor||a.distance-b.distance||b.d-a.d)
  for(const t of targets){
    // Anche con faces:false le superfici occultano gli agganci retrostanti.
    // La profondità si verifica nel punto candidato, che può distare fino a 10 px dal cursore.
    const hidden=near.some(f=>f.basis&&f.depth>t.d+epsilon&&faceHit(f,t.point)?.d>t.d+epsilon)
    if(!hidden)return {...t.world,hint:t.hint,id:t.f.id,faceIndex:t.f.faceIndex}
  }
  return surface?{...xyz(surface),hint:'Faccia',id:surface.f.id,faceIndex:surface.f.faceIndex}:null
}

// Il muro poggia sul piano XY. Manteniamo il punto 3D separato per mostrare
// l'aggancio esattamente sullo spigolo che l'utente ha indicato.
export function wallTarget(p,cam,scene,opts,withId=false){
  const hit=targetAt(p,cam,scene,{...opts,faces:false})
  if(!hit)return null
  const pos={x:hit.x,y:hit.y,hint:hit.hint}
  if(withId)pos.id=hit.id
  if(!cam.plan&&Math.abs(hit.z)>epsilon)pos.raised=xyz(hit)
  return pos
}

// Un vertice del modello resta riconoscibile anche se l'angolo del riquadro
// di ingombro cade nel vuoto, per esempio per un gruppo ruotato.
export function basePoint(items){
  let base=null
  function add(p){
    if(!base||p.z<base.z||p.z===base.z&&(p.x<base.x||p.x===base.x&&p.y<base.y))base=p
  }
  const walls=[]
  for(const i of items){
    if(i.kind==='wall'){walls.push(i);continue}
    const z=(i.z??0)-(i.kind==='floor'?i.h:0)
    for(const p of i.vertices||i.points||[])add({x:p.x,y:p.y,z:p.z??z})
  }
  if(walls.length){
    // Anche un muro interamente sotto lo zero ha un punto di presa.
    // Per ottenere l'impronta con i raccordi basta alzare la sommità
    // delle copie usate qui, senza spostarne né la base né gli spigoli.
    const items=walls.map(w=>w.z+w.h<=0?{...w,h:1-w.z}:w)
    const {shadows}=geometry({plan:true,az:0,el:Math.PI/2},{items},{})
    for(const {v} of shadows)for(const p of v)add(xyz(p))
  }
  return base||{x:0,y:0,z:0}
}
