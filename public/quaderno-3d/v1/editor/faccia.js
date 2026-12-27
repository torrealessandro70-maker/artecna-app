// Coordinate di lavoro metriche per una faccia del modello ortografico.
import { asMesh, boolean, convexParts, faceNormal } from './kernel.js'

const EPS=1e-7
const point=(x,y,z)=>({x,y,z})
const minus=(p,q)=>point(p.x-q.x,p.y-q.y,p.z-q.z)
const dot=(p,q)=>p.x*q.x+p.y*q.y+p.z*q.z
const cross=(p,q)=>point(p.y*q.z-p.z*q.y,p.z*q.x-p.x*q.z,p.x*q.y-p.y*q.x)
const cross2=(p,q)=>p.x*q.y-p.y*q.x
const unit=p=>{
  const l=Math.hypot(p.x,p.y,p.z)
  if(!(l>EPS))throw Error('Lo spigolo selezionato ha lunghezza nulla.')
  return point(p.x/l,p.y/l,p.z/l)
}
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)
const pair=(x,y)=>({x,y})
const vector=(a,b)=>pair(b.x-a.x,b.y-a.y)
const edge=(ps,i)=>ps[(i+1)%ps.length]

function inside(p,ps){
  let odd=false
  for(let i=0;i<ps.length;i++){
    const a=ps[i],b=edge(ps,i),u=vector(a,b),v=vector(a,p)
    if(Math.abs(cross2(u,v))<=EPS*Math.hypot(u.x,u.y)&&
      v.x*(p.x-b.x)+v.y*(p.y-b.y)<=EPS*EPS)return true
    if((a.y>p.y)!==(b.y>p.y)&&p.x<a.x+u.x*(p.y-a.y)/u.y)odd=!odd
  }
  return odd
}

// Anche con quattro angoli interni, un lato può attraversare una rientranza.
// Controlliamo gli intervalli fra le intersezioni, inclusi i vertici coincidenti.
function fits(profile,face){
  if(!profile.every(p=>inside(p,face)))return false
  for(let i=0;i<profile.length;i++){
    const a=profile[i],u=vector(a,edge(profile,i)),cuts=[0,1]
    for(let j=0;j<face.length;j++){
      const b=face[j],v=vector(b,edge(face,j)),w=vector(a,b),det=cross2(u,v)
      if(Math.abs(det)<EPS*EPS)continue
      const t=cross2(w,v)/det,s=cross2(w,u)/det
      if(t>0&&t<1&&s>=-EPS&&s<=1+EPS)cuts.push(t)
    }
    cuts.sort((a,b)=>a-b)
    for(let j=1;j<cuts.length;j++){
      const t=(cuts[j-1]+cuts[j])*.5
      if(!inside(pair(a.x+u.x*t,a.y+u.y*t),face))return false
    }
  }
  return true
}

export function pianoFaccia(item,index,cam){
  if(!Number.isInteger(index)||index<0||!cam||typeof cam.project!=='function')
    throw Error('Seleziona una faccia visibile del solido.')
  if(item?.kind==='face'||item?.kind==='solid'&&!item.h)throw Error('Dai prima uno spessore alla faccia con Spingi/Tira.')
  const base=asMesh(item),ids=base.faces[index]
  if(!ids)throw Error('La faccia selezionata non esiste più.')
  const loop=ids.map(i=>base.vertices[i])
  convexParts(loop) // Rifiuta contorni non planari prima di creare il piano.
  const origin=loop[0],n=faceNormal(loop)
  const u=unit(Math.hypot(n.x,n.y)>EPS?point(-n.y,n.x,0):minus(loop[1],origin))
  const v=unit(cross(n,u))
  const toFace=p=>pair(dot(minus(p,origin),u),dot(minus(p,origin),v))
  const face=loop.map(toFace)
  function world(p){
    if(!finite(p))throw Error('Indica un punto sul piano della faccia.')
    return point(origin.x+p.x*u.x+p.y*v.x,origin.y+p.x*u.y+p.y*v.y,origin.z+p.x*u.z+p.y*v.z)
  }

  // La matrice dei due versori proiettati incorpora anche zoom e panoramica.
  const project=p=>cam.project(p.x,p.y,p.z)
  const o=project(origin),x=vector(o,project(world(pair(1,0)))),y=vector(o,project(world(pair(0,1))))
  const det=cross2(x,y)
  if(!Number.isFinite(det)||det<=EPS*Math.max(x.x*x.x+x.y*x.y,y.x*y.x+y.y*y.y,EPS))
    throw Error('La faccia è di taglio o nascosta. Ruota la vista con Orbita.')
  function local(p){
    if(!finite(p))throw Error('Tocca un punto della faccia.')
    const d=vector(o,p)
    return pair(cross2(d,y)/det,cross2(x,d)/det)
  }

  function estrudi(a,b,d,curvo=false){
    if(!finite(a)||!finite(b)||Math.min(Math.abs(a.x-b.x),Math.abs(a.y-b.y))<EPS)
      throw Error('Indica due angoli opposti con larghezza e altezza maggiori di zero.')
    if(!Number.isFinite(d)||Math.abs(d)<EPS)throw Error('Indica uno spessore positivo o una profondità negativa.')
    let profile
    if(curvo){
      const r=Math.min(Math.abs(a.x-b.x),Math.abs(a.y-b.y))/2
      const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2
      profile=Array.from({length:48},(_,k)=>{
        const t=k*Math.PI/24
        return pair(cx+Math.cos(t)*r,cy+Math.sin(t)*r)
      })
    }else profile=[a,pair(b.x,a.y),b,pair(a.x,b.y)]
    if(!fits(profile,face))throw Error('Il profilo esce dalla faccia. Riducilo o spostalo verso l’interno.')
    const tool=asMesh({kind:'solid',points:profile,h:Math.abs(d),z:Math.min(d,0)})
    tool.vertices=tool.vertices.map(p=>{
      const q=world(p)
      return point(q.x+p.z*n.x,q.y+p.z*n.y,q.z+p.z*n.z)
    })
    return boolean(base,tool,d>0?'union':'subtract')
  }
  return {local,world,estrudi}
}
