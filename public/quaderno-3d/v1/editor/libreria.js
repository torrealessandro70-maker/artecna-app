import {check, fresh, symbol} from './project.js'
import {asMesh, convexParts} from './kernel.js'

// Stato del browser separato dai progetti. Nessun foglio, PDF, prezzo,
// tag, componente o riferimento al progetto di origine entra nell'archivio.
const storageKey='artecna.quaderno3d.libreria.v1'
const unavailable='Il browser blocca il salvataggio locale. Consenti i dati del sito e riapri la libreria.'
const invalid='La libreria su questo dispositivo non è leggibile. I dati sono rimasti invariati.'
const exact=(entry,keys)=>entry&&typeof entry==='object'&&Object.keys(entry).length===keys.length&&keys.every(k=>Object.hasOwn(entry,k))
function nameOf(text){
  const value=typeof text==='string'?text.trim():''
  if(!value||value.length>70||/[\u0000-\u001f]/.test(value))throw Error('Indica un nome da 1 a 70 caratteri.')
  return value
}
function validate(name,items){
  if(!Array.isArray(items)||!items.length)throw Error('Seleziona nel disegno gli elementi da salvare.')
  const issue=check({name,items})
  if(issue)throw Error(issue)
  for(const item of items)if(item.kind==='mesh'){
    const mesh=asMesh(item)
    for(const face of mesh.faces)convexParts(face.map(k=>mesh.vertices[k]))
  }
}
function decode(raw,keys){
  if(raw===null)return {objects:[],favorites:[]}
  try{
    const data=JSON.parse(raw)
    if(!exact(data,['objects','favorites'])||!Array.isArray(data.objects)||!Array.isArray(data.favorites))throw Error()
    const ids=new Set(keys)
    for(const obj of data.objects){
      if(!exact(obj,['id','name','items'])||typeof obj.id!=='string'||!/^[a-zA-Z0-9_-]{1,96}$/.test(obj.id)||
        ids.has(obj.id)||nameOf(obj.name)!==obj.name)throw Error()
      ids.add(obj.id)
      validate(obj.name,obj.items)
    }
    if(!data.favorites.every(key=>ids.has(key))||data.favorites.length!==new Set(data.favorites).size)throw Error()
    return data
  }catch{throw Error(invalid)}
}

export function localLibrary(keys,storage){
  let raw,data
  try{
    storage??=globalThis.localStorage
    raw=storage.getItem(storageKey)
  }catch{throw Error(unavailable)}
  data=decode(raw,keys)
  function find(id){
    const object=data.objects.find(obj=>obj.id===id)
    if(!object)throw Error('Oggetto non disponibile.')
    return object
  }
  function write(objects,favorites=data.favorites){
    const next={objects,favorites}
    const value=JSON.stringify(next)
    let current
    try{current=storage.getItem(storageKey)}catch{throw Error(unavailable)}
    if(current!==raw)throw Error('La libreria è cambiata in un’altra scheda. Chiudila e riaprila prima di riprovare.')
    try{storage.setItem(storageKey,value)}
    catch(e){
      if(e.name==='QuotaExceededError')throw Error('Spazio locale insufficiente. Libera spazio o salva meno elementi insieme.')
      throw Error(unavailable)
    }
    raw=value
    data=next
  }
  return {
    entries:()=>data.objects.map(({id,name,items})=>({key:id,name,items})),
    favorite:id=>data.favorites.includes(id),
    toggle(id){
      if(!keys.includes(id))find(id)
      const list=data.favorites
      write(data.objects,list.includes(id)?list.filter(k=>k!==id):[...list,id])
    },
    save(text,items){
      const name=nameOf(text)
      validate(name,items)
      const obj=symbol(items,name)
      validate(name,obj.items)
      write([obj,...data.objects])
      return obj.id
    },
    rename(id,text){
      const name=nameOf(text)
      find(id)
      write(data.objects.map(obj=>obj.id===id?{...obj,name}:obj))
    },
    remove(id){
      find(id)
      write(data.objects.filter(obj=>obj.id!==id),data.favorites.filter(k=>k!==id))
    },
    place(id){
      const {name,items}=find(id)
      return {name,items:fresh(items)}
    }
  }
}
