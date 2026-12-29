import {dist,id} from './geometry.js'
import {misuraFaccia,preparaFianchi,spigoli} from './misura-faccia.js'

// Le quote del piano fanno riferimento ai vertici o a una posizione
// proporzionale lungo uno spigolo. Non ricercare agganci per vicinanza
// durante le modifiche: una copia sovrapposta è un altro oggetto.
const xy=({x,y})=>({x,y})
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})
const epsilon=1e-6
const latiMuro=[[0,1],[1,2],[2,3],[3,0],[4,5]]

function vertici(item,parent,scene,fn){
  if(parent){
    const L=dist(parent.a,parent.b),u=(parent.b.x-parent.a.x)/L,v=(parent.b.y-parent.a.y)/L
    const p=(j,s)=>({
      x:parent.a.x+u*(item.at+j*item.w/2)-v*s*parent.t/2,
      y:parent.a.y+v*(item.at+j*item.w/2)+u*s*parent.t/2
    })
    return [p(-1,1),p(1,1),p(1,-1),p(-1,-1),p(-1,0),p(1,0)]
  }
  if(item.kind==='wall')return [...spigoli(item,scene,dist(item.a,item.b),fn),item.a,item.b]
  return item.vertices||item.points
}

function* lati(item){
  if(item.kind==='mesh'){
    for(const f of item.faces)for(let k=0;k<f.length;k++)yield [f[k],f[(k+1)%f.length]]
  }else if(item.points){
    const n=item.points.length
    for(let i=0;i<n-(item.kind==='path'?1:0);i++)yield [i,(i+1)%n]
  }else yield* latiMuro
}

function cercaPunto(p,scene){
  let edge=null,fn
  function match(item,parent){
    if(item.kind==='wall'&&!fn)fn=preparaFianchi(scene.items.filter(i=>i.kind==='wall'))
    const vs=vertici(item,parent,scene,fn),index=vs.findIndex(q=>dist(p,q)<epsilon)
    if(index!==-1)return {id:item.id,i:index}
    if(edge)return
    for(const [i,j] of lati(item)){
      const a=vs[i],b=vs[j],n=dist(a,b)
      if(n<epsilon)continue
      const t=((p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y))/(n*n)
      if(t>0&&t<1&&dist(p,mix(a,b,t))<epsilon){
        edge={id:item.id,i,j,t}
        return
      }
    }
  }
  for(const item of scene.items){
    if(item.kind==='wall'){
      // Uno stipite può appartenere al disegno del muro o a quello del vano.
      for(const o of item.openings)if(!p.id||p.id===item.id||p.id===o.id){
        const ref=match(o,item)
        if(ref)return ref
      }
    }
    if(!p.id||p.id===item.id){
      const ref=match(item)
      if(ref)return ref
    }
  }
  return edge
}

export function puntoQuotato(p,scene){
  const pos=xy(p)
  if(['Vertice','Punto medio','Spigolo','Lato','Muro'].includes(p.hint)){
    const ref=cercaPunto(p,scene)
    if(ref)pos.ref=ref
  }
  return pos
}

export function creaQuota(type,points){
  const anchors=points.map(p=>p.ref||null)
  const mark={type,id:id(),points:points.map(xy),offset:28}
  if(anchors.some(Boolean))mark.anchors=anchors
  return mark
}

// Quando Stanza rigenera un muro tracciato originariamente da B verso A
// si invertono sia il verso longitudinale sia quello trasversale.
export function invertiAttacchi(marks,ids){
  const opposite={'side+':'side-','side-':'side+',a:'b',b:'a',top:'top'}
  const corners=[2,3,0,1,5,4]
  for(const mark of marks){
    if(mark.source&&ids.has(mark.source.id))mark.source.face=opposite[mark.source.face]
    for(const ref of mark.anchors||[])if(ref&&ids.has(ref.id)){
      ref.i=corners[ref.i]
      if('j'in ref)ref.j=corners[ref.j]
    }
  }
}

// Il primo tratto conserva l'id, ma un estremo ancorato a B appartiene
// all'ultimo. Per i punti intermedi ricalcoliamo la frazione sul nuovo lato.
// Come invertiAttacchi, opera solo sulla copia della revisione in corso.
export function attacchiDopoTaglio(next,wall,pieces,cuts){
  const end=i=>i===1||i===2||i===5
  const {a,b}=wall,length=dist(a,b)
  const floor=next.meta.storeys?.find(l=>l.ids.includes(wall.id))
  const scene=floor?{items:next.items.filter(i=>floor.ids.includes(i.id))}:next
  const last=pieces.at(-1).id
  for(const mark of next.meta.marks){
    if(mark.source?.id===wall.id&&mark.source.face==='b')mark.source.id=last
    if(!mark.anchors)continue
    mark.anchors=mark.anchors.map((r,j)=>{
      if(r?.id!==wall.id)return r
      if(!('j'in r)||end(r.i)===end(r.j))return end(r.i)?{...r,id:last}:r
      const p=mark.points[j]
      const x=((p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y))/length
      const i=pieces.findIndex((w,k)=>x<=cuts[k+1]+epsilon)
      const id=pieces[i<0?pieces.length-1:i].id
      return cercaPunto({...p,id},scene)||{...r,id}
    })
  }
}

// Ogni revisione conserva i valori derivati anche per stampe ed esportazioni.
// Le vecchie note senza riferimento e i punti liberi restano invariati.
// La scena e le annotazioni in cronologia non vengono mai mutate.
export function aggiornaQuote(scene){
  const {meta,items}=scene
  if(!meta?.marks.some(a=>a.source||a.anchors))return scene
  const byId=new Map(),walls=new Map(),levels=new Map(),parents=new Map()
  const byLevel=new Map(),vertices=new Map(),faces=new Map()
  for(const level of meta.storeys||[])for(const k of level.ids)levels.set(k,level.id)
  for(const i of items){
    byId.set(i.id,i)
    if(i.kind!=='wall')continue
    for(const o of i.openings){byId.set(o.id,o);parents.set(o.id,i)}
    const level=levels.get(i.id)
    if(!walls.has(level))walls.set(level,[])
    walls.get(level).push(i)
  }
  function contesto(i){
    const level=levels.get(i.id)
    // Un elemento nuovo può sostituire un muro demolito nella stessa
    // posizione. I due non devono nascondersi e cancellarsi le quote.
    const exclude=i.phase==='demo'?'new':'demo',key=level+':'+exclude
    if(!byLevel.has(key)){
      const local=(walls.get(level)||[]).filter(w=>w.phase!==exclude)
      byLevel.set(key,{scene:{items:local},fn:local.length?preparaFianchi(local):null})
    }
    return byLevel.get(key)
  }
  function posizione(ref){
    const i=byId.get(ref.id)
    if(!i)return null
    if(!vertices.has(ref.id)){
      const parent=parents.get(ref.id)
      const context=contesto(parent||i)
      vertices.set(ref.id,vertici(i,parent,context.scene,context.fn))
    }
    const vs=vertices.get(ref.id),a=vs[ref.i],b=vs[ref.j]
    if(!a||('j'in ref&&!b))return null
    const p=b?mix(a,b,ref.t):xy(a)
    return Math.max(Math.abs(p.x),Math.abs(p.y))<=200?p:null
  }
  function aggiorna(mark){
    if(mark.source){
      const {id,face}=mark.source,i=byId.get(id)
      if(!i||parents.has(id))return null
      const key=id+':'+face
      if(!faces.has(key)){
        const context=contesto(i)
        faces.set(key,misuraFaccia(i,face,context.scene,context.fn))
      }
      const m=faces.get(key)
      if(!m)return null
      const {area,perimeter}=m,storey=levels.get(id)
      const grossArea=m.grossArea>area?m.grossArea:undefined
      if(mark.area===area&&mark.perimeter===perimeter&&mark.grossArea===grossArea&&mark.storey===storey)return mark
      const out={...mark,area,perimeter}
      if(storey)out.storey=storey
      else delete out.storey
      if(grossArea)out.grossArea=grossArea
      else delete out.grossArea
      return out
    }
    if(!mark.anchors)return mark
    const points=mark.anchors.map((r,j)=>r?posizione(r):mark.points[j])
    if(points.some(p=>!p))return null
    return points.every((p,j)=>dist(p,mark.points[j])<1e-10)?mark:{...mark,points}
  }
  const marks=meta.marks.map(aggiorna).filter(Boolean)
  if(marks.length===meta.marks.length&&marks.every((m,j)=>m===meta.marks[j]))return scene
  return {...scene,meta:{...meta,marks}}
}

export function quoteVisibili(scene){
  const {meta,items}=scene
  if(!meta?.marks.some(a=>a.source||a.anchors))return scene
  const ids=new Set()
  for(const item of items){
    ids.add(item.id)
    for(const o of item.openings||[])ids.add(o.id)
  }
  const marks=meta.marks.filter(m=>(!m.source||ids.has(m.source.id))&&
    (!m.anchors||m.anchors.every(r=>!r||ids.has(r.id))))
  return marks.length===meta.marks.length?scene:{...scene,meta:{...meta,marks}}
}
