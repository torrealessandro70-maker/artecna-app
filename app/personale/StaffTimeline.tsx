'use client';
import DateLabel from '../design/final/DateLabel';
import{useMemo,useState}from'react';
import{groupPresence,day,type Presence}from'./presentation';
import {useFestivi} from '../schedule/Festivi';
import'./staff.css';
export default function StaffTimeline({rows,from,to,site,hours,cost,formatMoney}:{rows:readonly Presence[];from:string;to:string;site:string;hours:(r:Presence)=>number;cost:(r:Presence)=>number;formatMoney:(n:number)=>string}){
 const {festa,luogo,id}=useFestivi(undefined,site);
 const[worker,setWorker]=useState(''),[selected,setSelected]=useState('');const filtered=useMemo(()=>rows.filter(r=>(!worker||r.operaio_nome===worker)&&(!from||!day(r.data)||String(r.data)>=from)&&(!to||!day(r.data)||String(r.data)<=to)&&(!site||r.cantiere===site)),[rows,worker,from,to,site]);const model=useMemo(()=>groupPresence(filtered,hours,cost),[filtered,hours,cost]);const selectedMonth=model.months.find(m=>m.key===selected)??model.months.at(-1),year=selectedMonth?.key.slice(0,4),maxH=Math.max(1,...model.months.map(m=>Math.abs(m.hours??0))),maxC=Math.max(1,...model.months.map(m=>Math.abs(m.cost??0)));return <section className="staff-owner staff-timeline" data-festivi-cantiere={id} aria-label="Calendario e grafici presenze"><h3>Andamento presenze e costi</h3><div className="staff-filters"><label>Operaio · grafico e calendario<select aria-label="Operaio grafico presenze" value={worker} onChange={e=>setWorker(e.target.value)}><option value="">Tutti gli operai</option>{[...new Set(rows.map(r=>r.operaio_nome).filter(Boolean))].sort().map(w=><option key={w} value={w}>{w}</option>)}</select></label><span>Filtri Presenze: <DateLabel value={from||'inizio'}/> — <DateLabel value={to||'tutte le date'}/> · {site||'Tutti i cantieri'}</span></div><p className="staff-note">Ore e costi delle timbrature registrate, secondo il criterio operativo esistente. Il filtro operaio riguarda questo grafico e calendario; i totali originali mantengono il proprio perimetro. Il costo operativo può utilizzare la tariffa anagrafica corrente: resta distinto dal maturato strutturato a tariffa storica. Le presenze aperte sono da verificare.</p>{model.blocked?<p role="alert">Fonte con identificativi assenti o duplicati: grafico non calcolabile. Nessuna deduplicazione o correzione automatica.</p>:<><p className="staff-note">Senza data certa: {model.undated} · separati dai mesi.</p><div className="staff-months" aria-label="Mesi presenze">{year&&Array.from({length:12},(_,i)=>`${year}-${String(i+1).padStart(2,'0')}`).map(key=>{const m=model.months.find(v=>v.key===key);return <button key={key} type="button" aria-pressed={selectedMonth?.key===key} disabled={!m} onClick={()=>setSelected(key)}>{new Date(key+'-15T12:00:00Z').toLocaleDateString('it-IT',{month:'short',timeZone:'UTC'})}</button>;})}</div><div className="staff-chart" role="group" aria-label="Serie mensili ore e costo">{model.months.map(m=><button type="button" key={m.key} aria-pressed={selectedMonth?.key===m.key} onClick={()=>setSelected(m.key)}><span>{m.key}</span><span className="staff-bar-track"><i style={{width:Math.abs(m.hours??0)/maxH*100+'%'}}/></span><strong>{m.hours===null?'Ore non determinabili':m.hours.toLocaleString('it-IT',{maximumFractionDigits:2})+' h'}</strong><span className="staff-bar-track staff-cost"><i style={{width:Math.abs(m.cost??0)/maxC*100+'%'}}/></span><strong>{m.cost===null?'Costo non determinabile':formatMoney(m.cost)}</strong></button>)}</div>{selectedMonth&&<details open className="staff-calendar"><summary>Calendario registrazioni · {selectedMonth.key}{luogo&&' · '+luogo}</summary><p className="staff-note">{selectedMonth.rows.length} registrazioni · {selectedMonth.open} aperte. Non sono assenze, ferie o un calendario dei turni.</p><div className="staff-day-grid">
  {[...new Set(selectedMonth.rows.map(r=>r.data))].sort().map(date=>{
    const nome=festa(date||'');
    return <article key={date}>
      <strong className={nome?'ao-festivo':undefined} title={nome||undefined}><DateLabel value={date}/>{nome&&' · '+nome}</strong>
      <ul>{selectedMonth.rows.filter(r=>r.data===date).map((r,i)=>{
        const locale=!site&&typeof r.cantiere_id==='string'?festa(date||'',r.cantiere_id):'';
        return <li key={r.id||i}>{r.operaio_nome||'Operaio non indicato'} · {r.cantiere||'Cantiere non indicato'}{' '}
          {locale&&locale!==nome&&<span className="ao-festivo" title={locale}>· {locale} </span>}
          {!r.ora_uscita&&<span className="staff-warning">· Aperta, da verificare</span>}
        </li>;
      })}</ul>
    </article>;
  })}
 </div></details>}</>}</section>;
}
