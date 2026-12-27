import {asMesh,meshStats,planeArea} from './kernel.js'

// La tolleranza serve soltanto a riunire superfici che il motore 3D
// ha suddiviso in pezzi. Non rettificare un profilo per farlo entrare.
const eps=1e-7
const near=(x,y)=>Math.abs(x-y)<=eps
// Le soglie 4 cm, 10 cm e 80 cm del muro usano confronti esatti.
// Evita che i residui numerici di una rotazione le facciano superare.
const metric=v=>Math.round(v*1e10)/1e10
const same=(a,b)=>near(a.x,b.x)&&near(a.y,b.y)
const length=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y)
const xy=p=>({x:p.x,y:p.y})
function requireShape(ok,message='Il corpo ha fori, scavi o profili diversi alle due estremità.'){
  if(!ok)throw Error(message)
}
const area=ps=>ps.reduce((s,p,i)=>{
  const q=ps[(i+1)%ps.length]
  return s+p.x*q.y-q.x*p.y
},0)/2
function simplify(points){
  const ring=points.filter((b,i)=>{
    const a=points[(i+points.length-1)%points.length],c=points[(i+1)%points.length]
    const x=b.x-a.x,y=b.y-a.y,u=c.x-b.x,v=c.y-b.y
    return x*u+y*v<0||Math.abs(x*v-y*u)>eps*Math.hypot(x+u,y+v)
  })
  planeArea(ring.map(p=>({...p,z:0})))
  return ring
}
function checked(item){
  requireShape(item?.kind==='mesh','Seleziona un corpo 3D.')
  const m=asMesh(item)
  for(const f of m.faces)planeArea(f.map(i=>m.vertices[i]))
  return m
}
const range=(ps,k)=>{
  const values=ps.map(p=>p[k])
  return [Math.min(...values),Math.max(...values)]
}

// Sui due estremi annulliamo gli spigoli interni condivisi. Restano
// contorni orientati, inclusi quelli di eventuali aperture passanti.
function cap(m,z,sign){
  const edges=new Map()
  for(const f of m.faces){
    const ps=f.map(i=>m.vertices[i])
    if(!ps.every(p=>near(p.z,z)))continue
    requireShape(sign*area(ps)>0)
    for(let i=0;i<f.length;i++){
      const a=f[i],b=f[(i+1)%f.length]
      if(!edges.delete(b+':'+a))edges.set(a+':'+b,[a,b])
    }
  }
  const next=new Map(edges.values()),rings=[]
  requireShape(next.size===edges.size&&next.size>0)
  while(next.size){
    const first=next.keys().next().value,ring=[]
    let cursor=first
    do{
      requireShape(next.has(cursor))
      ring.push(xy(m.vertices[cursor]))
      const b=next.get(cursor)
      next.delete(cursor)
      cursor=b
    }while(cursor!==first)
    rings.push(simplify(sign>0?ring:ring.reverse()))
  }
  return rings
}
function sameRing(a,b){
  if(a.length!==b.length)return false
  const k=b.findIndex(p=>same(a[0],p))
  return k>=0&&a.every((p,i)=>same(p,b[(i+k)%b.length]))
}
function extrusion(m){
  const [z,top]=range(m.vertices,'z'),h=top-z
  requireShape(h>eps)
  const front=cap(m,top,1),back=cap(m,z,-1)
  requireShape(front.length===back.length&&front.length<=31)
  const outside=front.filter(r=>area(r)>0)
  requireShape(outside.length===1,'Il corpo deve avere un solo contorno esterno.')
  let surface=0,perimeter=0
  for(const ring of front){
    const k=back.findIndex(other=>sameRing(ring,other))
    requireShape(k!==-1)
    back.splice(k,1)
    surface+=area(ring)
    for(let i=0;i<ring.length;i++)perimeter+=length(ring[i],ring[(i+1)%ring.length])
  }
  // Anche una nicchia che non cambia i due contorni lascia almeno una
  // faccia interna trasversale. Verifichiamo inoltre superficie e volume.
  for(const f of m.faces){
    const points=f.map(i=>m.vertices[i])
    if(points.every(p=>near(p.z,z))||points.every(p=>near(p.z,top)))continue
    const a=points[0],b=points.find(p=>length(p,a)>eps)
    requireShape(b&&points.every(p=>Math.abs((b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x))<=eps*length(a,b)))
  }
  const stats=meshStats(m)
  requireShape(near(stats.volume,surface*h)&&near(stats.area,2*surface+h*perimeter))
  return {points:outside[0],holes:front.filter(r=>r!==outside[0]),z,h}
}
export function prismaMuro(item){
  const {points,holes,z,h}=extrusion(checked(item))
  requireShape(!holes.length,'La pianta del corpo presenta contorni interni.')
  return {points,z,h}
}

export function pareteVerticale(item){
  const message='Scegli una faccia rettangolare verticale con base orizzontale.'
  requireShape(item?.kind==='face',message)
  const ps=item.points
  planeArea(ps)
  const [z,top]=range(ps,'z'),h=top-z
  const i=ps.findIndex((p,j)=>near(p.z,z)&&near(ps[(j+1)%ps.length].z,z))
  requireShape(h>eps&&i>=0,message)
  const start=ps[i],end=ps[(i+1)%ps.length],l=length(start,end)
  requireShape(l>eps,message)
  const c=(end.x-start.x)/l,s=(end.y-start.y)/l
  const ring=simplify(ps.map(p=>{
    const x=p.x-start.x,y=p.y-start.y
    requireShape(near(x*s,y*c),message)
    return {x:x*c+y*s,y:p.z-z}
  }))
  const [left,right]=range(ring,'x')
  requireShape(ring.length===4&&near(Math.abs(area(ring)),(right-left)*h)&&ring.every(p=>
    (near(p.x,left)||near(p.x,right))&&(near(p.y,0)||near(p.y,h))),message)
  const at=d=>({x:start.x+d*c,y:start.y+d*s})
  return {a:at(left),b:at(right),h,z}
}

// Il prospetto di un muro rettilineo presenta un unico contorno esterno.
// Una porta interrompe il bordo inferiore. Le finestre sono anelli interni.
function openingsOf(outer,holes,L,h){
  const message='Sono riconoscibili solo vani rettangolari passanti con architrave e spalle laterali.'
  const start=outer.findIndex(p=>same(p,{x:0,y:0}))
  requireShape(start>=0&&outer.length%4===0,message)
  const ring=outer.slice(start).concat(outer.slice(0,start))
  requireShape(same(ring.at(-3),{x:L,y:0})&&same(ring.at(-2),{x:L,y:h})&&same(ring.at(-1),{x:0,y:h}),message)
  const openings=[]
  function append(kind,x0,x1,sill,top){
    const w=metric(x1-x0),height=metric(top-sill)
    requireShape(x0>eps&&x1<L-eps&&w>=.1&&height>=.1&&top<h-eps,message)
    openings.push({kind,at:(x0+x1)/2,w,sill:metric(sill),h:height})
  }
  for(let i=1;i<ring.length-3;i+=4){
    const [a,b,c,d]=ring.slice(i,i+4)
    requireShape(near(a.y,0)&&near(d.y,0)&&near(a.x,b.x)&&near(c.x,d.x)&&near(b.y,c.y),message)
    append('door',a.x,d.x,0,b.y)
  }
  for(const hole of holes){
    const [x0,x1]=range(hole,'x'),[sill,top]=range(hole,'y')
    requireShape(hole.length===4&&sill>eps&&near(-area(hole),(x1-x0)*(top-sill))&&hole.every(p=>
      (near(p.x,x0)||near(p.x,x1))&&(near(p.y,sill)||near(p.y,top))),message)
    append('window',x0,x1,sill,top)
  }
  openings.sort((a,b)=>a.at-b.at)
  requireShape(openings.length&&openings.length<=30&&openings.every((o,i)=>!i||
    o.at-openings[i-1].at>(o.w+openings[i-1].w)/2+eps),message)
  return openings
}
export function muroConVani(item){
  const m=checked(item),[z,top]=range(m.vertices,'z'),h=top-z
  const lids=cap(m,top,1)
  requireShape(lids.length===1&&lids[0].length===4)
  const lid=lids[0],i=length(lid[0],lid[1])>=length(lid[1],lid[2])?0:1
  const p=lid[i],q=lid[i+1],len=length(p,q)
  let c=(q.x-p.x)/len,s=(q.y-p.y)/len
  if(c< -eps||near(c,0)&&s<0){c=-c;s=-s}
  // Base ortonormale destrorsa: sviluppo, quota sul muro, profondità.
  const vertices=m.vertices.map(v=>({x:v.x*c+v.y*s,y:v.z-z,z:v.x*s-v.y*c}))
  const [left,right]=range(vertices,'x'),L=right-left
  for(const v of vertices)v.x-=left
  const {points,holes,z:back,h:t}=extrusion({...m,vertices})
  requireShape(metric(t)>=.04&&metric(t)<=.8&&L>t+eps&&near(area(lid),L*t))
  const center=back+t/2
  const at=x=>({x:x*c+center*s,y:x*s-center*c})
  return {a:at(left),b:at(right),t:metric(t),z,h,openings:openingsOf(points,holes,L,h)}
}
