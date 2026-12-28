import {planeArea,faceNormal} from './kernel.js'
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
// Per un clic prolunghiamo solo estremità libere
// fino al vero incrocio 3D. Così anche due tratti Orto rimangono in asse.
function canReach(s,f){
  if(f>=0&&f<=1)return true
  const gap=f<0?s.before:s.after
  return gap&&Math.abs(f-clamp(f))*Math.sqrt(dot(s.u,s.u))<=gap
}
function cut(s,f){
  if(f<0)s.start=Math.max(s.start??-Infinity,f)
  else if(f>1)s.end=Math.min(s.end??Infinity,f)
  else s.cuts.push(f)
}
function intersect(s,t,gap){
  const margin=eps+2*gap
  if(t.min>s.max+margin||s.min>t.max+margin||
    Math.max(s.a.y,s.b.y)+margin<Math.min(t.a.y,t.b.y)||Math.max(t.a.y,t.b.y)+margin<Math.min(s.a.y,s.b.y))return
  const n=cross(s.u,t.u),den=dot(n,n)
  if(den<=1e-22*dot(s.u,s.u)*dot(t.u,t.u)){
    for(const [side,other] of [[s,t],[t,s]])for(const p of [other.a,other.b]){
      const f=clamp(dot(delta(p,side.a),side.u)/dot(side.u,side.u))
      if(distance3(p,lerp(side.a,side.b,f))<eps)side.cuts.push(f)
    }
    return
  }
  const v=delta(t.a,s.a),f=dot(cross(v,t.u),n)/den,g=dot(cross(v,s.u),n)/den
  if(distance3(lerp(s.a,s.b,clamp(f)),lerp(t.a,t.b,clamp(g)))<eps){
    s.cuts.push(clamp(f));t.cuts.push(clamp(g))
  }else if(gap&&canReach(s,f)&&canReach(t,g)&&distance3(lerp(s.a,s.b,f),lerp(t.a,t.b,g))<eps){
    cut(s,f);cut(t,g)
  }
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
const other=(edge,v)=>edge.a===v?edge.b:edge.a
// I bordi delle facce piane partecipano al grafo, ma non vengono
// consumati come linee. Un solido estruso rimane sempre indipendente.
export const flatFace=i=>i.kind==='face'||i.kind==='solid'&&i.h===0
const vertices=i=>i.kind==='face'?i.points:i.points.map(p=>({...p,z:i.z??0}))

// Per ogni piano che contiene il nuovo lato seguiamo il vano alla sua
// sinistra, poi quello alla destra. A una T prendiamo il primo spigolo
// in senso orario rispetto al ritorno. Scartiamo il giro esterno (area
// orientata negativa) e i rami ciechi percorsi in entrambi i versi.
function cell(start,first,normal,budget){
  const ring=[]
  let from=start,edge=first
  do{
    const to=other(edge,from),back=delta(from.p,to.p)
    if(ring.at(-1)?.edge===edge)ring.pop()
    else ring.push({from,edge})
    let next=edge,best=Infinity
    for(const side of to.edges){
      if(--budget.left<0)return null
      if(side===edge)continue
      const p=other(side,to).p
      if(Math.abs(dot(normal,delta(p,start.p)))>=eps)continue
      const out=delta(p,to.p)
      let turn=Math.atan2(dot(normal,cross(out,back)),dot(out,back))
      if(turn<0)turn+=2*Math.PI
      if(turn<best){next=side;best=turn}
    }
    from=to;edge=next
  }while(from!==start||edge!==first)
  if(ring.length<3||ring.length>256||ring[0].edge!==first)return null
  let area=0
  for(const {from,edge} of ring){
    area+=dot(normal,cross(delta(from.p,start.p),delta(other(edge,from).p,start.p)))/2
  }
  if(area<=0)return null
  const points=ring.map(r=>r.from.p)
  try{return {item:closedLine(points),area,sides:ring.map(r=>r.edge)}}
  catch{return null}
}

function inside(points,p,n){
  if(points.some(q=>Math.abs(dot(n,delta(q,p)))>=eps))return false
  // Proiezione sulla coppia di assi meno deformata, anche in verticale.
  const [x,y]=['x','y','z'].sort((a,b)=>Math.abs(n[a])-Math.abs(n[b]))
  let inRing=false,a=points.at(-1)
  for(const b of points){
    if((a[y]>p[y])!==(b[y]>p[y])&&p[x]<a[x]+(p[y]-a[y])*(b[x]-a[x])/(b[y]-a[y]))inRing=!inRing
    a=b
  }
  return inRing
}

function rooms(edge,bases,budget){
  const u=delta(edge.b.p,edge.a.p),normals=[]
  // Se si colma il vuoto a metà di un lato il piano è determinato
  // dal primo angolo, anche a più segmenti dal tratto nuovo.
  const aligned=new Set([edge.a,edge.b])
  for(const v of aligned)for(const side of v.edges){
    if(--budget.left<0)return null
    const w=other(side,v),n=cross(u,delta(w.p,v.p)),h=Math.hypot(n.x,n.y,n.z)
    if(h<1e-14){aligned.add(w);continue}
    const unit={x:n.x/h,y:n.y/h,z:n.z/h}
    if(normals.every(a=>Math.abs(dot(a,unit))<1-1e-12))normals.push(unit)
    if(normals.length>16)return null
  }
  const mid=lerp(edge.a.p,edge.b.p,.5)
  let result=null
  for(const n of normals){
    const cells=[cell(edge.a,edge,n,budget),cell(edge.b,edge,n,budget)].filter(Boolean)
    if(!cells.length)continue
    // Se lo stesso tratto chiude su piani diversi la scelta è ambigua.
    if(result)return null
    const owners=bases.filter(b=>inside(b.points,mid,n))
    if(owners.length>1)return null
    const owner=owners[0]
    if(owner){
      if(cells.length!==2)return null
      const reverse=dot(faceNormal(owner.points),n)<0
      for(const {item} of cells){
        if(reverse)item.points.reverse()
        for(const k of ['color','material','label','display','hidden']){
          if(k in owner.face)item[k]=owner.face[k]
        }
        if(owner.face.finish)item.finish={...owner.face.finish}
      }
    }
    result=cells.map(c=>({...c,owner}))
  }
  return result
}
function remaining(strokes,consumed,gap){
  const rest=[],ids=[]
  for(const [source,segments] of strokes){
    if(source){
      if(!segments.some(s=>s.parts.some(e=>consumed.has(e.side))))continue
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
        // In vista obliqua due clic Orto possono lasciare un residuo
        // più corto del tratto minimo disegnabile. Vale solo per una punta libera
        // del lato recuperato per prossimità, mai per una misura digitata.
        const tip=gap&&s.parts.length>1&&(e.a.edges.length===1||e.b.edges.length===1)&&
          distance3(e.a.p,e.b.p)<Math.min(.005,gap/4)&&s.parts.some(p=>consumed.has(p.side))
        if(consumed.has(e.side)||!source&&e.side.border||tip){flush();continuing=false;continue}
        if(!points.length)points.push(e.a.p)
        if(continuing)points.pop()
        points.push(e.b.p);continuing=true
      }
    }
    flush()
  }
  return {rest,ids}
}
export function strokeContour(paths,draft,faces=[],gap=0){
  if(draft.length<2)return null
  const strokes=new Map(),edges=[]
  for(const source of [...paths,null]){
    const points=source?source.points:draft,parts=[]
    for(let i=1;i<points.length;i++){
      if(edges.length>=5000)return null
      const s=segment(points[i-1],points[i],source)
      edges.push(s);parts.push(s)
    }
    if(gap&&parts.length){
      const tolerance=source?gap/4:gap
      parts[0].before=tolerance
      parts.at(-1).after=tolerance
    }
    strokes.set(source,parts)
  }
  const last=edges.pop()
  const bases=faces.filter(flatFace).map(face=>({face,points:vertices(face)}))
  for(const {points} of bases){
    if(edges.length+points.length>5000)return null
    for(let i=0;i<points.length;i++){
      const s=segment(points[i],points[(i+1)%points.length])
      s.border=true
      edges.push(s)
    }
  }
  if(edges.length<2)return null
  for(const e of edges)intersect(e,last,gap)
  // Evita di costruire tutta la rete quando il solo contatto è il
  // punto da cui parte il segmento appena disegnato.
  const contacts=last.cuts.slice(2)
  if(last.start)contacts.push(last.start)
  if(last.end)contacts.push(last.end)
  if(!contacts.some(t=>t!==contacts[0]))return null
  edges.sort((a,b)=>a.min-b.min)
  let budget=500000,cuts=0
  for(let i=0;i<edges.length;i++){
    const s=edges[i]
    for(let j=i+1;j<edges.length&&edges[j].min<=s.max+eps+2*gap;j++){
      if(--budget<0)return null
      intersect(s,edges[j],gap)
    }
    if((cuts+=s.cuts.length)>40000)return null
  }
  const vertex=vertexIndex()
  let serial=0
  for(const s of [...edges,last]){
    if(s.start&&!s.cuts.includes(0,2))s.cuts[0]=s.start
    if(s.end&&!s.cuts.includes(1,2))s.cuts[1]=s.end
    let a=vertex(lerp(s.a,s.b,s.cuts[0]))
    for(const fraction of s.cuts.sort((a,b)=>a-b)){
      const b=vertex(lerp(s.a,s.b,fraction))
      if(a===b)continue
      // Due contorni possono avere lo stesso bordo percorso in versi opposti.
      let side=a.edges.find(e=>other(e,a)===b)
      if(!side){
        side={a,b,fresh:s===last,index:serial++}
        a.edges.push(side);b.edges.push(side)
      }
      if(s.border)side.border=true
      if(s.source)(side.paths??=[]).push(s.source.id)
      s.parts.push({a,b,side})
      a=b
    }
  }
  if(last.parts.length>256)return null
  const consumed=new Set(),created=[],totals=new Map(),seen=new Set(),work={left:60000}
  for(const {side} of last.parts){
    if(!side.fresh||side.a.edges.length<2||side.b.edges.length<2)continue
    const found=rooms(side,bases,work)
    if(work.left<0)return null
    if(!found)continue
    for(const {sides,owner,item,area} of found){
      // In una T la stessa stanza può toccare due porzioni del tratto
      // nuovo. Contiamola una volta e controlliamo l'intera suddivisione.
      const key=sides.map(e=>e.index).sort((a,b)=>a-b).join(',')
      if(seen.has(key))continue
      seen.add(key)
      const source=owner?.face.id??null
      if(owner){
        if(!totals.has(owner))item.id=source
        totals.set(owner,(totals.get(owner)||0)+area)
      }
      created.push({source,item,paths:[...new Set(sides.flatMap(e=>e.paths||[]))]})
      for(const e of sides)consumed.add(e)
    }
  }
  for(const [owner,total] of totals){
    const area=planeArea(owner.points)
    if(Math.abs(area-total)>eps*Math.max(1,area))return null
  }
  return created.length?{face:created[0].item,created,...remaining(strokes,consumed,gap)}:null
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
