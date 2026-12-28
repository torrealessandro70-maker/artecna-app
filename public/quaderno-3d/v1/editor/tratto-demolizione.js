import {along,dist,id} from './geometry.js'
import {check,copy,copyCoatings} from './project.js'

const eps=1e-8

// Le due ascisse sono distanze in metri da A, anche se il primo clic è verso B.
// Manteniamo il verso del muro e quindi anche cerniere e verso di apertura.
export function demolisciTratto(scene,wallId,from,to){
  const index=scene.items.findIndex(i=>i.kind==='wall'&&i.id===wallId)
  if(index<0)throw Error('Seleziona un muro esistente.')
  const source=scene.items[index]
  if(source.phase)throw Error('Scegli un muro dello stato di fatto ancora da suddividere.')
  const length=dist(source.a,source.b)
  if(![from,to].every(n=>Number.isFinite(n)&&n>=-eps&&n<=length+eps))
    throw Error('Indica due punti compresi tra A e B del muro.')
  const lo=Math.min(from,to),hi=Math.max(from,to)
  const start=lo<eps?0:lo,end=length-hi<eps?length:hi
  const cuts=[0,...(start>0?[start]:[]),...(end<length?[end]:[]),length]
  if(cuts.some((at,i)=>i>0&&at-cuts[i-1]<.1-eps))
    throw Error('Ogni tratto di muro deve misurare almeno 10 cm. Sposta il punto o scegli l’estremità.')
  for(const o of source.openings){
    if([start,end].some(x=>x>o.at-o.w/2+eps&&x<o.at+o.w/2-eps))
      throw Error('Il taglio attraversa '+(o.kind==='door'?'una porta':'una finestra')+'. Scegli lo stipite o lascia il vano intero.')
  }

  const next=copy(scene),wall=next.items[index]
  const pieces=cuts.slice(1).map((right,k)=>{
    const left=cuts[k]
    // L’estremità iniziale conserva l’identificativo del muro di partenza.
    const part={...wall,id:k===0?wall.id:id(),
      a:left===0?wall.a:along(wall,left),b:right===length?wall.b:along(wall,right),
      openings:wall.openings.filter(o=>o.at>=left&&o.at<right).map(o=>({...o,at:o.at-left}))}
    if(wall.display)part.display={...wall.display}
    if(wall.finish)part.finish={...wall.finish}
    if(wall.coatings){
      part.coatings=copyCoatings(wall.coatings)
      // I due nuovi tagli non ereditano il rivestimento delle testate originarie.
      if(left>0)delete part.coatings.a
      if(right<length)delete part.coatings.b
      if(!Object.keys(part.coatings).length)delete part.coatings
    }
    if('cutA' in wall){
      if(left>0)part.cutA=0
      if(right<length)part.cutB=0
      if(Math.abs(part.cutA)+Math.abs(part.cutB)>right-left-.001+eps)
        throw Error('Il taglio incontra una testata obliqua. Sposta il punto verso il centro del muro.')
    }
    if(left===start)part.phase='demo'
    return part
  })
  next.items.splice(index,1,...pieces)
  const m=next.meta
  if(m){
    const expand=(ids,parts)=>ids.flatMap(key=>key===wallId?parts.map(i=>i.id):[key])
    for(const entry of [...m.tags,...(m.storeys||[])])entry.ids=expand(entry.ids,pieces)
    // Il tratto da demolire deve essere selezionabile indipendentemente.
    // L'istanza modificata si scollega, senza alterare la definizione e le altre copie.
    for(const group of m.groups)if(group.ids.includes(wallId)){
      group.ids=expand(group.ids,pieces.filter(p=>!p.phase))
      group.component=null
    }
    m.groups=m.groups.filter(g=>g.ids.length)
  }
  const issue=check(next)
  if(issue)throw Error(issue)
  return {next,selected:pieces.find(p=>p.phase==='demo').id}
}
