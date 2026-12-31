import {id} from './geometry.js'
import {asMesh,convexParts,planeArea} from './kernel.js'
import {path,check,distance3,fresh} from './project.js'
import {leggiDXF} from './leggi-dxf.js'
import {leggi3D} from './leggi-3d.js'

export const maxBytes=12*1024*1024
export const units={m:1,cm:.01,mm:.001,in:.0254,ft:.3048}
export function readModel(fileName,buffer){
  if(!(buffer instanceof ArrayBuffer)||!buffer.byteLength)throw Error('Il file è vuoto.')
  if(buffer.byteLength>maxBytes)throw Error('Il file supera 12 MB. Esporta un singolo oggetto semplificato.')
  const ext=fileName.split('.').at(-1).toLowerCase()
  if(ext==='dxf')return leggiDXF(buffer)
  if(['obj','stl','glb','gltf'].includes(ext))return leggi3D(ext,buffer)
  throw Error('Scegli un file OBJ, STL, GLB, glTF con dati incorporati o DXF ASCII.')
}
const axes=['x','y','z']
const orient=(p,up)=>up==='Y'?{x:p.x,y:-p.z,z:p.y}:p
function bounds(points){
  const min={x:Infinity,y:Infinity,z:Infinity},max={x:-Infinity,y:-Infinity,z:-Infinity}
  for(const p of points)for(const k of axes){
    if(!Number.isFinite(p[k]))throw Error('Coordinate non valide nel modello.')
    min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k])
  }
  const span=axes.map(k=>max[k]-min[k])
  if(!span.every(Number.isFinite)||Math.max(...span)<=0)throw Error('Nessuna dimensione misurabile.')
  return {span,origin:{x:min.x+span[0]/2,y:min.y+span[1]/2,z:min.z}}
}
// Calcola le misure anche quando l’unità dichiarata porterebbe gli oggetti
// oltre il piano di lavoro. Si può correggere la scala prima della posa.
export function layout(data,unit=data.unit,up=data.up){
  if(!Object.hasOwn(units,unit)||!['Z','Y'].includes(up))throw Error('Controlla unità e asse verticale.')
  const vertices=data.vertices.map(p=>orient(p,up))
  const paths=(data.paths||[]).map(ps=>ps.map(p=>orient(p,up)))
  const indices=new Set(data.faces.flat())
  const b=bounds([...Array.from(indices,i=>vertices[i]),...paths.flat()])
  return {...b,paths,vertices,ranges:data.ranges,faces:data.faces,colors:data.colors||[],sizes:b.span.map(v=>v*units[unit]),warnings:data.warnings||[]}
}
function mapper({origin,span},sizes,z){
  if(!Number.isFinite(z)||Math.abs(z)>100)throw Error('Quota di base fuori intervallo.')
  const scale=span.map((v,i)=>{
    if(!v)return 1
    if(!Number.isFinite(sizes[i])||sizes[i]<=0)throw Error('Inserisci misure maggiori di zero.')
    if(sizes[i]>400||i===2&&sizes[i]+z>200)throw Error('Dimensioni eccessive. Controlla l’unità del file e la scala.')
    return sizes[i]/v
  })
  return p=>({x:(p.x-origin.x)*scale[0],y:(p.y-origin.y)*scale[1],z:((p.z??0)-origin.z)*scale[2]+z})
}
function ensure(items){
  if(!items.length)throw Error('Il modello non contiene geometria utilizzabile.')
  const issue=check({name:'Modello',items})
  if(issue)throw Error(issue)
  return items
}
const complex=()=>{throw Error('Geometria troppo complessa. Riduci le facce o esporta gli oggetti separatamente.')}
const tint='#91afc8'
// Unifica i vertici dello stesso spigolo anche negli STL, che descrivono
// triangoli indipendenti. Orienta ciascuna componente senza chiudere fori.
function shells(source,map,items,warnings){
  const points=[],byPoint=new Map(),indexed=new Map(),seams=new Map(),loops=[]
  const edgeKey=(a,b)=>a<b?a+':'+b:b+':'+a
  function append(table,key,side){
    if(!table.has(key))table.set(key,[])
    table.get(key).push(side)
  }
  const index=i=>{
    const p=map(source.vertices[i])
    const key=axes.map(k=>Math.round(p[k]*1e8)).join(',')
    if(!byPoint.has(key))byPoint.set(key,points.push(p)-1)
    return byPoint.get(key)
  }
  let skipped=0,open=0
  for(const [j,face] of source.faces.entries()){
    const loop=face.map(index)
    if(new Set(loop).size!==loop.length){skipped++;continue}
    const record={loop,color:source.colors[j]||tint,links:[],index:(source.faceOffset??0)+j}
    loops.push(record)
    for(let i=0;i<loop.length;i++){
      const next=(i+1)%loop.length,a=loop[i],b=loop[next]
      append(indexed,edgeKey(face[i],face[next]),{record,forward:a<b,seam:edgeKey(a,b)})
    }
  }
  // Gli indici del file distinguono le parti a contatto (gradini, ante,
  // ripiani). Riunisci per posizione solo gli spigoli rimasti senza coppia.
  for(const edge of indexed.values()){
    if(edge.length===1)append(seams,edge[0].seam,edge[0])
    else for(const side of edge)side.record.links.push(edge)
  }
  for(const edge of seams.values())for(const side of edge)side.record.links.push(edge)
  for(const root of loops){
    if(root.reverse!==undefined)continue
    root.reverse=false
    const queue=[root]
    let closed=true
    for(let j=0;j<queue.length;j++){
      const cur=queue[j]
      for(const edge of cur.links){
        if(edge.length!==2){closed=false;continue}
        const [a,b]=edge,next=a.record===cur?b.record:a.record
        const reverse=a.forward===b.forward?!cur.reverse:cur.reverse
        if(next.reverse===undefined){next.reverse=reverse;queue.push(next)}
        else if(next.reverse!==reverse)closed=false
      }
    }
    const vertices=[],table=new Map(),faces=queue.map(({loop,reverse})=>{
      const face=loop.map(i=>{
        if(!table.has(i))table.set(i,vertices.push({...points[i]})-1)
        return table.get(i)
      })
      return reverse?face.reverse():face
    })
    if(closed&&faces.length>=4){
      if(faces.length>2048||vertices.length>2048)complex()
      try{
        const model=asMesh({kind:'mesh',vertices,faces,color:root.color})
        for(const f of model.faces)convexParts(f.map(i=>vertices[i]))
        items.push(model)
        if(source.faceMap){
          // Dopo l'orientamento dei vicini, asMesh può invertire l'intero guscio.
          const flip=model.faces[0][0]!==faces[0][0]
          source.faceMap.push({item:model,indices:queue.map(r=>r.index),reversed:queue.map(r=>r.reverse!==flip)})
        }else if(queue.some(r=>r.color!==root.color))warnings.add('Per ogni solido viene mantenuto un solo colore di base.')
        continue
      }catch{ /* I contorni aperti o discontinui possono essere facce piane. */ }
    }
    if(faces.length+items.length>640)complex()
    for(const [j,f] of faces.entries()){
      const ps=f.map(i=>({...vertices[i]}))
      planeArea(ps)
      const item={kind:'face',points:ps,color:queue[j].color,id:id()}
      items.push(item)
      source.faceMap?.push({item,indices:[queue[j].index],reversed:[queue[j].reverse]})
      open++
    }
  }
  if(open)warnings.add('Superfici senza volume · '+open+'.')
  if(skipped)warnings.add('Facce con vertici ripetuti escluse · '+skipped+'.')
}
function convertPart(source,map,items,warnings){
  for(const ps of source.paths){
    const points=[]
    for(const p of ps){
      const q=map(p)
      if(!points.length||distance3(points.at(-1),q)>=1e-6)points.push(q)
    }
    if(points.length>=2)items.push(path(points))
    else warnings.add('Tratti di lunghezza nulla esclusi.')
  }
  shells(source,map,items,warnings)
}
export function createExternal(source,sizes=source.sizes,z=0){
  const map=mapper(source,sizes,z),items=[],warnings=new Set(source.warnings)
  if(source.ranges){
    for(const {name,f,end,t,stop} of source.ranges){
      const start=items.length
      convertPart({vertices:source.vertices,faces:source.faces.slice(f,end),colors:source.colors.slice(f,end),
        paths:source.paths.slice(t,stop),faceOffset:f,faceMap:source.faceMap},map,items,warnings)
      for(let j=start;j<items.length;j++)items[j].label=name
      if(items.length>640)complex()
    }
  }else convertPart(source,map,items,warnings)
  return {items:ensure(items),warnings:[...warnings]}
}
// Per le copie personali con muri e aperture manteniamo i parametri edilizi
// originali. Le altre geometrie possono essere ridimensionate su tre assi.
export function personalLayout(items){
  if(!items.length||items.some(i=>i.kind==='wall'))return null
  const points=[]
  for(const item of items){
    if(['solid','floor'].includes(item.kind)){
      const z=(item.z||0)-(item.kind==='floor'?item.h:0)
      for(const p of item.points)points.push({...p,z},{...p,z:z+item.h})
    }else for(const p of item.vertices||item.points)points.push({...p,z:p.z??0})
  }
  const b=bounds(points)
  return {...b,sizes:b.span,z:b.origin.z}
}
export function resizedCopy(items,b,sizes,z){
  const map=mapper(b,sizes,z),copy=fresh(items)
  for(const item of copy){
    if(item.kind==='mesh')item.vertices=item.vertices.map(map)
    else if(['solid','floor'].includes(item.kind)){
      item.points=item.points.map(p=>{const {x,y}=map(p);return {x,y}})
      item.z=map({x:0,y:0,z:item.z||0}).z
      if(b.span[2])item.h*=sizes[2]/b.span[2]
    }else item.points=item.points.map(map)
  }
  return ensure(copy)
}
