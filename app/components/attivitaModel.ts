export type Step = { id?:string; title:string; done:boolean }
export type Task = {
 source?:import("./agenda/utils").AttivitaAgenda
 id:string; title:string; day:string; time:string; minutes:number
 status:number; priority:number; worker:string; crew?:string[]; absence?:boolean
 site:string; notes:string; steps:Step[]
}
export const statuses=['Da fare','In corso','In attesa','Completata']
export const priorities=['Normale','Alta','Urgente']
export function localDay(date=new Date()){
 return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
}
export function shift(day:string,n:number){
 const d=new Date(day+'T12:00:00')
 d.setDate(d.getDate()+n)
 return localDay(d)
}
export function week(day:string){
 const start=shift(day,-((new Date(day+'T12:00:00').getDay()+6)%7))
 return Array.from({length:7},(_,i)=>shift(start,i))
}
export function start(t:Task){return +t.time.slice(0,2)*60 + +t.time.slice(3)}
export function collaborators(worker:string, crew:unknown):string[]{
 if(!Array.isArray(crew))return []
 return Array.from(new Set(crew.filter((id):id is string=>
  typeof id==='string' && id.trim().length>0 && id!==worker
 )))
}
export function members(t:Task):string[]{
 const primary=t.worker ? [t.worker] : []
 return t.absence ? primary : [...primary,...collaborators(t.worker,t.crew)]
}
export function conflicts(t:Task,all:Task[]):Task[]{
 if(!(t.minutes>0))return []
 const workers=new Set(members(t))
 if(!workers.size)return []
 const from=start(t),to=from+t.minutes
 return all.filter(a=>{
  if(a.id===t.id||a.day!==t.day||!(a.minutes>0))return false
  const other=start(a)
  return other<to && other+a.minutes>from && members(a).some(id=>workers.has(id))
 })
}
export function overlap(t:Task,all:Task[]){
 return conflicts(t,all).length>0
}
export function move(t:Task,status:number){
 if(t.absence)return {...t,status:0}
 return {...t,status,steps:status===3?t.steps.map(s=>({...s,done:true})):t.steps}
}
export function read(raw:string|null):Task[]{
 if(raw===null)return []
 const list=JSON.parse(raw)
 if(!Array.isArray(list)||!list.every(t=>t&&
 ['id','title','worker','site','day','time','notes'].every(k=>typeof t[k]==='string')&&
 t.id&&t.title.trim()&&/^\d{4}-\d{2}-\d{2}$/.test(t.day)&&shift(t.day,0)===t.day&&
 /^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)&&Number.isInteger(t.minutes)&&t.minutes>0&&start(t)+t.minutes<=1440&&
 Number.isInteger(t.status)&&statuses[t.status]&&Number.isInteger(t.priority)&&priorities[t.priority]&&
 Array.isArray(t.steps)&&t.steps.every((s:Step)=>s&&typeof s.done==='boolean'&&typeof s.title==='string')
 )||new Set(list.map(t=>t.id)).size!==list.length)throw Error('Archivio non valido')
 return list
}
