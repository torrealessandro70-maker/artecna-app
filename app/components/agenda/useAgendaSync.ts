import {useCallback,useEffect,useRef,useState} from 'react'
import {supabase} from '../../lib/supabase'
import {AGENDA_STORAGE_KEY,type AttivitaAgenda as Item} from './utils'
import {duplicateItem,duplicateNotice} from './absence'
import {Conflict,DuplicateAbsence,fetchItems,send,type Change} from './sync'

const signal='artecna-agenda-a3'
const cache=(user:string)=>signal+':cache:'+user
const queue=(user:string)=>signal+':pending:'+user+':'
// A confirmed collision remains parked even if the other device later deletes
// the winning entry. Keep the original queued payload intact for archiving.
const held=(user:string,id:string)=>signal+':held:'+user+':'+id
function pending(user:string){
 const list:{key:string;raw:string;change:Change}[]=[]
 for(const key of Object.keys(localStorage).filter(k=>k.startsWith(queue(user)))){
  const raw=localStorage.getItem(key)
  if(raw)list.push({key,raw,change:JSON.parse(raw)})
 }
 return list
}
function overlay(items:Item[],user:string){
 const map=new Map(items.map(a=>[a.id,a]))
 for(const {change:{item,remove}} of pending(user)){
  if(localStorage.getItem(held(user,item.id)))continue
  if(remove)map.delete(item.id)
  else map.set(item.id,item)
 }
 return Array.from(map.values())
}
function hasLegacy(user:string){
 if(typeof window==='undefined')return false
 try{
  return !!JSON.parse(localStorage.getItem(AGENDA_STORAGE_KEY+'_pending_v1_'+user)||'[]').length||
   (localStorage.getItem(AGENDA_STORAGE_KEY+'_imported_v1_'+user)!=='1'&&!!JSON.parse(localStorage.getItem(AGENDA_STORAGE_KEY)||'[]').length)
 }catch{return true}
}

export function useAgendaSync(user:string){
 const [items,setItems]=useState<Item[]>([])
 const [ready,setReady]=useState(false)
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('Caricamento…')
 const [issue,setIssue]=useState('')
 const [blocked,setBlocked]=useState(false)
 // Agenda and Attività both mount a fresh session when the account changes.
 const [legacy]=useState(()=>hasLegacy(user))
 const [conflicts,setConflicts]=useState<Change[]>([])
 const lock=useRef(false),serial=useRef(0),active=useRef(false)
 const refresh=useCallback(async()=>{
  if(lock.current||!user||!active.current)return
  const token=++serial.current
  const valid=()=>active.current&&serial.current===token
  try{
   const session=await supabase.auth.getSession()
   if(!valid())return
   if(session.data.session?.user.id!==user){
    setItems([]);setBlocked(true);setMessage('Sessione non disponibile. Riapri la sezione dopo l’accesso.');return
   }
   if(!navigator.onLine)throw Error('Offline')
   const clashes:Change[]=[]
   for(const p of pending(user)){
    if(!valid())return
    const hold=held(user,p.change.item.id)
    if(localStorage.getItem(p.key)!==p.raw)continue
    if(localStorage.getItem(hold)){
     clashes.push(p.change)
     continue
    }
    try{
     await send(supabase,user,p.change)
     if(localStorage.getItem(p.key)===p.raw)localStorage.removeItem(p.key)
    }catch(e){
     if(e instanceof Conflict){
      if(localStorage.getItem(p.key)===p.raw){
       if(!p.change.remove&&p.change.item.piano?.indisponibile)localStorage.setItem(hold,'1')
       clashes.push(p.change)
      }
     }
     else throw e
    }
   }
   const remote=await fetchItems(supabase,user)
   if(!valid())return
   setConflicts(clashes.filter(c=>localStorage.getItem(queue(user)+c.item.id)))
   setItems(remote);setBlocked(false)
   setMessage(clashes.length?'Conflitto tra dispositivi. È visibile la versione server.':'Sincronizzata alle '+new Date().toLocaleTimeString('it-IT'))
   try{localStorage.setItem(cache(user),JSON.stringify(remote))}catch{setMessage('Dati letti dal server. Copia offline non disponibile.')}
  }catch{
   if(!valid())return
   try{
    setItems(overlay(JSON.parse(localStorage.getItem(cache(user))||'[]'),user))
    setMessage('Connessione non confermata · Copia locale · '+pending(user).length+' modifiche in attesa')
   }catch{setBlocked(true);setMessage('Archivio locale non leggibile. Nessun dato sovrascritto.')}
  }finally{if(valid())setReady(true)}
 },[user])
 useEffect(()=>{
  active.current=true
  const reload=()=>{if(!document.hidden)void refresh()}
  const timer=setInterval(reload,30000)
  const storage=(e:StorageEvent)=>{if(e.key?.startsWith(queue(user)))reload()}
  const initial=window.setTimeout(()=>void refresh(),0)
  window.addEventListener('focus',reload);window.addEventListener('online',reload)
  window.addEventListener(signal,reload);window.addEventListener('storage',storage)
  document.addEventListener('visibilitychange',reload)
  return ()=>{
   // valid() checks the active flag. The next refresh takes a fresh serial.
   active.current=false;clearInterval(timer);window.clearTimeout(initial)
   window.removeEventListener('focus',reload);window.removeEventListener('online',reload)
   window.removeEventListener(signal,reload);window.removeEventListener('storage',storage)
   document.removeEventListener('visibilitychange',reload)
  }
 },[refresh,user])
 async function commit(item:Item,remove=false){
  if(lock.current||!ready||blocked||!user||conflicts.length)return false
  lock.current=true;serial.current++;setBusy(true);setIssue('')
  let reload=false
  try{
   const key=queue(user)+item.id
   if(localStorage.getItem(key)){setIssue('Questa scheda ha una modifica in attesa. Sincronizza prima di continuare.');return false}
   if(!remove&&item.piano?.indisponibile&&duplicateItem(item,overlay(items,user))){
    setIssue(duplicateNotice+'. Apri la scheda esistente oppure cambia la fascia oraria.')
    return false
   }
   const action={item,remove}
   if(!navigator.onLine){
    localStorage.removeItem(held(user,item.id))
    localStorage.setItem(key,JSON.stringify(action))
    setItems(overlay(items,user))
    setMessage('Salvata sul dispositivo. Invio al ritorno della rete.')
    return true
   }
   const session=await supabase.auth.getSession()
   if(!active.current||session.data.session?.user.id!==user)throw Error()
   const saved=await send(supabase,user,action)
   const next=items.filter(a=>a.id!==item.id)
   if(!remove)next.push(saved)
   setItems(next);setMessage('Salvataggio confermato')
   try{localStorage.setItem(cache(user),JSON.stringify(next))}catch{setMessage('Salvata sul server. Cache non disponibile.')}
   reload=true
   return true
  }catch(e){
   setIssue(e instanceof DuplicateAbsence?duplicateNotice+'. Controlla la scheda aggiornata prima di proseguire.':
    e instanceof Conflict?'Modifica concorrente o attività già presente. Chiudi e riapri la scheda aggiornata.':'Salvataggio non confermato. Controlla la rete e aggiorna prima di riprovare.')
   reload=true
   return false
  }finally{
   lock.current=false;setBusy(false)
   if(reload)window.dispatchEvent(new Event(signal))
  }
 }
 function resolve(c:Change){
  const key=queue(user)+c.item.id
  if(localStorage.getItem(key)!==JSON.stringify(c))return
  if(!confirm('Archiviare la modifica locale e conservare la versione server?'))return
  try{
   localStorage.setItem(key.replace(':pending:',':archived:')+':'+Date.now(),JSON.stringify(c))
   localStorage.removeItem(key)
   localStorage.removeItem(held(user,c.item.id))
   setIssue('')
   void refresh()
  }catch{setIssue('Impossibile archiviare la copia locale. Controlla lo spazio disponibile e riprova.')}
 }
 return {items,ready,message,issue,setIssue,blocked,busy,commit,refresh,conflicts,resolve,legacy}
}
