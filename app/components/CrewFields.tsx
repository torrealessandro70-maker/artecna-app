'use client'

import {useId, useState} from 'react'
import {collaborators, conflicts, members, type Task} from './attivitaModel'
import './crewFields.css'

export type WorkerOption={id?:string;nome:string;stato?:string}
type Props={
  workers:WorkerOption[]
  worker:string
  crew:string[]
  onChange:(worker:string,crew:string[])=>void
  single?:boolean
}

export function workerLabel(id:string,workers:WorkerOption[]){
  if(!id)return 'Da assegnare'
  const person=workers.find(o=>o.id===id)
  return person ? person.nome+(person.stato==='sospeso'?' (sospeso)':'') : 'Operaio non disponibile'
}

export function collisionNotes(task:Task,others:Task[],workers:WorkerOption[]){
  const team=new Set(members(task))
  return conflicts(task,others).map(other=>{
    const names=members(other).filter(id=>team.has(id)).map(id=>workerLabel(id,workers))
    return [names.join(', '),other.time,other.absence?'Indisponibilità':other.title].join(' · ')
  })
}

export function CollisionWarning({notes}:{notes?:string[]}){
  if(!notes?.length)return null
  return <aside data-guida="at-conflitto" className="a4-warning" aria-live="polite">
    <strong>Orari sovrapposti</strong>
    <ul>{notes.map((text,i)=><li key={i}>{text}</li>)}</ul>
  </aside>
}

export default function CrewFields({workers,worker,crew,onChange,single=false}:Props){
  const [query,search]=useState('')
  const helpId=useId()
  const extras=single?[]:collaborators(worker,crew)
  const active=new Set(workers.filter(o=>o.id&&o.stato!=='sospeso').map(o=>o.id!))
  const options=Array.from(new Set([...extras,...active])).filter(id=>id!==worker)
  const filtered=options.filter(id=>options.length<=8||extras.includes(id)||workerLabel(id,workers).toLowerCase().includes(query.trim().toLowerCase()))
  function lead(next:string){
    if(single)return onChange(next,[])
    const swap=extras.includes(next)&&active.has(worker)
    onChange(next,collaborators(next,swap?[worker,...extras]:extras))
  }
  return <fieldset className="a4-crew">
    <legend>{single?'Indisponibilità':'Squadra'}</legend>
    <label className="a4-lead">{single?'Operaio':'Responsabile'}
      <select data-guida="at-responsabile" value={worker} required={single||extras.length>0} onChange={e=>lead(e.target.value)}
        aria-describedby={!single&&extras.length?helpId:undefined}>
        <option value="" disabled={single||extras.length>0}>{single?'Scegli un operaio':'Da assegnare'}</option>
        {worker&&!active.has(worker)&&<option value={worker}>{workerLabel(worker,workers)}</option>}
        {Array.from(active).map(id=><option key={id} value={id}>{workerLabel(id,workers)}</option>)}
      </select>
    </label>
    {worker&&!active.has(worker)&&<small>L’operaio selezionato non è attivo. Se lo sostituisci verrà rimosso dalla scheda.</small>}
    {!single&&extras.length>0&&<small id={helpId}>Per lasciare la scheda da assegnare, togli prima i collaboratori.</small>}
    {!single&&(worker||extras.length>0)&&options.length>0&&<>
      <div className="a4-crew-caption">
        <b>Altri operai</b>
        <span>{extras.length+(worker?1:0)} in squadra</span>
      </div>
      {options.length>8&&<input type="search" data-guida="at-cerca-collaboratore" aria-label="Cerca collaboratore" value={query} onChange={e=>search(e.target.value)} placeholder="Cerca per nome"/>}
      <div className="a4-crew-list">
        {filtered.map(id=>{
          const selected=extras.includes(id)
          return <label key={id} data-guida="at-collaboratore" className="a4-check" data-selected={selected}>
            <input type="checkbox" checked={selected} onChange={()=>
              onChange(worker,selected?extras.filter(o=>o!==id):[...extras,id])}/>
            <span>{workerLabel(id,workers)}</span>
          </label>
        })}
        {!filtered.length&&<small>Nessun operaio corrisponde alla ricerca.</small>}
      </div>
    </>}
    {!single&&!worker&&!extras.length&&active.size>1&&<small>Seleziona un responsabile per aggiungere altri operai.</small>}
    {!active.size&&<small>Nessun operaio attivo disponibile.</small>}
  </fieldset>
}
