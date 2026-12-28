// Distances in metres. Loops use the right-hand rule with outward normals.
// A boundary consists of planar polygons, including any holes as separate patches.
import { ShapeUtils, Vector2 } from '../vendor/three.triangulation.min.js'
import { id } from './geometry.js'

const E=1e-7, limit=2048
const V=(x,y,z=0)=>({x,y,z})
const add=(a,b)=>V(a.x+b.x,a.y+b.y,a.z+b.z)
const sub=(a,b)=>V(a.x-b.x,a.y-b.y,a.z-b.z)
const mul=(a,s)=>V(a.x*s,a.y*s,a.z*s)
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
const cross=(a,b)=>V(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x)
const length=a=>Math.hypot(a.x,a.y,a.z)
const unit=a=>mul(a,1/length(a))
const xy=p=>({x:p.x,y:p.y})
const near=(a,b)=>length(sub(a,b))<E
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)
const cross2=(a,b)=>a.x*b.y-a.y*b.x
const left=a=>V(-a.y,a.x)
const signed=ps=>ps.reduce((s,p,i)=>s+cross2(p,ps[(i+1)%ps.length]),0)/2
const orientation=(a,b,c)=>cross2(sub(b,a),sub(c,a))
const err=message=>{throw new Error(message)}
const tooComplex=()=>err('Geometria troppo complessa. Riduci il numero di segmenti o dividi il lavoro.')
const invalid=()=>err('Il risultato non è un solido chiuso. Evita contatti solo su spigoli e vertici.')
const empty=()=>err('Il risultato è vuoto. Controlla la posizione e le misure dei solidi.')
const degenerate=()=>err('Il profilo contiene segmenti sovrapposti, nulli o incrociati.')

function segmentsTouch(a,b,c,d){
  if(['x','y'].some(k=>Math.max(Math.min(a[k],b[k]),Math.min(c[k],d[k]))>
    Math.min(Math.max(a[k],b[k]),Math.max(c[k],d[k]))+E))return false
  const side=v=>Math.abs(v)<E*E?0:Math.sign(v)
  return side(orientation(a,b,c))*side(orientation(a,b,d))<=0 &&
    side(orientation(c,d,a))*side(orientation(c,d,b))<=0
}

function contour(input,closed=true){
  if(!Array.isArray(input)||input.length>limit)tooComplex()
  if(!input.every(finite))degenerate()
  const ps=input.map(p=>V(p.x,p.y))
  if(closed&&ps.length>1&&near(ps[0],ps.at(-1)))ps.pop()
  const n=ps.length, edges=closed?n:n-1
  if(n<(closed?3:2) || (closed&&Math.abs(signed(ps))<E*E))degenerate()
  for(let i=0;i<edges;i++){
    const a=ps[i],b=ps[(i+1)%n],c=ps[(i+2)%n]
    if(near(a,b))degenerate()
    if((closed||i+1<edges)&&Math.abs(orientation(a,b,c))<E*E&&dot(sub(b,a),sub(c,b))<0)degenerate()
    for(let j=i+2;j<edges;j++){
      if(closed&&i===0&&j===n-1)continue
      if(segmentsTouch(a,b,ps[j],ps[(j+1)%n]))degenerate()
    }
  }
  return ps
}

function mitres(ps,closed){
  const n=ps.length
  const dirs=ps.map((p,i)=>left(unit(sub(ps[(i+1)%n],p))))
  return ps.map((p,i)=>{
    if(!closed&&i===0)return dirs[0]
    if(!closed&&i===n-1)return dirs[n-2]
    const lo=dirs[(i+n-1)%n], hi=dirs[i], scale=1+dot(lo,hi)
    if(scale<E)degenerate()
    return mul(add(lo,hi),1/scale)
  })
}

function parallel(ps,mitres,d,closed){
  const out=ps.map((p,i)=>add(p,mul(mitres[i],d)))
  const n=ps.length
  for(let i=0;i<(closed?n:n-1);i++){
    const j=(i+1)%n
    if(dot(sub(out[j],out[i]),sub(ps[j],ps[i]))<=E*E)
      err('La distanza annulla o inverte un segmento. Riducila.')
  }
  return contour(out,closed)
}

export function offset(points,d){
  if(!Number.isFinite(d)||Math.abs(d)<E)err('Inserisci la distanza di offset.')
  const ps=contour(points), side=Math.sign(signed(ps))
  const out=parallel(ps,mitres(ps,true),d*side,true)
  if(Math.sign(signed(out))!==side)degenerate()
  // Reject offsets merging separate recesses or leaving the original footprint.
  for(let i=0;i<ps.length;i++){
    const a=ps[i],b=ps[(i+1)%ps.length],v=sub(b,a)
    for(let j=0;j<out.length;j++){
      const c=out[j],f=out[(j+1)%out.length]
      if(segmentsTouch(a,b,c,f))degenerate()
      const t=Math.max(0,Math.min(1,dot(sub(c,a),v)/dot(v,v)))
      if(length(sub(c,add(a,mul(v,t))))<Math.abs(d)-E)degenerate()
    }
  }
  return out.map(xy)
}

const range=n=>Array.from({length:n},(_,i)=>i)
function ringFaces(n,m,closed){
  const faces=[]
  if(!closed)faces.push(range(n).reverse(),range(n).map(i=>(m-1)*n+i))
  for(let j=0;j<(closed?m:m-1);j++)for(let i=0;i<n;i++){
    const a=j*n,b=((j+1)%m)*n,k=(i+1)%n
    faces.push([a+i,a+k,b+k,b+i])
  }
  return faces
}
function model(vertices,faces,source={}){
  if(vertices.length>limit||faces.length>limit)tooComplex()
  const result={id:source.id??id(),kind:'mesh',vertices,faces,color:source.color??'#a1bbd3'}
  if(source.material)result.material=source.material
  if(source.finish)result.finish={...source.finish}
  if(source.label)result.label=source.label
  if(source.phase)result.phase=source.phase
  if(source.display)result.display={...source.display}
  if(source.hidden)result.hidden=true
  return result
}
function winding(m){
  const result=stats(m)
  if(Math.abs(result.volume)<1e-10)empty()
  if(result.volume<0)for(const f of m.faces)f.reverse()
  return m
}
export function follow(path,profile){
  const closed=Array.isArray(path)&&path.length>2&&finite(path[0])&&finite(path.at(-1))&&
    Math.hypot(path[0].x-path.at(-1).x,path[0].y-path.at(-1).y)<E
  const ps=contour(path,closed), shape=contour(profile), normals=mitres(ps,closed)
  if(ps.length*shape.length>limit)tooComplex()
  if(signed(shape)<0)shape.reverse()
  // Endpoints and each corner are in the same bisector plane as their neighbours.
  // Reject returns tighter than the extreme offsets of the selected profile.
  const widths=shape.map(p=>p.x)
  for(const d of [Math.min(...widths),Math.max(...widths)])parallel(ps,normals,d,closed)
  const vertices=ps.flatMap((p,i)=>shape.map(s=>{
    const v=add(p,mul(normals[i],s.x))
    return V(v.x,v.y,s.y)
  }))
  return winding(model(vertices,ringFaces(shape.length,ps.length,closed)))
}

function vectorArea(ps){
  let n=V(0,0)
  for(let i=2;i<ps.length;i++)n=add(n,cross(sub(ps[i-1],ps[0]),sub(ps[i],ps[0])))
  return mul(n,.5)
}
export function faceNormal(ps){
  const v=vectorArea(ps)
  if(length(v)<E*E)invalid()
  return unit(v)
}

// Keep the full 3D area, even when the footprint is just a line. Omitting
// the dominant normal coordinate gives a non-singular view for contour().
export function planeArea(points){
  if(!Array.isArray(points)||points.length<3)degenerate()
  if(points.length>limit)tooComplex()
  for(const p of points)if(!finite(p)||!Number.isFinite(p.z))degenerate()
  const vector=vectorArea(points),area=length(vector)
  if(!Number.isFinite(area)||area<E*E)degenerate()
  const normal=mul(vector,1/area)
  if(points.some(p=>Math.abs(dot(normal,sub(p,points[0])))>2*E))err('La faccia non è planare.')
  const x=Math.abs(normal.x),y=Math.abs(normal.y),z=Math.abs(normal.z)
  const flat=x>=y&&x>=z?points.map(p=>V(p.y,p.z)):y>=z?points.map(p=>V(p.x,p.z)):points
  // Faces close implicitly. A repeated last vertex would create a null edge.
  if(contour(flat).length!==points.length)degenerate()
  return area
}

export function extrudePlane(item,distance){
  if(item?.kind!=='face')err('Scegli una faccia piana.')
  if(!Number.isFinite(distance)||Math.abs(distance)<E)err('Indica una spinta positiva o negativa.')
  const ps=item.points
  if(ps?.length>256)tooComplex()
  planeArea(ps)
  const delta=mul(faceNormal(ps),distance)
  const vertices=ps.concat(ps.map(p=>add(p,delta)))
  return asMesh(model(vertices,ringFaces(ps.length,2,false),item))
}

function stats({vertices,faces}){
  let area=0,volume=0
  for(const f of faces){
    const ps=f.map(i=>vertices[i])
    const n=vectorArea(ps)
    area+=length(n)
    volume+=dot(n,sub(ps[0],vertices[0]))/3
  }
  return {area,volume}
}
export function meshStats(item){
  if(item.kind==='solid'&&item.h===0)return {area:Math.abs(signed(contour(item.points))),volume:0}
  const {area,volume}=stats(item.kind==='mesh'?item:asMesh(item))
  return {area,volume:Math.abs(volume)}
}

function verifyEdges(m){
  const fans=m.vertices.map(()=>new Map())
  for(const f of m.faces){
    if(f.length<3||new Set(f).size!==f.length)invalid()
    for(let i=0;i<f.length;i++){
      const fan=fans[f[i]],prev=f[(i+f.length-1)%f.length]
      if(fan.has(prev))invalid()
      fan.set(prev,f[(i+1)%f.length])
    }
  }
  // Every incident edge must have a reverse and the faces around a vertex
  // must form just one cycle. This also rejects shells meeting at one point.
  for(const fan of fans){
    if(!fan.size)invalid()
    const start=fan.keys().next().value
    let cursor=start
    while(fan.has(cursor)){
      const next=fan.get(cursor)
      fan.delete(cursor)
      cursor=next
    }
    if(fan.size||cursor!==start)invalid()
  }
  return m
}
export function asMesh(item){
  if(item?.kind==='mesh'){
    const {faces,vertices}=item
    if(!Array.isArray(vertices)||!Array.isArray(faces)||faces.length>limit||vertices.length>limit)tooComplex()
    if(!vertices.every(p=>finite(p)&&Number.isFinite(p.z))||
      !faces.every(f=>Array.isArray(f)&&f.every(i=>Number.isInteger(i)&&i>=0&&i<vertices.length)))invalid()
    return winding(verifyEdges(model(vertices.map(p=>V(p.x,p.y,p.z)),faces.map(f=>f.slice()),item)))
  }
  if(!['solid','floor'].includes(item?.kind))err('Scegli un solido, un pavimento o una forma estrusa.')
  const ps=contour(item.points),n=ps.length
  if(!(item.h>E&&Number.isFinite(item.h))||!Number.isFinite(item.z??0))invalid()
  const base=(item.z??0)-(item.kind==='floor'?item.h:0)
  const vertices=[base,base+item.h].flatMap(z=>ps.map(p=>V(p.x,p.y,z)))
  return winding(model(vertices,ringFaces(n,2,false),item))
}

// Convex patches can remain whole during partitioning. Concave faces use a
// local orthonormal basis and the triangulator bundled with the viewer.
export function convexParts(ps){
  const n=faceNormal(ps)
  if(ps.some(p=>Math.abs(dot(n,sub(p,ps[0])))>E*2))err('La faccia non è planare.')
  if(ps.every((a,i)=>{
    const b=ps[(i+1)%ps.length],c=ps[(i+2)%ps.length]
    return dot(n,cross(sub(b,a),sub(c,b)))>=-E*E
  }))return [ps]
  const u=unit(sub(ps[1],ps[0])),v=cross(n,u)
  const points=ps.map(p=>new Vector2(dot(u,p),dot(v,p)))
  const faces=ShapeUtils.triangulateShape(points,[])
  if(!faces.length)invalid()
  return faces.map(f=>{
    const part=f.map(i=>ps[i])
    return dot(vectorArea(part),n)<0?part.reverse():part
  })
}


// Binary space partition of an outward-oriented shell. Empty front branches
// are exterior, empty back branches interior. Coplanar patches are assigned
// deterministically to the first operand so shared walls do not survive twice.
function patches(m){
  return m.faces.flatMap(f=>convexParts(f.map(i=>m.vertices[i])).map(ps=>{
    const n=faceNormal(ps)
    return {ps,n,k:dot(ps[0],n)}
  }))
}
function split(f,plane,pos,neg,budget){
  if((budget.tests-=f.ps.length)<0)tooComplex()
  const values=f.ps.map(p=>dot(p,plane.n)-plane.k)
  const front=values.some(v=>v>E),back=values.some(v=>v< -E)
  if(!(front||back))return false
  if(!front||!back){(front?pos:neg).push(f);return true}
  if(--budget.splits<0)tooComplex()
  const a=[],b=[]
  for(let i=0;i<f.ps.length;i++){
    const j=(i+1)%f.ps.length,p=f.ps[i],x=values[i],y=values[j]
    if(x>=-E)a.push(p)
    if(x<=E)b.push(p)
    if((x>E&&y< -E)||(x< -E&&y>E)){
      const mid=add(p,mul(sub(f.ps[j],p),x/(x-y)))
      a.push(mid);b.push(mid)
    }
  }
  if(a.length>=3&&length(vectorArea(a))>E*E)pos.push({...f,ps:a})
  if(b.length>=3&&length(vectorArea(b))>E*E)neg.push({...f,ps:b})
  return true
}
function tree(parts,budget,depth=0){
  if(!parts.length)return null
  if(depth>512)tooComplex()
  const plane=parts[0],pos=[],neg=[]
  for(const f of parts)split(f,plane,pos,neg,budget)
  return {plane,front:tree(pos,budget,depth+1),back:tree(neg,budget,depth+1)}
}
function classify(parts,root,side,policy,out,budget){
  if(!parts.length)return
  const {plane,front,back}=root,pos=[],neg=[]
  for(const f of parts)if(!split(f,plane,pos,neg,budget)){
    const test=policy===0?!side:dot(plane.n,f.n)*policy>0
    ;(test?pos:neg).push(f)
  }
  if(front)classify(pos,front,side,policy,out,budget)
  else if(side)out.push(...pos)
  if(back)classify(neg,back,side,policy,out,budget)
  else if(!side)out.push(...neg)
}

// Keep a planar side editable as a single face after a union or extrusion.
// Groups with holes retain their individual patches, since a face index list
// represents exactly one boundary cycle. Never delete an edge around a hole.
function mergeCoplanar(m){
  const {vertices,faces}=m
  const at=new Map(),normal=faces.map(f=>faceNormal(f.map(i=>vertices[i])))
  const key=(a,b)=>a*limit+b
  const walk=(f,fn)=>f.forEach((v,i)=>fn(v,f[(i+1)%f.length]))
  faces.forEach((f,i)=>walk(f,(a,b)=>at.set(key(a,b),i)))
  const done=new Set(),merged=[]
  for(let i=0;i<faces.length;i++){
    if(done.has(i))continue
    const group=new Set([i]),next=new Map()
    let count=0
    for(const j of group){
      done.add(j)
      walk(faces[j],(a,b)=>{
        const k=at.get(key(b,a))
        if(!done.has(k)&&length(sub(normal[k],normal[i]))<1e-10)group.add(k)
      })
    }
    if(group.size===1){merged.push(faces[i]);continue}
    for(const j of group)walk(faces[j],(a,b)=>{
      if(!group.has(at.get(key(b,a)))){next.set(a,b);count++}
    })
    const boundary=[]
    if(next.size===count&&count>=3&&count<=256){
      let a=next.keys().next().value
      while(next.has(a)){
        boundary.push(a)
        const b=next.get(a)
        next.delete(a)
        a=b
      }
      if(!next.size&&a===boundary[0]){merged.push(boundary);continue}
    }
    for(const j of group)merged.push(faces[j])
  }
  const count=vertices.map(()=>0),compact=[],index=new Map()
  for(const f of merged)for(const i of f)count[i]++
  // A vertex that belongs to only two faces may still be a corner of two
  // coplanar patches (e.g. around a hole). Remove only straight-through nodes.
  const keep=new Set()
  for(const f of merged)f.forEach((i,j)=>{
    const a=vertices[f[(j+f.length-1)%f.length]],b=vertices[i],c=vertices[f[(j+1)%f.length]]
    if(count[i]!==2||length(cross(sub(b,a),sub(c,a)))>E*length(sub(c,a)))keep.add(i)
  })
  const remap=i=>{
    if(!index.has(i))index.set(i,compact.push(vertices[i])-1)
    return index.get(i)
  }
  const simple=merged.map(f=>f.filter(i=>keep.has(i)).map(remap))
  return verifyEdges(model(compact,simple,m))
}

function weld(patches,source){
  if(!patches.length)empty()
  if(patches.length>limit)tooComplex()
  const vertices=[], bins=new Map(),cell=E*2
  function index(p){
    const x=Math.floor(p.x/cell),y=Math.floor(p.y/cell),z=Math.floor(p.z/cell)
    for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++)for(let k=z-1;k<=z+1;k++){
      const bin=bins.get(i+':'+j+':'+k)
      if(bin)for(const v of bin)if(near(p,vertices[v]))return v
    }
    const key=x+':'+y+':'+z
    if(!bins.has(key))bins.set(key,[])
    if(vertices.length>=limit)tooComplex()
    bins.get(key).push(vertices.length)
    return vertices.push(V(p.x,p.y,p.z))-1
  }
  const loops=patches.map(({ps})=>ps.map(index))
  // Match vertices on both sides of T-junctions created when a BSP plane
  // ends on a coplanar neighbour. This preserves a watertight indexed mesh.
  const faces=[]
  let work=0
  for(const loop of loops){
    const ids=loop.filter((v,i)=>v!==loop[(i+1)%loop.length])
    if(ids.length<3)continue
    const face=[]
    for(let i=0;i<ids.length;i++){
      const a=ids[i], b=ids[(i+1)%ids.length]
      const v=sub(vertices[b],vertices[a]),d=dot(v,v),inside=[]
      if((work+=vertices.length)>22000000)tooComplex()
      for(let j=0;j<vertices.length;j++){
        if(j===a||j===b)continue
        const delta=sub(vertices[j],vertices[a]),t=dot(delta,v)/d
        if(t>0&&t<1&&length(sub(delta,mul(v,t)))<E)inside.push({t,j})
      }
      face.push(a,...inside.sort((x,y)=>x.t-y.t).map(e=>e.j))
    }
    faces.push(face)
  }
  return winding(mergeCoplanar(verifyEdges(model(vertices,faces,source))))
}

export function boolean(a,b,op){
  if(!['union','intersect','subtract'].includes(op))err('Operazione fra solidi non riconosciuta.')
  const A=patches(asMesh(a)),B=patches(asMesh(b))
  if(A.length+B.length>4096)tooComplex()
  const budget={tests:9500000,splits:14000},first=[],second=[]
  const union=op==='union',subtract=op==='subtract'
  classify(A,tree(B,budget),op!=='intersect',union?1:-1,first,budget)
  classify(B,tree(A,budget),union,0,second,budget)
  if(subtract)for(const p of second)p.ps=p.ps.slice().reverse()
  return weld(first.concat(second),a)
}

export function push(item,faceIndex,distance){
  if(!Number.isFinite(distance)||Math.abs(distance)<E)err('Indica una spinta positiva o negativa.')
  const m=asMesh(item),f=m.faces[faceIndex]
  if(!Number.isInteger(faceIndex)||!f)err('Seleziona una faccia del solido.')
  const ps=f.map(i=>m.vertices[i]),delta=mul(faceNormal(ps),distance)
  const tool=winding(model(ps.concat(ps.map(p=>add(p,delta))),ringFaces(ps.length,2,false)))
  return boolean(m,tool,distance>0?'union':'subtract')
}
