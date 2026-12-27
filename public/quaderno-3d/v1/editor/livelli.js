import {id as newId} from './geometry.js'
import {check,meta,visible} from './project.js'

// Nei modelli precedenti il solo piano è implicito. La quota del piano è
// separata dalle coordinate locali, anche per gli oggetti già in quota.
export function storeys(s){
  return s.meta?.storeys??[{id:'base',name:'Piano terra',z:0,ids:s.items.map(i=>i.id),hidden:false}]
}
export function activeStorey(s){
  return storeys(s).find(l=>l.id===(s.meta?.activeStorey??'base'))
}

// Come nel disegno, una selezione lavora su un solo piano. L'attivazione
// di un altro piano si applica solo se la selezione può riuscire.
export function levelSelection(scene,id,category=false){
  const active=activeStorey(scene)
  const row=(category?scene.meta?.tags:storeys(scene))?.find(item=>item.id===id)
  if(!row)throw Error(category?'Categoria non trovata.':'Piano non trovato.')
  if(category&&row.hidden)throw Error('Mostra la categoria con l’occhio prima di selezionarla.')
  const next=category||id===active.id?scene:levelChange(scene,'activate',{id})
  const members=new Set(row.ids)
  const ids=visible(next).items.filter(i=>members.has(i.id)).map(i=>i.id)
  if(!ids.length)throw Error(category?'Nessun elemento della categoria è visibile sul piano attivo.':'Nessun elemento visibile su questo piano.')
  return {scene:next,ids}
}

export function syncStoreys(s){
  if(!s.meta?.storeys)return s
  const pending=new Set(s.items.map(i=>i.id))
  const levels=s.meta.storeys.map(l=>({...l,ids:l.ids.filter(k=>pending.has(k))}))
  // Non correggere in silenzio eventuali duplicati. Li segnalerà check.
  for(const l of levels)for(const k of l.ids)pending.delete(k)
  const active=levels.find(l=>l.id===s.meta.activeStorey)
  if(!active)throw Error('Piano attivo non trovato.')
  active.ids.push(...pending)
  return {...s,meta:{...s.meta,storeys:levels}}
}

// Porte e finestre seguono il muro. Tra piani si sposta l'intero gruppo,
// mentre le categorie possono contenere anche un singolo elemento.
function selection(s,ids,move=false,allowEmpty=false){
  if(!Array.isArray(ids)&&!(ids instanceof Set))throw Error('Selezione non valida.')
  const pending=new Set(ids),keys=new Set()
  for(const i of s.items){
    if(pending.delete(i.id))keys.add(i.id)
    for(const o of i.openings||[])if(pending.delete(o.id))keys.add(i.id)
  }
  if(pending.size)throw Error('Uno degli elementi selezionati non esiste più.')
  if(!allowEmpty&&!keys.size)throw Error('Seleziona almeno un elemento.')
  if(move)for(const g of s.meta.groups)if(g.ids.some(k=>keys.has(k)))for(const k of g.ids)keys.add(k)
  return keys
}

function title(name){
  if(typeof name!=='string'||!name.trim()||name.trim().length>70)throw Error('Indica un nome da 1 a 70 caratteri.')
  return name.trim()
}

// Il PDF rimane un riferimento calibrato. Non inserire un identificativo
// fittizio negli elementi da selezionare, trasferire o computare.
function assignPDF(scene,key,id){
  if(!scene.underlay)throw Error('Importa prima una pianta PDF.')
  const floor=key==='storey',rows=floor?scene.meta.storeys:scene.meta.tags
  if(id!==''&&!rows.some(l=>l.id===id))throw Error(floor?'Piano non trovato.':'Categoria non trovata.')
  scene.underlay={...scene.underlay}
  if(id)scene.underlay[key]=id
  else delete scene.underlay[key]
}

export function levelChange(s,action,{id,name,z,ids=[]}={}){
  const draft={...s}
  if(!s.meta?.storeys){
    const data=meta(draft)
    const marks=data.marks.map(a=>a.type==='surface'?{...a,storey:'base'}:a)
    draft.meta={...data,marks,storeys:storeys(s),activeStorey:'base',scenes:data.scenes.map(f=>({...f,storey:'base'}))}
  }
  const next=syncStoreys(draft),m=next.meta
  if(action==='pdf'||action==='pdfTag'){
    assignPDF(next,action==='pdf'?'storey':'tag',id)
  }else if(action==='add'){
    const level={id:newId(),name:title(name),z,ids:[],hidden:false}
    m.storeys.push(level)
    m.activeStorey=level.id
  }else if(['edit','activate','toggle','move','remove'].includes(action)){
    const level=m.storeys.find(l=>l.id===id)
    if(!level)throw Error('Piano non trovato.')
    if(action==='edit'){
      if(name!==undefined)level.name=title(name)
      if(z!==undefined)level.z=z
    }else if(action==='activate'){
      m.activeStorey=id
      level.hidden=false
    }else if(action==='toggle'){
      if(m.activeStorey===id)throw Error('Attiva un altro piano prima di nascondere questo.')
      level.hidden=!level.hidden
    }else if(action==='move'){
      const keys=selection(next,ids,true)
      for(const l of m.storeys)if(l!==level)l.ids=l.ids.filter(k=>!keys.has(k))
      level.ids=[...new Set([...level.ids,...keys])]
    }else{
      if(m.storeys.length===1)throw Error('Conserva almeno un piano nel progetto.')
      if(level.ids.length)throw Error('Sposta gli elementi su un altro piano prima di eliminare questo.')
      m.storeys=m.storeys.filter(l=>l!==level)
      if(next.underlay?.storey===id)assignPDF(next,'storey','')
      if(m.activeStorey===id){
        const other=m.storeys.find(l=>!l.hidden)??m.storeys[0]
        other.hidden=false
        m.activeStorey=other.id
      }
      m.marks=m.marks.map(a=>a.type==='surface'&&a.storey===id?{...a,storey:m.activeStorey}:a)
      m.scenes=m.scenes.map(f=>f.storey===id?{...f,storey:m.activeStorey}:f)
    }
  }else if(action==='category'){
    if(m.tags.length>=80)throw Error('Puoi creare fino a 80 categorie.')
    const tag={id:newId(),name:title(name),ids:[...selection(next,ids,false,true)],hidden:false}
    m.tags=[...m.tags,tag]
  }else if(['assign','unassign','rename','toggleTag','removeTag'].includes(action)){
    const old=m.tags.find(t=>t.id===id)
    if(!old)throw Error('Categoria non trovata.')
    if(action==='removeTag'){
      m.tags=m.tags.filter(t=>t!==old)
      if(next.underlay?.tag===id)assignPDF(next,'tag','')
      m.scenes=m.scenes.map(f=>f.hidden.includes(id)?{...f,hidden:f.hidden.filter(k=>k!==id)}:f)
    }else{
      const tag={...old}
      if(action==='rename')tag.name=title(name)
      else if(action==='toggleTag')tag.hidden=!tag.hidden
      else{
        const keys=selection(next,ids)
        tag.ids=action==='assign'?[...new Set([...old.ids,...keys])]:old.ids.filter(k=>!keys.has(k))
      }
      m.tags=m.tags.map(t=>t===old?tag:t)
    }
  }else throw Error('Comando di piano o categoria non riconosciuto.')
  const issue=check(next)
  if(issue)throw Error(issue)
  return next
}
