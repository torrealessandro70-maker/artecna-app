'use client'

import PulsanteGuida from '../guida/PulsanteGuida'
import { IconaApp } from '../design/IconaApp'
import {useEffect,useMemo,useRef,useState, type DragEvent} from 'react'
import {durataDaFine,minuteTime,oraFineAttivita} from './orariAttivita'
import {propostaDaAttivita,type PropostaAttivita} from '../engines/rapportini/daAttivita'
import DettaturaNote from './DettaturaNote'
import {ClipboardList,CalendarDays,Columns3,ListChecks,Plus,ChevronLeft,ChevronRight,Check,X,Trash2,Search,CalendarOff,Users,GripVertical,Clock3,TriangleAlert,UserRoundPlus} from 'lucide-react'
import {localDay,move,members,priorities,read,shift,start,statuses,week,type Task} from './attivitaModel'
import './attivita.css'
import CrewFields,{workerLabel,collisionNotes,CollisionWarning} from './CrewFields'
import WeekComparison from './WeekComparison'
import {useFestivi} from '../schedule/Festivi'
import {hoursText,type ActualHours} from './planningHours'
import {addToTeam,assignedTo,clashMap,interval,personMinutes,relocate} from './teamPlan'
import './teamPlan.css'
import {asTask,asItem} from './agenda/bridge'
import {useAgendaSync} from './agenda/useAgendaSync'
import SyncBar from './agenda/SyncBar'
import {duplicateNotice,duplicateTask} from './agenda/absence'

type Entry={id?:string;nome:string;stato?:string}
type Drag={kind:'worker';person:string}|{kind:'task';task:Task;row:string}
type Props={
 reportOpen?:boolean
 openReport?:(task:Task,proposta:PropostaAttivita)=>boolean
 actuals?:ActualHours[];focusId?:string;initialSite?:string;openSite?:(id:string)=>void;openAgenda?:(id:string)=>void;user:string|null;cantieri:Entry[];operai:Entry[]}
const tabs=['Giornata','Bacheca','Squadre']
const fmt=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short'})
const initials=(s:string)=>s.split(/\s+/).slice(0,2).map(p=>p[0]).join('').toUpperCase()
const options=(a:string[])=>a.map((s,i)=><option key={i} value={i}>{s}</option>)
const entries=(list:Entry[])=>list.filter(t=>t.id).map(t=><option key={t.id} value={t.id}>{t.nome}</option>)
const code=(s:string)=>Array.from(s).reduce((a,c)=>a+c.charCodeAt(0),0)%5

export default function AttivitaPanel(props:Props){
 if(!props.user)return <p>Accedi per aprire le attività personali.</p>
 return <Session key={props.user} {...props} user={props.user}/>
}

function Session(props:Props & {user:string}){
 const sync=useAgendaSync(props.user)
 if(!sync.ready)return <p>Caricamento attività…</p>
 return <Workspace key={JSON.stringify([props.focusId,props.initialSite])} {...props} sync={sync} storageKey={'artecna.activities.a2.'+props.user}/>
}

function loadLocal(storageKey:string){
 try{
  const tasks=read(localStorage.getItem(storageKey)).filter(t=>!localStorage.getItem(storageKey+'.sent.'+t.id)).map(t=>({...t,source:undefined}))
  return {tasks,warning:''}
 }catch{return {tasks:[],warning:'Archivio A2 non leggibile. Originale conservato.'}}
}

function Workspace({storageKey,actuals,openReport,reportOpen,cantieri,operai,sync,focusId,initialSite,openSite,openAgenda}:Props & {storageKey:string;sync:ReturnType<typeof useAgendaSync>}){
 const [local]=useState(()=>loadLocal(storageKey))
 const [initial]=useState(()=>focusId?sync.items.find(a=>a.id===focusId):undefined)
 const [view,setView]=useState(()=>initial?0:initialSite?1:window.innerWidth<768?0:2)
 const [today,setToday]=useState(localDay)
 const [day,setDay]=useState(initial?.data||today)
 const data=useMemo(()=>sync.items.map(asTask),[sync.items])
 const clashes=useMemo(()=>clashMap(data),[data])
 const [onlyClashes,filterClashes]=useState(false)
 const [legacy,setLegacy]=useState<Task[]>(local.tasks)
 const error=sync.blocked||sync.conflicts.length?sync.message:''
 const [notice,setNotice]=useState(focusId&&!initial?'Attività non disponibile.':local.warning)
 const [draft,setDraft]=useState<Task|null>(()=>initial?asTask(initial):null)
 const [previous,setPrevious]=useState<Task|null>(null)
 const [dictating,setDictating]=useState(false)
 const [endInput,setEndInput]=useState<string|null>(null)
 const [reportIssue,setReportIssue]=useState('')
 const endTime=draft?oraFineAttivita(draft.time,draft.minutes):''
 const validTime=!!draft&&!!endTime&&endInput===null&&(draft.minutes>0||
   (!!draft.source&&!draft.absence&&draft.minutes===0))
 const duplicate=draft?duplicateTask(draft,data):undefined
 const [site,setSite]=useState(initialSite||'*'), [who,setWho]=useState('*'), [q,setQ]=useState('')
 const [priority,setPriority]=useState(-1), [bucket,setBucket]=useState(0), [lane,setLane]=useState(0)

 const dragging=useRef<Drag|null>(null)
 const dialog=useRef<HTMLDialogElement>(null)
 const workers=operai.filter(o=>o.id&&o.stato!=='sospeso')
 const siteName=(id:string)=>id?cantieri.find(c=>c.id===id)?.nome||'Cantiere non disponibile':'Generale'
 const workerName=(id:string)=>workerLabel(id,operai)
 const teamName=(t:Task)=>members(t).map(workerName).join(', ')||'Da assegnare'
 const days=week(day)
 const {festa,id,luogo}=useFestivi(site==='*'?'':site)
 const festaGiorno=festa(day)
 const current=day===today?'Oggi':fmt(day)
 const titoloGiorno=festaGiorno?<span className="ao-festivo" title={festaGiorno}>{current}</span>:current
 const settimana=days.map(d=>({d,nome:festa(d)}))
 const dataScheda=(task:Task)=>{
  const nome=festa(task.day,task.site)
  return nome?<span className="ao-festivo" title={nome}>{fmt(task.day)} · {nome}</span>:fmt(task.day)
 }
 const resetFilters=()=>{setQ('');setSite('*');setWho('*');setPriority(-1);filterClashes(false)}
 useEffect(()=>{
  const timer=setInterval(()=>setToday(localDay()),60000)
  return ()=>clearInterval(timer)
 },[])
 useEffect(()=>{
  if(!draft||reportOpen){dialog.current?.close();return}
  if(!dialog.current?.open)dialog.current?.showModal()
 },[draft,reportOpen])
 function changeStart(t:Task,value:string){
  const time=minuteTime(value)
  setReportIssue('')
  if(endInput===null){setDraft({...t,time});return}
  const minutes=durataDaFine(time,endInput)
  if(minutes)setEndInput(null)
  setDraft({...t,time,minutes})
 }
 function changeEnd(t:Task,value:string){
  const end=minuteTime(value)
  const minutes=durataDaFine(t.time,end)
  setEndInput(minutes?null:end)
  setReportIssue('')
  setDraft({...t,minutes})
 }
 function changeDuration(t:Task,minutes:number){
  setEndInput(null)
  setReportIssue('')
  setDraft({...t,minutes})
 }
 function createReport(t:Task){
  if(!openReport||reportOpen||t.absence||disabled||dictating)return
  if(!validTime||!t.day||t.minutes<=0){setReportIssue('Controlla il giorno e gli orari.');return}
  if(!navigator.onLine){setReportIssue('Riconnettiti per controllare i rapportini già presenti. La scheda rimane aperta.');return}
  try{
   const proposta=propostaDaAttivita(t,operai)
   if(!openReport(t,proposta)){setReportIssue('Completa o chiudi il rapportino già aperto prima di proseguire.');return}
   setReportIssue('')
   dialog.current?.close()
  }catch(e){setReportIssue(e instanceof Error?e.message:'Impossibile preparare la bozza.')}
 }
 async function write(t:Task){
  return sync.commit(asItem(t,cantieri))
 }
 async function transfer(t:Task){
  if(!navigator.onLine||!confirm('Trasferire questa attività in Agenda per il tuo account?'))return
  if(await write(t)){
   setLegacy(prev=>prev.filter(item=>item.id!==t.id))
   try{localStorage.setItem(storageKey+'.sent.'+t.id,'1')}catch{setNotice('Trasferita. Copia originale conservata.')}
  }
 }
 function create(status=0,worker=who==='*'?'':who,date=day,absence=false){
  sync.setIssue("");setNotice('')
  setDraft({id:crypto.randomUUID(),title:absence?'Indisponibilità':'',day:date,
   time:absence?'00:00':'08:00',minutes:absence?1440:60,site:absence||site==='*'?'':site,
   worker:workers.some(w=>w.id===worker)?worker:'',crew:[],absence,status,priority:absence?0:Math.max(priority,0),notes:'',steps:[]})
 }
 function edit(t:Task){setEndInput(null);setReportIssue('');sync.setIssue("");setNotice('');setDraft(t)}
 function close(){setEndInput(null);setReportIssue('');dialog.current?.close();setDraft(null);setPrevious(null);setNotice('');sync.setIssue('')}
 function showExisting(){
  if(!draft||!duplicate)return
  setPrevious(draft)
  edit(duplicate)
  dialog.current?.scrollTo?.(0,0)
 }
 async function submit(input:Task){
  if(dictating||reportOpen||disabled||endInput!==null)return
  const time=minuteTime(input.time)
  if(!time){setNotice('Inserisci l’orario di inizio con ore e minuti.');return}
  const t={...input,time}
  if(duplicateTask(t,data))return
  if(!t.worker&&(t.absence||t.crew?.length)){setNotice('Scegli un operaio prima di salvare.');return}
  if(!t.title.trim()||!t.day||!Number.isInteger(t.minutes)||t.minutes<0||(!t.minutes&&(!t.source||t.absence))||start(t)+t.minutes>1440){
   setNotice('Controlla il titolo e gli orari. Il lavoro deve terminare entro la giornata.');return
  }
  const task=move({...t,title:t.title.trim(),steps:t.steps.filter(s=>s.title.trim())},t.status)
  if(await write(task)){
   setDay(task.day);setLane(task.status);setBucket(0);resetFilters();if(initialSite&&task.site===initialSite)setSite(initialSite);if(task.absence&&view===1)setView(2);close()
   setNotice(collisionNotes(task,data,operai).length?'Orari sovrapposti. Controlla la programmazione in Squadre.':'')
  }
 }
 const disabled=!!error||sync.busy||!sync.ready
 const filtered=data.filter(t=>(site==='*'||t.site===site)&&(who==='*'||assignedTo(t,who))&&(priority<0||priority===t.priority)&&
  [t.title,siteName(t.site),teamName(t),t.notes].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
  .sort((a,b)=>a.day.localeCompare(b.day)||a.time.localeCompare(b.time)||b.priority-a.priority)
 const sorted=filtered.filter(t=>!t.absence)
 const absences=filtered.filter(t=>t.absence&&t.day===day)
 const groups=[sorted.filter(t=>t.day===day),sorted.filter(t=>t.day<today&&t.status!==3),sorted.filter(t=>t.day>today&&t.status!==3),sorted.filter(t=>t.status===3)]
 const daily=groups[0]
 const done=daily.filter(t=>t.status===3).length
 const buckets=[titoloGiorno,'In ritardo','Prossimi giorni','Completate']
 const inWeek=filtered.filter(t=>days.includes(t.day))
 const hasClash=(t:Task)=>who==='*'?clashes.has(t.id):clashes.get(t.id)?.has(who)
 const issues=inWeek.filter(hasClash)
 const shown=onlyClashes?issues:inWeek
 const assigned=Array.from(new Set(shown.filter(t=>!t.absence).flatMap(members)))
 const unassigned=filtered.filter(t=>days.includes(t.day)&&!members(t).length&&!t.absence)
 const rows=Array.from(new Set([...workers.map(w=>w.id!),...inWeek.flatMap(members),''])).filter(id=>who==='*'||who===id)
 const notes=draft?collisionNotes(draft,data,operai):[]
 function beginDrag(e:DragEvent,drag:Drag){
  if(disabled){e.preventDefault();return}
  dragging.current=drag
  e.dataTransfer.effectAllowed=drag.kind==='worker'?'copy':'move'
  e.dataTransfer.setData('text/plain',drag.kind==='worker'?workerName(drag.person):drag.task.title)
 }
 function dropTarget(kind:Drag['kind'],apply:(drag:Drag)=>void){
  return {
   onDragOver:(e:DragEvent)=>{
    if(dragging.current?.kind!==kind)return
    e.preventDefault();e.stopPropagation()
    e.dataTransfer.dropEffect=kind==='worker'?'copy':'move'
    e.currentTarget.classList.add('a4-over')
   },
   onDragLeave:(e:DragEvent)=>e.currentTarget.classList.remove('a4-over'),
   onDrop:(e:DragEvent)=>{
    e.currentTarget.classList.remove('a4-over')
    const drag=dragging.current
    if(drag?.kind!==kind)return
    e.preventDefault();e.stopPropagation();dragging.current=null
    if(!disabled)apply(drag)
   }
  }
 }
 function dropCell(id:string,d:string){
  return dropTarget('task',drag=>{
   if(drag.kind!=='task')return
   if(id!==drag.row&&id&&!workers.some(o=>o.id===id)){setNotice('Scegli un operaio attivo.');return}
   const updated=relocate(drag.task,drag.row,id,d)
   if(!updated){
    if(drag.row!==id)setNotice('Apri la scheda per modificare la squadra senza perdere assegnazioni.')
    return
   }
   edit(updated)
   setNotice('Controlla la nuova assegnazione prima di salvare.'+(members(updated).length>1?' Il giorno e gli orari valgono per tutta la squadra.':''))
  })
 }
 function card(t:Task,row=''){
  const n=t.steps.filter(s=>s.done).length
  const team=members(t)
  const festivoScheda=view===2&&t.site&&t.site!==id?festa(t.day,t.site):''
  const alert=view===2?clashes.get(t.id)?.has(row):clashes.has(t.id)
  return <button type="button" data-guida="at-scheda" className="act-card" data-tone={code(t.site)} key={t.id} data-away={!!t.absence}
   draggable={view!==0&&!disabled} onDragStart={e=>beginDrag(e,{kind:'task',task:t,row})} onDragEnd={()=>{dragging.current=null}}
   {...dropTarget('worker',drag=>{
    if(drag.kind!=='worker')return
    const next=addToTeam(t,drag.person)
    if(!next){setNotice(t.absence?'Un’indisponibilità riguarda un solo operaio.':'Operaio già assegnato.');return}
    edit(next);setNotice('Conferma l’aggiunta di '+workerName(drag.person)+' alla scheda.')
   })} onClick={()=>edit(t)}>
   <strong>{t.absence?'Indisponibilità':t.site?siteName(t.site):t.source?.collegamento?.etichetta||"Generale"}</strong>
   {t.priority>0&&t.status!==3&&<em>{priorities[t.priority]}</em>}
   {(!t.absence||t.title!=='Indisponibilità')&&<b>{t.title}</b>}
   <small>{view!==2&&<>{dataScheda(t)} · </>}{interval(t)}</small>
   {festivoScheda&&festivoScheda!==festa(t.day)&&<small><span className="ao-festivo" title={festivoScheda}>{festivoScheda}</span></small>}
   {view!==2&&<small>{teamName(t)}</small>}
   {!t.absence&&view!==1&&<small className="a4-cardstate">{statuses[t.status]}{team.length>1&&<span title={teamName(t)}><Users/>{team.length}</span>}</small>}
   {t.steps.length>0&&view!==2&&<span className="act-row"><progress max={t.steps.length} value={n}/><small>{n}/{t.steps.length}</small></span>}
   {alert&&<em>Orari sovrapposti</em>}
  </button>
 }
 const msg=error||sync.issue||notice
 const existing=draft?.source
 return <section className="act2" data-guida-scope="attivita" data-festivi-cantiere={id} hidden={reportOpen}>
  <header className="act-row a4-heading"><div><h2><IconaApp nome="ListTodo" /> Attività</h2><small>Programmazione condivisa con Agenda</small></div>
   <div className="act-row"><button disabled={disabled||!workers.length} data-guida="at-assenza" onClick={()=>create(0,who,day,true)}><CalendarOff/>Indisponibilità</button>
   <button className="act-primary" disabled={disabled} data-guida="at-nuova" onClick={()=>create(view===1?lane:0)}><Plus/>Nuova attività</button></div></header>
  <SyncBar sync={sync} workers={operai}/>
  {legacy.length>0&&<details><summary>Archivio A2 · {legacy.length} voci locali da verificare</summary>
   {legacy.map(t=><div key={t.id} className="act-row">{dataScheda(t)} · {t.title} · {siteName(t.site)}
   {data.some(a=>a.id===t.id)?<b>Stesso ID presente in Agenda · verifica</b>:<button disabled={sync.busy||!sync.ready} data-guida="at-trasferisci" onClick={()=>void transfer(t)}>Trasferisci</button>}</div>)}
  </details>}
  {site!=='*'&&site&&openSite&&cantieri.some(s=>s.id===site)&&<button data-guida="at-apri-cantiere" onClick={()=>openSite(site)}>Scheda · {siteName(site)}</button>}
  <div className="act-row a4-switch"><div className="act-tabs">{[ListChecks,Columns3,CalendarDays].map((Icon,i)=><button key={i} data-guida={['at-giornata','at-bacheca','at-squadre'][i]} aria-pressed={i===view} onClick={()=>{setView(i);setBucket(0);filterClashes(false)}}><Icon/>{tabs[i]}</button>)}</div>
  {view!==1&&<div className="act-row act-dates">
   <button data-guida="at-indietro" aria-label="Indietro" onClick={()=>{setDay(shift(day,view===2?-7:-1));setBucket(0)}}><ChevronLeft/></button>
   <input data-guida="at-periodo" aria-label="Data" type="date" value={day} onChange={e=>{if(e.target.value){setDay(e.target.value);setBucket(0)}}}/>
   <button data-guida="at-avanti" aria-label="Avanti" onClick={()=>{setDay(shift(day,view===2?7:1));setBucket(0)}}><ChevronRight/></button>
   <button data-guida="at-oggi" onClick={()=>{setDay(today);setBucket(0)}}>Oggi</button>
  </div>}
  </div>
  {view===0&&festaGiorno&&<small aria-live="polite"><span className="ao-festivo" title={festaGiorno}>{fmt(day)} · {festaGiorno}</span>{luogo&&' · '+luogo}</small>}
  {view===0&&<div className="act-stats">{groups.map((g,i)=><button key={i} data-tone={[0,4,2,3][i]} data-guida="at-gruppo" data-festivo={i===0&&festaGiorno?festaGiorno:undefined} aria-pressed={bucket===i} onClick={()=>setBucket(i)}>{buckets[i]}<b>{g.length}</b></button>)}</div>}
  <div className="act-tools">
   <label><Search/><input type="search" data-guida="at-cerca" aria-label="Cerca attività" placeholder="Cerca attività…" value={q} onChange={e=>setQ(e.target.value)}/></label>
   <select data-guida="at-filtro-cantiere" aria-label="Cantiere" value={site} onChange={e=>setSite(e.target.value)}><option value="*">Tutti i cantieri</option><option value="">Generale</option>{entries(cantieri)}</select>
   <select data-guida="at-filtro-operaio" aria-label="Operaio" value={who} onChange={e=>setWho(e.target.value)}><option value="*">Tutta la squadra</option><option value="">Da assegnare</option>{entries(operai)}</select>
   <select data-guida="at-filtro-priorita" aria-label="Priorità" value={priority} onChange={e=>setPriority(+e.target.value)}><option value={-1}>Tutte le priorità</option>{options(priorities)}</select>
   {(q||site!=='*'||who!=='*'||priority!==-1||onlyClashes)&&<button data-guida="at-azzera" onClick={resetFilters}>Azzera filtri</button>}
  </div>
  {!draft&&notice&&<p role="status">{notice}</p>}
  {view===0&&<div className="act-split"><div><h3>{buckets[bucket]}</h3>
   {groups[bucket].map(t=><div key={t.id} className="act-row act-entry"><button disabled={disabled} data-guida="at-completa" className="act-check" aria-label={t.status===3?'Riapri':'Completa'} aria-pressed={t.status===3} onClick={()=>write(move(t,t.status===3?0:3))}>{t.status===3&&<Check/>}</button>{card(t)}</div>)}
   {!groups[bucket].length&&<p>Nessuna attività per questa selezione.</p>}
   {bucket===0&&!!absences.length&&<><h3>Indisponibilità · {absences.length}</h3>{absences.map(a=>card(a))}</>}</div>
   <aside><div data-guida="at-totale" className="act-total"><b>{current} · {done} di {daily.length} completate</b><progress value={done} max={daily.length||1}/></div>
    <h3>Ore previste · {titoloGiorno}</h3>{rows.map(id=><button data-guida="at-ore" className="act-hours" key={id} onClick={()=>setWho(who===id?'*':id)}>{workerName(id)} <b>{hoursText(personMinutes(daily,id))}</b></button>)}</aside>
  </div>}
  {view===1&&<>
   <div className="act-tabs act-only">{['Da fare','In corso','Attesa','Fatte'].map((x,i)=><button key={x} data-guida="at-colonna" aria-pressed={lane===i} onClick={()=>setLane(i)}>{x} ({sorted.filter(t=>t.status===i).length})</button>)}</div>
   <div className="act-board">{statuses.map((x,i)=>{
    const a=sorted.filter(t=>t.status===i)
    return <div key={i} className={lane===i?'':'act-hide'} data-tone={i} {...dropTarget('task',drag=>{if(drag.kind==='task'&&drag.task.status!==i)void write(move(drag.task,i))})}>
     <h3>{i===3?'Completate':x} · {a.length}</h3>{a.map(t=>card(t))}<button disabled={disabled} className="act-add" data-guida="at-aggiungi" onClick={()=>create(i)}><Plus/>Aggiungi</button>
    </div>
   })}</div></>}
  {view===2&&<>
   <div className="a4-rollup">
    <div><small>Settimana</small><b>{fmt(days[0])} – {fmt(days[6])}</b></div>
    <div data-guida="at-ore-settimana"><small><Clock3/>{who===''?'Ore da assegnare':'Ore assegnate'}</small><b>{hoursText(personMinutes(shown,who))}</b></div>
    <div><small><Users/>Operai impegnati</small><b>{who==='*'?assigned.length:Number(assigned.includes(who))}</b></div>
    <button disabled={!!who&&who!=='*'} data-guida="at-da-assegnare" aria-pressed={who===''} onClick={()=>{setWho(who===''?'*':'');filterClashes(false)}}><UserRoundPlus/>Da assegnare <b>{unassigned.length}</b></button>
    <button data-guida="at-sovrapposte" aria-pressed={onlyClashes} data-alert={!!issues.length} disabled={!onlyClashes&&!issues.length} onClick={()=>filterClashes(!onlyClashes)}><TriangleAlert/>{onlyClashes?'Mostra tutto':'Schede in conflitto'} <b>{issues.length}</b></button>
   </div>
   <small className="a4-tip">{onlyClashes?'Sono visibili solo le schede in conflitto. ':''}Le ore sommano i turni di ciascun operaio, anche se sovrapposti. Le assenze sono escluse.</small>
   <small className="a4-tip">
    <span className="ao-festivo">Domeniche e festivi</span>{luogo&&' · '+luogo}
    {settimana.filter(({nome})=>nome&&nome!=='Domenica').map(({d,nome})=>
     <span key={d} className="ao-festivo" title={nome}> · {fmt(d)} · {nome}</span>)}
   </small>
   <div className="act-tabs act-only">{settimana.map(({d,nome})=>
    <button key={d} data-guida="at-giorno-squadre" data-festivo={nome||undefined} title={nome||undefined}
      aria-label={fmt(d)+(nome?' · '+nome:'')} aria-pressed={day===d} onClick={()=>setDay(d)}>
      <span className={nome?'ao-festivo':undefined} style={nome?undefined:{color:'inherit'}}>{fmt(d).slice(0,2)}<br/>{+d.slice(-2)}</span>
    </button>)}</div>
   <div className="act-scroll"><div className="act-grid">
    <div className="a4-col">Squadra<small>Ore settimanali</small></div>
    {settimana.map(({d,nome})=><button key={d} data-guida="at-apri-giorno"
      data-festivo={nome||undefined} title={nome||undefined} aria-pressed={day===d} className={'a4-col '+(day===d?'':'act-hide')}
      onClick={()=>{setDay(d);setView(0);setBucket(0);filterClashes(false)}}>
      {nome?<span className="ao-festivo">{fmt(d)} · {nome}</span>:fmt(d)}
      <small>{hoursText(personMinutes(shown.filter(t=>t.day===d),who))}</small>
    </button>)}
    {rows.map(id=>{
     const items=shown.filter(t=>assignedTo(t,id))
     const enabled=!id||workers.some(w=>w.id===id)
     if(onlyClashes&&!items.length)return null
     return <div className="act-crew" key={id}><div className="a4-person">
      <button data-guida="at-operaio" draggable={!!id&&enabled&&!disabled} onDragStart={e=>beginDrag(e,{kind:'worker',person:id})} onDragEnd={()=>{dragging.current=null}}
       title={id?'Trascina su una scheda per aggiungere alla squadra':'Filtra le attività da assegnare'}
       onClick={()=>setWho(who===id?'*':id)}><span>{id?initials(workerName(id)):<UserRoundPlus/>}</span>{id&&enabled&&<GripVertical/>}<b>{workerName(id)}</b></button>
      <small>{hoursText(personMinutes(items,id))}</small></div>
      {days.map(d=>{
       const assignments=items.filter(t=>t.day===d)
       return <div key={d} className={'a4-slot '+(day===d?'a4-current':'act-hide')} {...dropCell(id,d)}>
        {assignments.map(t=>card(t,id))}
        {enabled&&<button disabled={disabled} className="act-add" data-guida="at-aggiungi-turno" aria-label={'Aggiungi per '+workerName(id)+' '+fmt(d)} onClick={()=>create(0,id,d)}><Plus/></button>}
       </div>
      })}</div>
    })}
   </div></div>
   {!shown.length&&<p>Nessuna scheda per questa selezione.</p>}
   <small className="a4-hint">Trascina un nome su una scheda per aggiungere un operaio. Trascina la scheda per spostarla, poi conferma. Sul telefono aprila per modificare giorno e squadra.</small>
   <WeekComparison tasks={data} days={days} workers={operai} sites={cantieri} actuals={actuals} site={site} who={who}/>
  </>}
  {view===1&&<small>Trascina una scheda per cambiarne lo stato oppure aprila per modificarla.</small>}
  <dialog data-guida-scope="at-form" data-festivi-cantiere={draft?.site||''} ref={dialog} onCancel={close} aria-label={draft?.absence?'Indisponibilità':'Modifica attività'}>
   {draft&&<form onSubmit={e=>{e.preventDefault();submit(draft)}}>
    <div className="act-row" style={{flexWrap:'wrap'}}>
     <h3>{draft.absence?'Indisponibilità':existing?'Modifica attività':'Nuova attività'}</h3>
     <div className="act-row">
      <PulsanteGuida area="attivita" contesto="at-form" />
      <button type="button" data-guida="at-chiudi" aria-label="Chiudi" onClick={close}><X/></button>
     </div>
    </div>
    {notice&&<p role="status">{notice}</p>}
    {previous&&<div className="a41-return"><span>Stai consultando il permesso esistente.</span>
     <button type="button" disabled={sync.busy||dictating} data-guida="at-bozza" onClick={()=>{edit(previous);setPrevious(null)}}>Torna alla bozza</button>
    </div>}
    {existing&&<div className="act-row">
     {openAgenda&&<button type="button" disabled={dictating} data-guida="at-agenda" onClick={()=>{close();openAgenda(existing.id)}}>Apri in Agenda</button>}
     {openSite&&existing.collegamento?.tipo==='cantiere'&&cantieri.some(c=>c.id===existing.collegamento?.id)&&<button type="button" disabled={dictating} data-guida="at-apri-cantiere" onClick={()=>{close();openSite(existing.collegamento!.id!)}}>Scheda cantiere</button>}
    </div>}
    {existing?.collegamento&&existing.collegamento.tipo!=='cantiere'&&<small>Collegata a {existing.collegamento.etichetta}. Per cambiare collegamento usa Agenda.</small>}
    <label>Titolo<input data-guida="at-titolo" required maxLength={150} value={draft.title} onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
    {!draft.absence&&<>
     <label>Cantiere<select data-guida="at-cantiere" disabled={!!existing?.collegamento&&existing.collegamento.tipo!=='cantiere'} value={draft.site} onChange={e=>setDraft({...draft,site:e.target.value})}><option value="">Generale</option>{entries(cantieri)}{draft.site&&!cantieri.some(s=>s.id===draft.site)&&<option value={draft.site}>Non disponibile</option>}</select></label>
     <div className="act-pair">
     <label>Stato<select data-guida="at-stato" value={draft.status} onChange={e=>setDraft({...draft,status:+e.target.value})}>{options(statuses)}</select></label>
     <label>Priorità<select data-guida="at-priorita" value={draft.priority} onChange={e=>setDraft({...draft,priority:+e.target.value})}>{options(priorities)}</select></label>
     </div></>}
    <CrewFields workers={operai} worker={draft.worker} crew={draft.crew||[]} single={draft.absence}
     onChange={(worker,crew)=>setDraft({...draft,worker,crew})}/>
    <label>Giorno<input required type="date" data-guida="at-data" value={draft.day} onChange={e=>setDraft({...draft,day:e.target.value})}/></label>
    {draft.absence&&<label data-guida="at-intera" className="a4-all"><input type="checkbox" checked={draft.time==='00:00'&&draft.minutes===1440} onChange={e=>changeDuration({...draft,time:e.target.checked?'00:00':'08:00'},e.target.checked?1440:240)}/>Tutto il giorno</label>}
    {!(draft.absence&&draft.minutes===1440&&draft.time==='00:00')&&<>
     <div className="a42-orari">
      <label>Inizio<input required type="time" data-guida="at-inizio" value={draft.time} onChange={e=>changeStart(draft,e.target.value)}/></label>
      <label>Fine<input required type="time" data-guida="at-fine" value={endInput??(endTime==='24:00'?'00:00':endTime)}
       aria-invalid={endInput!==null} onChange={e=>changeEnd(draft,e.target.value)}/></label>
      <label>Durata (min)<input required data-guida="at-durata" type="number" min={existing&&!draft.absence?0:1} max={1440}
       value={endInput!==null?'':draft.minutes===0&&existing&&!draft.absence?0:draft.minutes||''}
       onChange={e=>changeDuration(draft,Number(e.target.value))}/></label>
     </div>
     <div className="a4-durations">{[60,120,240,360,480].map(n=><button type="button" key={n} data-guida={n===360?'at-6h':'at-rapida'}
      disabled={!draft.time||start(draft)+n>1440} aria-pressed={draft.minutes===n} onClick={()=>changeDuration(draft,n)}>{n/60} h</button>)}</div>
     <small aria-live="polite">{!draft.time?'Inserisci l’orario di inizio con ore e minuti.':
      endInput!==null?'Fine deve essere successiva a Inizio. Per mezzanotte scegli 00:00.':
      start(draft)+draft.minutes>1440?'La scheda deve terminare entro mezzanotte.':
      !validTime?'Indica la durata in minuti interi o scegli l’ora di fine.':
      interval(draft)+' · '+hoursText(draft.minutes)+(members(draft).length>1?' a persona · '+hoursText(personMinutes([draft]))+' in totale':'')}</small>
    </>}
    {duplicate?<aside className="a41-duplicate" role="alert">
     <strong>{duplicateNotice}</strong>
     <span>{workerName(duplicate.worker)} · {dataScheda(duplicate)} · {interval(duplicate)}</span>
     <span>Esiste già «{duplicate.title}». Per modificare il permesso apri la scheda salvata, oppure cambia giorno, operaio o orario.</span>
     <button type="button" disabled={sync.busy||dictating} data-guida="at-esistente" onClick={showExisting}>Apri esistente</button>
    </aside>:<CollisionWarning notes={notes}/>}
    <label>Note<textarea data-guida="at-note" value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></label>
    <DettaturaNote key={draft.id} disabled={disabled||reportOpen} onActiveChange={setDictating}
     onText={chunk=>setDraft(prev=>prev&&prev.id===draft.id?
      {...prev,notes:prev.notes+(prev.notes&&!/\s$/.test(prev.notes)?' ':'')+chunk}:prev)}/>
    {!draft.absence&&<><b>Passaggi</b>
    {draft.steps.map((s,i)=><div className="act-row" key={i}>
     <input data-guida="at-spunta" aria-label={'Completato '+(i+1)} type="checkbox" checked={s.done} onChange={e=>setDraft({...draft,status:draft.status===3&&!e.target.checked?1:draft.status,steps:draft.steps.map((a,j)=>j===i?{...s,done:e.target.checked}:a)})}/>
     <input data-guida="at-testo" aria-label={'Passaggio '+(i+1)} value={s.title} onChange={e=>setDraft({...draft,steps:draft.steps.map((a,j)=>j===i?{...s,title:e.target.value}:a)})}/>
     <button type="button" data-guida="at-togli" aria-label="Rimuovi passaggio" onClick={()=>setDraft({...draft,steps:draft.steps.filter((_,j)=>i!==j)})}><X/></button>
    </div>)}
    <button type="button" data-guida="at-passaggio" onClick={()=>setDraft({...draft,steps:[...draft.steps,{title:'',done:false}]})}><Plus/>Passaggio</button>
    {draft.status===3&&<small>Al salvataggio tutti i passaggi saranno completati.</small>}</>}
    {msg&&msg!==notice&&!(duplicate&&msg.startsWith(duplicateNotice))&&<p role="alert">{msg}</p>}
    {reportIssue&&<p role="alert">{reportIssue}</p>}
    {!draft.absence&&openReport&&<small id="a42-info">Crea rapportino apre una bozza modificabile. L’attività si salva separatamente.</small>}
    <div className="act-row a4-footer">{existing&&<button type="button" disabled={disabled||dictating||!!duplicate} data-guida="at-elimina" onClick={async()=>{if(window.confirm('Eliminare anche da Agenda e dagli altri dispositivi?')&&await sync.commit(existing,true))close()}}><Trash2/>Elimina</button>}
     <button className="act-primary" data-guida="at-salva" type="submit" disabled={disabled||dictating||!!duplicate||!validTime}>{duplicate?'Permesso già presente':notes.length?'Salva comunque':draft.absence?'Salva indisponibilità':'Salva attività'}</button>
     {!draft.absence&&openReport&&<button type="button" data-guida="at-rapportino" className="a42-report" aria-describedby="a42-info"
      disabled={disabled||dictating||!validTime||!draft.day||!draft.minutes} onClick={()=>createReport(draft)}>
       <ClipboardList aria-hidden="true"/>Crea rapportino
     </button>}
    </div>
   </form>}
  </dialog>
 </section>
}
