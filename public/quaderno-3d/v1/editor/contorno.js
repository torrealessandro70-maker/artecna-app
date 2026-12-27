import {check,closedLine,distance3} from './project.js'

const epsilon=1e-6
const same=(a,b)=>distance3(a,b)<epsilon
const invalid='Seleziona linee che formino un solo contorno chiuso, senza diramazioni.'
// Le facce 3D ammettono 256 vertici, più il punto ripetuto di chiusura.
const limit=257

// Ogni polilinea è un arco indivisibile, percorribile in entrambi i versi.
// Le celle accelerano la ricerca. Anche ai confini vale la distanza 3D
// effettiva, senza arrotondare i vertici o unire punti per transitività.
function connections(paths){
  if(!Array.isArray(paths)||!paths.length||paths.length>640)throw Error(invalid)
  const cells=new Map(),ids=new Set()
  const cell=p=>[p.x,p.y,p.z??0].map(v=>Math.floor(v/epsilon))
  const key=(x,y,z)=>x+','+y+','+z
  for(const path of paths){
    if(path?.kind!=='path'||!path.id||ids.has(path.id)||!Array.isArray(path.points)||
      path.points.length<2||path.points.length>512)throw Error(invalid)
    ids.add(path.id)
    const a=path.points[0],b=path.points.at(-1)
    for(const edge of [{path,from:a,to:b,reverse:false},{path,from:b,to:a,reverse:true}]){
      const k=key(...cell(edge.from))
      if(!cells.has(k))cells.set(k,[])
      cells.get(k).push(edge)
    }
  }
  return p=>{
    const [x,y,z]=cell(p),found=[]
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
      const bucket=cells.get(key(x+i,y+j,z+k))
      if(bucket)for(const edge of bucket)if(same(p,edge.from))found.push(edge)
    }
    return found
  }
}

function contour(points,route){
  const loop=points.slice()
  for(const {path,reverse} of route){
    const ps=path.points
    if(loop.length+ps.length-1>limit)throw Error('Il contorno supera i 256 vertici.')
    for(let i=1;i<ps.length;i++)loop.push(ps[reverse?ps.length-1-i:i])
  }
  const face=closedLine(loop)
  const issue=check({name:'Contorno',items:[face]})
  if(issue)throw Error(issue)
  return {face,ids:route.map(e=>e.path.id)}
}

function revisits(node,edge){
  for(let n=node;n;n=n.parent)if(n.edge?.path===edge.path||same(n.at,edge.to))return true
  return false
}

// Dall'ultimo punto della bozza si cerca il ritorno al primo. La coda
// conserva solo i predecessori. Se il grafo è troppo fitto o c'è più di
// una soluzione valida, lasciare tutte le linee per la scelta manuale.
export function joinedContour(paths,points){
  if(!paths?.length||!Array.isArray(points)||points.length<2||points.length>=limit)return null
  const first=points[0],last=points.at(-1)
  if(same(first,last))return null
  let edges
  try{edges=connections(paths)}catch{return null}
  if(!edges(first).length)return null
  const queue=[{at:last,size:points.length}]
  let match=null,steps=16384,candidates=64
  for(let i=0;i<queue.length;i++){
    const node=queue[i]
    for(const edge of edges(node.at)){
      if(--steps<0)return null
      const size=node.size+edge.path.points.length-1
      if(size>limit||revisits(node,edge))continue
      if(!same(edge.to,first)){
        queue.push({at:edge.to,size,edge,parent:node})
        continue
      }
      if(--candidates<0)return null
      const route=[edge]
      for(let n=node;n.edge;n=n.parent)route.push(n.edge)
      let result
      try{result=contour(points,route.reverse())}catch{continue}
      if(match)return null
      match=result
    }
  }
  return match
}

export function selectedContour(paths){
  const edges=connections(paths),first=paths[0].points[0]
  const route=[],used=new Set()
  let at=first
  do{
    const next=edges(at)
    if(next.length!==2)throw Error(invalid)
    const edge=next.find(e=>!used.has(e.path))
    if(!edge)throw Error(invalid)
    route.push(edge)
    used.add(edge.path)
    at=edge.to
  }while(!same(at,first))
  if(used.size!==paths.length)throw Error(invalid)
  return contour([first],route)
}
