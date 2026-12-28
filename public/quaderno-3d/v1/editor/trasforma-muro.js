import {dist,id,makeWall,projectWall,openingRange} from './geometry.js'
import {check,copy,distance3,visible} from './project.js'
import {wallAxisPoints,joinWallAxes} from './wall-side.js'
import {profiloMuro} from './profilo-muro.js'
import {risvolti} from './risvolti.js'
import {corpiParete,prismaMuro,pareteVerticale,muroConVani,anelloMuro} from './prisma-muro.js'

const eps=1e-7
export const trasformabile=item=>['solid','face','path','mesh'].includes(item?.kind)
const tipi={path:'Linea',face:'Faccia',solid:'Solido',mesh:'Corpo 3D',wall:'Muro',floor:'Pavimento'}
const sameLevel=ps=>ps.every(p=>Math.abs((p.z??0)-(ps[0].z??0))<eps)

// Proposta facoltativa solo per un elemento corto in altezza, rialzato,
// senza altri vani. La conversione normale ne conserva sempre la quota.
export function vanoSotto(w,apertura){
  if(!(w.z>=1.5&&w.z+w.h<=20&&w.h<apertura.h+apertura.sill&&
       w.z>=apertura.sill+.1&&!w.openings.length))return null
  const {start,end}=openingRange(w)
  if(end-start<.1)return null
  return {at:(start+end)/2,w:end-start,h:w.z-apertura.sill,sill:apertura.sill}
}

function descrivi(source,adatta){
  const ps=source.points
  const profilo=points=>{
    try{return profiloMuro(points,{adatta})}
    catch(error){
      const tratti=risvolti(points,{adatta})
      if(tratti)return tratti
      if(error.message.includes('a squadra'))
        throw Error('Il contorno non si può dividere in muri di spessore costante entro 5 mm. Controlla rientri, incroci e parallelismo dei fianchi.')
      throw error
    }
  }
  if(source.kind==='mesh'){
    // Un'apertura a tutta altezza lascia più corpi nello stesso oggetto.
    // Ogni tratto conserva le proprie quote e i propri vani.
    const tratti=corpiParete(source).flatMap(part=>{
      let prism
      try{prism=prismaMuro(part)}
      catch{
        try{return [muroConVani(part)]}
        catch(error){
          try{return anelloMuro(part)}
          catch{throw error}
        }
      }
      return profilo(prism.points).map(w=>({...w,h:prism.h,z:prism.z}))
    })
    return {tratti,h:tratti[0].h,z:tratti[0].z}
  }
  if(source.kind==='solid')return {tratti:profilo(ps),h:source.h,z:source.z??0}
  if(source.kind==='face'&&!sameLevel(ps)){
    const {a,b,h,z}=pareteVerticale(source)
    return {tratti:[{a,b}],h,z}
  }
  if(source.kind!=='path'&&source.kind!=='face')
    throw Error(source.kind==='wall'?'È già un muro.':'Non è un profilo di parete.')
  if(!sameLevel(ps))throw Error('La linea cambia quota. Usa una linea sul piano o una faccia verticale.')
  const z=ps[0].z??0
  if(source.kind==='face'||distance3(ps[0],ps.at(-1))<eps)
    return {tratti:profilo(ps),h:0,z}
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
  if(source.kind==='wall')return [copy(source)]
  const walls=[]
  for(const tratto of tratti){
    const {a,b}=tratto.t?tratto:wallAxisPoints(tratto.a,tratto.b,params.t,params.side)
    const w=makeWall(a,b,tratto.h??(h||params.h),tratto.t||params.t)
    if(source.phase)w.phase=source.phase
    if('cutA'in tratto){w.cutA=tratto.cutA;w.cutB=tratto.cutB}
    if(!walls.length)w.id=source.id
    if(tratto.z??z)w.z=tratto.z??z
    w.color=source.color
    for(const k of ['material','label'])if(k in source)w[k]=source[k]
    if(source.finish)w.finish={...source.finish}
    if(source.display?.mode==='transparent')w.display={...source.display}
    for(const o of tratto.openings||[])w.openings.push({...o,id:id()})
    if(!tratto.t&&walls.length)joinWallAxes(walls.at(-1),w,tratto.a)
    walls.push(w)
  }
  return walls
}

// Nessuna scrittura durante l'analisi. Un profilo è accettato interamente
// oppure rimane nel progetto, senza perderne tratti, colori o lavorazioni.
export function analizzaPareti(scene,keys,muroDestinazione=null,{adatta=false}={}){
  const ids=new Set(keys),ready=[],skipped=[],linked=new Set(),existing=[]
  const groups=new Map()
  for(const g of scene.meta?.groups||[])if(g.component)for(const k of g.ids)groups.set(k,g)
  for(const source of visible(scene).items){
    if(!ids.has(source.id))continue
    const name=source.label||tipi[source.kind]
    if(source.kind==='wall')existing.push(source)
    try{
      let entry
      if(source===muroDestinazione&&source.kind==='wall'){
        entry={source,tratti:[source],h:source.h,z:source.z}
      }else{
        try{entry={source,...descrivi(source,false)}}
        catch(error){
          if(!adatta||!trasformabile(source))throw error
          entry={source,...descrivi(source,true),rettifica:true}
        }
      }
      const walls=creaTratti(entry,{t:.15,side:'center',h:2.8})
      const issue=check({name:'Pareti',items:walls})
      if(issue)throw Error(issue)
      ready.push(entry)
    }catch(e){skipped.push({source,name,reason:e.message})}
  }
  // Un riquadro può comprendere anche gli assi e i bordi usati per disegnare
  // il solido. Non generare un secondo muro sulla stessa traccia.
  const footprints=ready.filter(e=>e.source.kind!=='wall'&&e.tratti[0].t)
    .flatMap(e=>e.tratti.map(w=>({...w,z:w.z??e.z,h:w.h??e.h}))).concat(existing)
  for(let i=ready.length-1;i>=0&&footprints.length;i--){
    const {source,tratti,z}=ready[i]
    if(source.kind!=='path'||tratti[0].t)continue
    if(tratti.every(({a,b})=>footprints.some(w=>{
      const base=w.z||0
      if(Math.abs(z-base)>eps&&Math.abs(z-base-w.h)>eps)return false
      if(!contienePunto(w,a)||!contienePunto(w,b))return false
      return Math.abs((b.x-a.x)*(w.b.y-w.a.y)-(b.y-a.y)*(w.b.x-w.a.x))<=eps*dist(w.a,w.b)
    }))){
      ready.splice(i,1)
      skipped.push({source,name:source.label||tipi.path,duplicate:true,reason:'Traccia già coperta da una parete selezionata.'})
    }
  }
  for(const {source} of ready)if(groups.has(source.id))linked.add(groups.get(source.id))
  const pending=skipped.filter(e=>trasformabile(e.source)&&!e.duplicate)
  return {ready,skipped,existing,linked,pending,rettifiche:ready.filter(e=>e.rettifica).length,
    altezza:ready.some(e=>!e.h),spessore:ready.some(e=>!e.tratti[0].t),
    stili:ready.some(e=>e.source.display&&e.source.display.mode!=='transparent')}
}

export function creaPareti(plan,params){
  return plan.ready.flatMap(entry=>creaTratti(entry,params))
}

export function contienePunto(w,p){
  const len=dist(w.a,w.b)
  const u=(w.b.x-w.a.x)/len,v=(w.b.y-w.a.y)/len
  const x=p.x-w.a.x,y=p.y-w.a.y,at=x*u+y*v,side=2*(y*u-x*v)/w.t
  return Math.abs(side)<=1+eps&&at>=side*(w.cutA??0)-eps&&at<=len+side*(w.cutB??0)+eps
}

export function vicino(walls,p){
  let min=Infinity,chosen,inside=false
  for(const [index,w] of walls.entries()){
    const q=projectWall(w,p),d=dist(q,p),here=contienePunto(w,p)
    if(here&&!inside||here===inside&&d<min){min=d;inside=here;chosen={index,at:q.at}}
  }
  return chosen
}

// L'origine può produrre più tratti. Limita la ricerca all'oggetto indicato,
// anche se la selezione contiene altre pareti esattamente sovrapposte.
export function trattoIndicato(plan,walls,id,p){
  let start=0
  for(const {source,tratti} of plan.ready){
    if(source.id===id){
      const hit=vicino(walls.slice(start,start+tratti.length),p)
      return {...hit,index:start+hit.index}
    }
    start+=tratti.length
  }
  return null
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
