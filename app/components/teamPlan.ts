import {members,start,type Task} from './attivitaModel'

export const assignedTo=(t:Task,person:string)=>person ? members(t).includes(person) : !members(t).length

export function personMinutes(tasks:Task[],who='*'){
 return tasks.reduce((sum,t)=>{
  if(t.absence)return sum
  const factor=who==='*'?members(t).length:Number(assignedTo(t,who))
  return sum+t.minutes*factor
 },0)
}

export function interval(t:Task){
 if(t.time==='00:00'&&t.minutes===1440)return 'Tutto il giorno'
 const end=start(t)+t.minutes
 if(!t.time||!t.minutes||end>1440)return t.time
 return t.time+'–'+String(Math.floor(end/60)).padStart(2,'0')+':'+String(end%60).padStart(2,'0')
}

export function addToTeam(t:Task,person:string):Task|null{
 const ids=members(t)
 if(!person||t.absence||ids.includes(person))return null
 return {...t,worker:t.worker||person,crew:[...ids,person].slice(1)}
}

// Moving a shared task changes its date for the whole team. Never discard an existing teammate.
export function relocate(t:Task,from:string,to:string,day:string):Task|null{
 const ids=members(t)
 if(!assignedTo(t,from)||!day||(!to&&(t.absence||ids.length>1)))return null
 if(from===to)return day===t.day?null:{...t,day}
 if(ids.includes(to))return null
 const next=from?ids.map(id=>id===from?to:id):[to]
 return {...t,worker:next[0],crew:next.slice(1),day}
}

// Compare all occupied slots for each person, including tasks hidden by the current filters.
export function clashMap(tasks:Task[]){
 const occupied=new Map<string,Task[]>()
 const result=new Map<string,Set<string>>()
 const mark=(t:Task,w:string)=>{
  const set=result.get(t.id)??new Set<string>()
  set.add(w);result.set(t.id,set)
 }
 for(const t of tasks){
  if(!(t.minutes>0))continue
  for(const w of members(t)){
   const key=t.day+'|'+w
   const slots=occupied.get(key)??[]
   slots.push(t);occupied.set(key,slots)
  }
 }
 for(const slots of occupied.values()){
  let latest:Task|undefined
  for(const t of slots.sort((a,b)=>start(a)-start(b))){
   if(latest&&start(latest)+latest.minutes>start(t)){
    const previous=latest
    for(const id of members(t))if(assignedTo(previous,id)){mark(previous,id);mark(t,id)}
   }
   if(!latest||start(t)+t.minutes>start(latest)+latest.minutes)latest=t
  }
 }
 return result
}
