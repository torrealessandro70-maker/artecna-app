import {closedLine,distance3,path} from './project.js'

// Formiamo il grafo soltanto al clic. Un incrocio in proiezione non basta:
// i punti sui due segmenti devono coincidere in tutte e tre le coordinate.
const eps=1e-6
const delta=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:(a.z??0)-(b.z??0)})
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x})
const lerp=(a,b,t)=>({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),z:(a.z??0)+t*((b.z??0)-(a.z??0))})
const clamp=v=>Math.max(0,Math.min(1,v))
function segment(a,b,source){
  const u=delta(b,a)
  return {a,b,u,source,min:Math.min(a.x,b.x),max:Math.max(a.x,b.x),cuts:[0,1],parts:[]}
}
function intersect(s,t){
  if(t.min>s.max+eps||s.min>t.max+eps||
    Math.max(s.a.y,s.b.y)+eps<Math.min(t.a.y,t.b.y)||Math.max(t.a.y,t.b.y)+eps<Math.min(s.a.y,s.b.y))return
  const n=cross(s.u,t.u),den=dot(n,n)
  if(den<=1e-22*dot(s.u,s.u)*dot(t.u,t.u)){
    for(const [side,other] of [[s,t],[t,s]])for(const p of [other.a,other.b]){
      const f=clamp(dot(delta(p,side.a),side.u)/dot(side.u,side.u))
      if(f>0&&f<1&&distance3(p,lerp(side.a,side.b,f))<eps)side.cuts.push(f)
    }
    return
  }
  const v=delta(t.a,s.a),f=clamp(dot(cross(v,t.u),n)/den),g=clamp(dot(cross(v,s.u),n)/den)
  if(distance3(lerp(s.a,s.b,f),lerp(t.a,t.b,g))>=eps)return
  s.cuts.push(f);t.cuts.push(g)
}
function vertexIndex(){
  const cells=new Map()
  return p=>{
    const [x,y,z]=[p.x,p.y,p.z??0].map(v=>Math.floor(v/eps))
    for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++)for(let k=z-1;k<=z+1;k++){
      const bucket=cells.get(i+','+j+','+k)
      if(bucket)for(const v of bucket)if(distance3(p,v.p)<eps)return v
    }
    const key=x+','+y+','+z
    if(!cells.has(key))cells.set(key,[])
    const v={p,edges:[]}
    cells.get(key).push(v)
    return v
  }
}
// Cerca un ritorno semplice senza percorrere di nuovo il lato appena
// tracciato. Se ci sono più alternative valide non scegliamo al posto dell'utente.
function loop(edge){
  const queue=[{node:edge.b,length:1}]
  let work=12000,solution
  for(let i=0;i<queue.length;i++){
    const current=queue[i]
    if(current.length>=256)continue
    for(const side of current.node.edges){
      if(--work<0)return null
      const next=side.a===current.node?side.b:side.a
      if(next===edge.a){
        if(current.length===1)return null
        const points=[edge.a.p],sides=[edge,side]
        for(let v=current;v;v=v.prev){
          points.push(v.node.p)
          if(v.side)sides.push(v.side)
        }
        let face
        try{face=closedLine(points)}catch{continue}
        if(solution)return null
        solution={face,sides}
      }else{
        let prev=current
        while(prev&&prev.node!==next)prev=prev.prev
        if(!prev)queue.push({prev:current,node:next,side,length:current.length+1})
      }
    }
  }
  return solution
}
function remaining(strokes,consumed){
  const rest=[],ids=[]
  for(const [source,segments] of strokes){
    if(source){
      if(!segments.some(s=>s.parts.some(e=>consumed.has(e))))continue
      ids.push(source.id)
    }
    let points=[]
    const flush=()=>{
      if(points.length>=2){
        const item={...source,...path(points)}
        if(source)item.color=source.color
        rest.push({source:source?.id??null,item})
      }
      points=[]
    }
    for(const s of segments){
      let continuing=false
      for(const e of s.parts){
        if(consumed.has(e)){flush();continuing=false;continue}
        if(!points.length)points.push(e.a.p)
        if(continuing)points.pop()
        points.push(e.b.p);continuing=true
      }
    }
    flush()
  }
  return {rest,ids}
}
export function strokeContour(paths,draft){
  if(draft.length<2)return null
  const strokes=new Map(),edges=[]
  for(const source of [...paths,null]){
    const points=source?source.points:draft,parts=[]
    for(let i=1;i<points.length;i++){
      if(edges.length>=5000)return null
      const s=segment(points[i-1],points[i],source)
      edges.push(s);parts.push(s)
    }
    strokes.set(source,parts)
  }
  const last=edges.pop()
  if(edges.length<2)return null
  for(const e of edges)intersect(e,last)
  if(last.cuts.length===2)return null
  edges.sort((a,b)=>a.min-b.min)
  let budget=500000,cuts=0
  for(let i=0;i<edges.length;i++){
    const s=edges[i]
    for(let j=i+1;j<edges.length&&edges[j].min<=s.max+eps;j++){
      if(--budget<0)return null
      intersect(s,edges[j])
    }
    if((cuts+=s.cuts.length)>40000)return null
  }
  const vertex=vertexIndex()
  for(const s of [...edges,last]){
    let a=vertex(s.a)
    for(const fraction of s.cuts.sort((a,b)=>a-b)){
      const b=vertex(lerp(s.a,s.b,fraction))
      if(a===b)continue
      const e={a,b}
      s.parts.push(e)
      if(s!==last){a.edges.push(e);b.edges.push(e)}
      a=b
    }
  }
  if(last.parts.length>256)return null
  for(const e of last.parts){
    if(!e.a.edges.length||!e.b.edges.length)continue
    const result=loop(e)
    if(result)return {face:result.face,...remaining(strokes,new Set(result.sides))}
  }
  return null
}

// Clic vicino a un vertice o a un tratto precedente. Il vincolo Orto
// si verifica nello spazio del modello, non con la sola distanza sullo schermo.
export function draftContact(draft,p,cam,project){
  let best=10,hit=null
  for(let i=0;i<draft.length-2;i++){
    const a=draft[i],s=cam.project(a.x,a.y,a.z),distance=Math.hypot(s.x-p.x,s.y-p.y)
    if(distance<best&&distance3(a,project(a))<eps){best=distance;hit=a}
  }
  if(hit)return hit
  for(let i=1;i<draft.length-1;i++){
    const a=draft[i-1],b=draft[i],s=cam.project(a.x,a.y,a.z),t=cam.project(b.x,b.y,b.z)
    const x=t.x-s.x,y=t.y-s.y,len=x*x+y*y
    if(len<1e-8)continue
    const u=((p.x-s.x)*x+(p.y-s.y)*y)/len
    if(u<=0||u>=1)continue
    const distance=Math.hypot(s.x+x*u-p.x,s.y+y*u-p.y)
    if(distance>=best)continue
    const q=lerp(a,b,u),target=project(q)
    const v=delta(b,a),f=dot(delta(target,a),v)/dot(v,v)
    if(f>=0&&f<=1&&distance3(target,lerp(a,b,f))<eps){
      best=distance;hit=target
    }
  }
  return hit
}
