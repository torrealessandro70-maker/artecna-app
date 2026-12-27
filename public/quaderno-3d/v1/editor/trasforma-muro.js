import {dist,id,makeWall,projectWall} from './geometry.js'
import {check,copy,distance3,visible} from './project.js'
import {wallAxisPoints,joinWallAxes} from './wall-side.js'
import {profiloMuro} from './profilo-muro.js'
import {prismaMuro,pareteVerticale,muroConVani} from './prisma-muro.js'

const eps=1e-7
export const trasformabile=item=>['solid','face','path','mesh'].includes(item?.kind)
const tipi={path:'Linea',face:'Faccia',solid:'Solido',mesh:'Corpo 3D',wall:'Muro',floor:'Pavimento'}
const sameLevel=ps=>ps.every(p=>Math.abs((p.z??0)-(ps[0].z??0))<eps)

// Proposta facoltativa solo per un elemento corto in altezza, rialzato,
// senza altri vani. La conversione normale ne conserva sempre la quota.
export function vanoSotto(w,apertura){
  if(!(w.z>=1.5&&w.z+w.h<=20&&w.h<apertura.h+apertura.sill&&
       w.z>=apertura.sill+.1&&!w.openings.length))return null
  const width=dist(w.a,w.b)
  return {at:width/2,w:width,h:w.z-apertura.sill,sill:apertura.sill}
}

function descrivi(source){
  const ps=source.points
  if(source.kind==='mesh'){
    let prism
    try{prism=prismaMuro(source)}
    catch{
      const {a,b,t,h,z,openings}=muroConVani(source)
      return {tratti:[{a,b,t,openings}],h,z}
    }
    return {tratti:profiloMuro(prism.points),h:prism.h,z:prism.z}
  }
  if(source.kind==='solid')return {tratti:profiloMuro(ps),h:source.h,z:source.z??0}
  if(source.kind==='face'&&!sameLevel(ps)){
    const {a,b,h,z}=pareteVerticale(source)
    return {tratti:[{a,b}],h,z}
  }
  if(source.kind!=='path'&&source.kind!=='face')
    throw Error(source.kind==='wall'?'È già un muro.':'Non è un profilo di parete.')
  if(!sameLevel(ps))throw Error('La linea cambia quota. Usa una linea sul piano o una faccia verticale.')
  const z=ps[0].z??0
  if(source.kind==='face'||distance3(ps[0],ps.at(-1))<eps)
    return {tratti:profiloMuro(ps),h:0,z}
  // Gli estremi di una linea aperta definiscono la traccia del muro.
  // Elimina solo i punti intermedi allineati e consecutivi nello stesso verso.
  const path=[]
  for(const p of ps){
    if(path.length>1){
      const a=path.at(-2),b=path.at(-1)
      if(Math.abs((p.x-a.x)*(b.y-a.y)-(b.x-a.x)*(p.y-a.y))<eps*dist(a,b)){
        if((b.x-a.x)*(p.x-b.x)+(b.y-a.y)*(p.y-b.y)<=0)
          throw Error('La linea torna indietro sullo stesso tratto.')
        path.pop()
      }
    }
    path.push(p)
  }
  return {tratti:path.slice(1).map((b,j)=>({a:path[j],b})),h:0,z}
}

function creaTratti(entry,params){
  const {source,tratti,h,z}=entry
  const walls=[]
  for(const tratto of tratti){
    const {a,b}=tratto.t?tratto:wallAxisPoints(tratto.a,tratto.b,params.t,params.side)
    const w=makeWall(a,b,h||params.h,tratto.t||params.t)
    if(!walls.length)w.id=source.id
    if(z)w.z=z
    w.color=source.color
    for(const k of ['material','label'])if(k in source)w[k]=source[k]
    if(source.display?.mode==='transparent')w.display={...source.display}
    for(const o of tratto.openings||[])w.openings.push({...o,id:id()})
    if(!tratto.t&&walls.length)joinWallAxes(walls.at(-1),w,tratto.a)
    walls.push(w)
  }
  return walls
}

// Nessuna scrittura durante l'analisi. Un profilo è accettato interamente
// oppure rimane nel progetto, senza perderne tratti, colori o lavorazioni.
export function analizzaPareti(scene,keys,architrave=null){
  const ids=new Set(keys),ready=[],skipped=[],linked=new Set()
  const groups=new Map()
  for(const g of scene.meta?.groups||[])if(g.component)for(const k of g.ids)groups.set(k,g)
  for(const source of visible(scene).items){
    if(!ids.has(source.id))continue
    const name=source.label||tipi[source.kind]
    try{
      const entry=source===architrave&&source.kind==='wall'&&!source.openings.length?
        {source,tratti:[{a:source.a,b:source.b,t:source.t}],h:source.h,z:source.z}:
        {source,...descrivi(source)}
      const walls=creaTratti(entry,{t:.15,side:'center',h:2.8})
      const issue=check({name:'Pareti',items:walls})
      if(issue)throw Error(issue)
      ready.push(entry)
      if(groups.has(source.id))linked.add(groups.get(source.id))
    }catch(e){skipped.push({name,reason:e.message})}
  }
  return {ready,skipped,linked,altezza:ready.some(e=>!e.h),spessore:ready.some(e=>!e.tratti[0].t),
    stili:ready.some(e=>e.source.display&&e.source.display.mode!=='transparent')}
}

export function creaPareti(plan,params){
  return plan.ready.flatMap(entry=>creaTratti(entry,params))
}

export function contienePunto(w,p){
  const len=dist(w.a,w.b)
  const at=((p.x-w.a.x)*(w.b.x-w.a.x)+(p.y-w.a.y)*(w.b.y-w.a.y))/len
  return at>=-eps&&at<=len+eps&&dist(projectWall(w,p),p)<=w.t/2+eps
}

export function vicino(walls,p){
  let min=Infinity,chosen,inside=false
  for(const [index,w] of walls.entries()){
    const q=projectWall(w,p),d=dist(q,p),here=contienePunto(w,p)
    if(here&&!inside||here===inside&&d<min){min=d;inside=here;chosen={index,at:q.at}}
  }
  return chosen
}

// Restituisce una scena nuova. Il primo tratto mantiene l'identità di origine.
// Gli altri seguono l'originale in gruppi, categorie e piano di appartenenza.
export function applicaPareti(scene,plan,walls,vano=null){
  if(!walls.length)throw Error('Seleziona almeno una parete trasformabile.')
  const replacements=new Map(),next=copy(scene)
  let index=0,selection=walls.map(w=>w.id)
  for(const {source,tratti} of plan.ready){
    const group=walls.slice(index,index+tratti.length)
    if(group.length!==tratti.length||group[0].id!==source.id)throw Error('Seleziona di nuovo le pareti.')
    replacements.set(source.id,copy(group))
    index+=tratti.length
  }
  next.items=next.items.flatMap(i=>replacements.get(i.id)||[i])
  if(vano){
    const {wallId,...fields}=vano
    const wall=next.items.find(w=>w.id===wallId)
    if(!wall||!walls.some(w=>w.id===wallId))throw Error('Indica la parete del vano.')
    const opening={...fields,id:id()}
    wall.openings.push(opening)
    selection=[opening.id]
  }
  const m=next.meta
  if(m){
    for(const g of m.groups)if(plan.linked.size&&g.ids.some(k=>replacements.has(k)))g.component=null
    for(const links of [...m.groups,...m.tags,...(m.storeys||[])])
      links.ids=links.ids.flatMap(k=>replacements.get(k)?.map(w=>w.id)||[k])
  }
  const issue=check(next)
  if(issue)throw Error(issue)
  return {next,selection}
}
