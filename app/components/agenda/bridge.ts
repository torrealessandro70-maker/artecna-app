import {collaborators,start,type Task} from '../attivitaModel'
import {TIPI_ATTIVITA,type AttivitaAgenda as Item,type CollegamentoAgenda} from './utils'

export const fields='id,titolo,descrizione,data,ora_inizio,ora_fine,tipo,stato,checklist,collegamento,created_at,updated_at'
export type Row={
 id:string;titolo:string;descrizione:string|null;data:string;ora_inizio:string;ora_fine:string
 tipo:string;stato:Item['stato'];checklist:Item['checklist']|null;created_at:string;updated_at:string|null
 collegamento:(Partial<CollegamentoAgenda>&{artecnaA3?:Item['piano']})|null
}
function normalizePlan(plan:Item['piano']):Item['piano']{
 if(!plan||![0,1,2,3].includes(plan.livello)||![0,1,2].includes(plan.priorita)||typeof plan.operaio!=='string')return
 const {squadra,indisponibile,...base}=plan
 if(indisponibile===true)return {...base,livello:0,indisponibile:true}
 const ids=collaborators(base.operaio,squadra)
 return ids.length?{...base,squadra:ids}:base
}
export function fromRow(r:Row):Item{
 const {artecnaA3,...link}=r.collegamento||{}
 const piano=normalizePlan(artecnaA3)
 return {
  id:r.id,titolo:r.titolo,descrizione:r.descrizione||'',data:r.data,ora:r.ora_inizio.slice(0,5),oraFine:r.ora_fine.slice(0,5),
  tipo:TIPI_ATTIVITA.find(x=>x===r.tipo)||'Altro',stato:r.stato,checklist:r.checklist||[],
  collegamento:link.tipo&&link.etichetta?link as CollegamentoAgenda:undefined,
  createdAt:r.created_at,revisione:r.updated_at,piano
 }
}
export function toRow(a:Item,user:string){
 const piano=normalizePlan(a.piano?{...a.piano,livello:statusOf(a)}:undefined)
 const payload=piano&&(piano.operaio||piano.squadra?.length||piano.indisponibile||piano.priorita||[1,2].includes(piano.livello))
 return {
  id:a.id,user_id:user,titolo:a.titolo,descrizione:a.descrizione,data:a.data,
  ora_inizio:a.ora,ora_fine:a.oraFine||a.ora,tipo:a.tipo,stato:piano?.indisponibile?'da_fare' as const:a.stato,checklist:a.checklist||[],
  collegamento:payload?{...a.collegamento,artecnaA3:piano}:a.collegamento||null,
  created_at:a.createdAt,updated_at:new Date(Math.max(Date.now(),Date.parse(a.revisione||'')+1||0)).toISOString()
 }
}
export function statusOf(a:Item){
 if(a.piano?.indisponibile===true)return 0
 return a.stato==='completata'?3:a.piano?.livello===3?0:a.piano?.livello??0
}
function mins(s:string){return Number(s.slice(0,2))*60+Number(s.slice(3,5))}
export function asTask(a:Item):Task{
 const duration=mins(a.oraFine||a.ora)-mins(a.ora)
 const plan=normalizePlan(a.piano)
 return {id:a.id,title:a.titolo,notes:a.descrizione,day:a.data,time:a.ora,
  ...(plan?.squadra?{crew:plan.squadra}:{}),...(plan?.indisponibile?{absence:true}:{}),
  minutes:Math.max(0,duration),worker:a.piano?.operaio||'',priority:a.piano?.priorita||0,status:statusOf(a),
  site:a.collegamento?.tipo==='cantiere'?a.collegamento.id||'':'',
  steps:(a.checklist||[]).map(s=>({id:s.id,title:s.testo,done:s.completata})),source:a}
}
export function asItem(t:Task,sites:{id?:string;nome:string}[]):Item{
 const old=t.source, link=old?.collegamento
 const end=start(t)+t.minutes
 const oraFine=String(Math.floor(end/60)).padStart(2,'0')+':'+String(end%60).padStart(2,'0')
 return {id:t.id,titolo:t.title,descrizione:t.notes,data:t.day,ora:t.time,
  oraFine:old&&old.ora===t.time&&asTask(old).minutes===t.minutes?old.oraFine:oraFine,
  tipo:old?.tipo||(t.site?'Cantiere':'Altro'),stato:!t.absence&&t.status===3?'completata':'da_fare',
  collegamento:t.site?{tipo:'cantiere',id:t.site,etichetta:sites.find(c=>c.id===t.site)?.nome||link?.etichetta||'Cantiere'}:
    link?.tipo==='cantiere'?undefined:link,
  createdAt:old?.createdAt||new Date().toISOString(),revisione:old?.revisione,
  piano:normalizePlan({livello:t.status,priorita:t.priority,operaio:t.worker,squadra:t.crew,indisponibile:t.absence}),
  checklist:t.steps.map(s=>({id:s.id||crypto.randomUUID(),testo:s.title,completata:s.done}))}
}
