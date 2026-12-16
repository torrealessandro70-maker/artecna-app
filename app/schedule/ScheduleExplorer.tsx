'use client'
import { useId, useState, useSyncExternalStore, type ReactNode } from 'react'
import { filterItems, italianDate, monthDays, readScheduleView, type ScheduleItem } from './presentation'
import './schedule.css'
const changeEvent = 'artecna-schedule-view'
function subscribe(notify: () => void) { window.addEventListener('storage',notify); window.addEventListener(changeEvent,notify); return () => { window.removeEventListener('storage',notify); window.removeEventListener(changeEvent,notify) } }
const serverView = () => 'list' as const
export default function ScheduleExplorer({ items, metrics = items, today, kind, focusId, children }: { items: ScheduleItem[]; metrics?: ScheduleItem[]; today: string; kind: 'agenda' | 'fiscal'; focusId?: string; children: (ids: Set<string>) => ReactNode }) {
  const [sessionView,setSessionView]=useState<'list'|'calendar'>('list')
  const key='artecna.schedule.'+kind+'.view.v1'
  const storedView=useSyncExternalStore(subscribe,()=>{try{return readScheduleView(localStorage.getItem(key))}catch{return sessionView}},serverView)
  const view=focusId?'list':storedView
  const [month,setMonth]=useState(today.slice(0,7)),[from,setFrom]=useState(''),[to,setTo]=useState(''),[category,setCategory]=useState(''),[status,setStatus]=useState(''),[site,setSite]=useState(''),[day,setDay]=useState('')
  const prefix=useId(),visible=focusId?items:filterItems(items,{from,to,category,status,site,day}),calendar=filterItems(items,{from,to,category,status,site,day:''})
  const ids=new Set(visible.map(row=>row.id)),days=monthDays(month),offset=days.length?(new Date(days[0]+'T12:00:00Z').getUTCDay()+6)%7:0
  const selectView=(next:'list'|'calendar')=>{setSessionView(next);try{localStorage.setItem(key,JSON.stringify(next))}catch{/* Session remains usable without local storage. */}window.dispatchEvent(new Event(changeEvent))}
  const moveMonth=(delta:number)=>{const date=new Date(month+'-01T12:00:00Z');if(!Number.isNaN(date.getTime())){date.setUTCMonth(date.getUTCMonth()+delta);setMonth(date.toISOString().slice(0,7));setDay('')}}
  return <section className="ao-schedule-explorer" aria-label="Esplora scadenze e attività">
    <dl className="ao-schedule-kpis">{['Superate','Imminenti','Future','Completate'].map(label=><div key={label} data-bucket={label}><dt>{label}</dt><dd>{metrics.filter(item=>item.bucket===label).length}</dd></div>)}</dl>
    <p className="ao-schedule-help">Indicatori dell’insieme ricevuto prima dei filtri grafici: numero di voci, non pagamenti. {kind==='fiscal'?'Imminenti: oggi ed entro 30 giorni secondo le evidenze canoniche. Il filtro operativo “Mostra scadenze” continua a delimitare l’elenco. Nessun filtro cantiere disponibile in questa sorgente.':'Imminenti: oggi e domani. Il filtro cantiere riguarda solo collegamenti di tipo Cantiere già presenti.'}</p>
    <div className="ao-schedule-toolbar" role="group" aria-label="Vista scadenze"><button type="button" disabled={!!focusId} aria-pressed={view==='list'} onClick={()=>selectView('list')}>Elenco</button><button type="button" disabled={!!focusId} aria-pressed={view==='calendar'} onClick={()=>selectView('calendar')}>Calendario</button></div>
    {focusId&&<p role="status">Collegamento diretto attivo: filtri grafici sospesi per conservare la destinazione originale.</p>}
    <fieldset className="ao-schedule-filters" disabled={!!focusId}><legend>Filtri di consultazione</legend><label>Dal<input type="date" value={from} onChange={event=>setFrom(event.target.value)}/></label><label>Al<input type="date" value={to} onChange={event=>setTo(event.target.value)}/></label>
      {[{label:'Categoria',value:category,set:setCategory,options:items.map(item=>item.category)},{label:'Stato',value:status,set:setStatus,options:items.map(item=>item.status)},...(kind==='agenda'?[{label:'Cantiere collegato',value:site,set:setSite,options:items.flatMap(item=>item.site?[item.site]:[])}]:[])].map(filter=><label key={filter.label}>{filter.label}<select aria-label={filter.label} value={filter.value} onChange={event=>filter.set(event.target.value)}><option value="">Tutti</option>{[...new Set(filter.options)].sort().map(option=><option key={option}>{option}</option>)}</select></label>)}
      <button type="button" onClick={()=>{setFrom('');setTo('');setCategory('');setStatus('');setSite('');setDay('')}}>Azzera filtri</button></fieldset>
    {from&&to&&from>to&&<p role="alert">Periodo non valido: la data iniziale supera quella finale.</p>}
    {view==='calendar'&&<div className="ao-schedule-calendar"><div className="ao-schedule-toolbar"><button type="button" aria-label="Mese precedente" onClick={()=>moveMonth(-1)}>‹</button><label htmlFor={prefix+'-month'}>Mese</label><input id={prefix+'-month'} type="month" value={month} onChange={event=>{setMonth(event.target.value);setDay('')}}/><button type="button" aria-label="Mese successivo" onClick={()=>moveMonth(1)}>›</button></div><div className="ao-schedule-week" aria-hidden="true">{['Lun','Mar','Mer','Gio','Ven','Sab','Dom'].map(label=><span key={label}>{label}</span>)}</div><div className="ao-schedule-days">{Array.from({length:offset},(_,i)=><span key={'blank'+i}/>)}{days.map(date=>{const count=calendar.filter(item=>item.date===date).length;return <button key={date} type="button" aria-pressed={day===date} aria-label={italianDate(date)+': '+count+' voci'} onClick={()=>setDay(day===date?'':date)}><span>{Number(date.slice(8))}</span><small>{count?count+' voci':'—'}</small></button>})}</div><p>{day?'Giorno selezionato: '+italianDate(day):'Seleziona un giorno per consultare le registrazioni originali sotto il calendario.'}</p></div>}
    <p role="status" className="ao-schedule-help">{visible.length} voci visibili · nessuna modifica alle sorgenti</p>{visible.length?children(ids):<p>Nessuna voce per i filtri di consultazione. Nessuna scadenza è stata modificata.</p>}
  </section>
}
