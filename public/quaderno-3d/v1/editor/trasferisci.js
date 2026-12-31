import { copy, fresh, group, meta, transform, maxElementi } from './project.js'
import { basePoint } from './agganci.js'

// Solo memoria di questa finestra. Non sovrascrive gli appunti di sistema.
export function capture(scene, items, source, origin=basePoint(items)){
  if(!items.length)throw Error('Seleziona gli elementi da copiare.')
  const ids=new Set(items.map(i=>i.id))
  const groups=(scene.meta?.groups||[]).filter(g=>g.ids.every(k=>ids.has(k)))
  const tags=(scene.meta?.tags||[]).filter(t=>t.ids.some(k=>ids.has(k))).map(t=>({id:t.id,ids:t.ids.filter(k=>ids.has(k))}))
  return {source,origin:{x:origin.x,y:origin.y,z:origin.z||0},items:copy(items),groups:copy(groups),tags}
}

// Prepara una sola volta gli identificativi della copia, mai durante il movimento.
// I collegamenti interni al disegno non devono puntare a elementi di altri file.
export function prepare(scene, clip, source, edit=null){
  if(scene.items.length+clip.items.length>maxElementi)throw Error('Troppi elementi nel disegno per incollare questa selezione.')
  const next=copy(scene),items=fresh(clip.items)
  const map=new Map(clip.items.map((item,k)=>[item.id,items[k].id]))
  const ids=[...map.values()],same=clip.source===source
  next.items.push(...items)
  const parent=edit&&next.meta?.groups.find(g=>g.id===edit)
  if(parent)parent.ids.push(...ids)
  else for(const g of clip.groups){
    const component=same&&next.meta?.parts.some(p=>p.id===g.component)?g.component:null
    const instance=group(next,g.ids.map(k=>map.get(k)),g.name,component)
    instance.angle=g.angle
    instance.scale=g.scale
  }
  if(same&&next.meta)for(const tag of clip.tags){
    const t=meta(next).tags.find(t=>t.id===tag.id)
    if(t&&!t.hidden)t.ids.push(...tag.ids.map(k=>map.get(k)))
  }
  return {next,ids,origin:clip.origin,count:items.length}
}

export function translated(batch,delta){
  const n=batch.next.items.length-batch.count
  const items=transform(copy(batch.next.items.slice(n)),delta)
  return {...batch.next,items:[...batch.next.items.slice(0,n),...items]}
}

export function deltaTo(a,b,plan,walls){
  const z=plan||walls?0:(b.z||0)-(a.z||0)
  return {x:b.x-a.x,y:b.y-a.y,z}
}
