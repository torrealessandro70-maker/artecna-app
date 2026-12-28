'use client';
import { IconaApp } from '../design/IconaApp'
import HomeIncassi from './HomeIncassi';
import DateLabel from '../design/final/DateLabel';
import { useMemo, useRef, useState } from 'react';
import { homeModel } from './model';
import { pagamentiPersonale, usciteAziendali } from '../design-system/indicatoriDirezionali';
import { euro, seleziona, type Metrica } from '../design-system/contratti';
import { serieEconomia } from '../design-system/DashboardEconomia';
import GraficoMovimenti from '../design-system/GraficoMovimenti';
import DettaglioKpi from '../design-system/DettaglioKpi';
import FontiFornitori from '../design-system/FontiFornitori';
import OriginaleDocumento from '../design-system/OriginaleDocumento';
import { DettagliIva } from '../components/ProspettoIvaPanel';
import VistaOperativa from '../components/VistaOperativa';
import type { HomeViewProps } from './data';
export default function HomeEconomy({contesto,snapshot,periodo,onPeriodo,onNavigate}:{contesto?:HomeViewProps;snapshot:HomeViewProps['snapshot'];periodo:HomeViewProps['periodo'];onPeriodo:HomeViewProps['onPeriodo'];onNavigate:HomeViewProps['onNavigate']}){
 const data=useMemo(()=>{try{return{value:homeModel(snapshot,periodo),error:''};}catch{return{value:null,error:'Periodo o fonti non verificabili. Nessun importo stimato.'};}},[snapshot,periodo]);
 const[series,setSeries]=useState('fatturato'),[detail,setDetail]=useState<{type:'kpi';index:number}|{type:'movimenti';metric:Metrica;month?:string}|null>(null);
 const back=useRef<HTMLElement|null>(null),scroll=useRef(0);
 const open=(selection:NonNullable<typeof detail>)=>{back.current=document.activeElement as HTMLElement;scroll.current=document.getElementById('area-lavoro-principale')?.scrollTop??0;setDetail(selection);};
 const d=data.value,metric=serieEconomia.find(m=>m.id===series)??serieEconomia[0];
 return <div className="hc-economy artecna-ds ds-app-integrata"><div className="hc-period"><label>Anno economico<select data-guida="ho-anno" aria-label="Anno economico Home" value={periodo.da.endsWith("-01-01") && periodo.a===periodo.da.slice(0,4)+"-12-31"?periodo.da.slice(0,4):""} onChange={e=>onPeriodo({da:e.target.value+'-01-01',a:e.target.value+'-12-31'})}><option value="" disabled>Intervallo</option>{[...new Set([Number(periodo.da.slice(0,4)),...(d?.model.anni??[])])].sort((a,b)=>b-a).map(y=><option key={y}>{y}</option>)}</select></label><span>Documenti e movimenti: <DateLabel value={periodo.da}/> → <DateLabel value={periodo.a}/>. I riquadri operativi mantengono il proprio ambito.</span></div>
 {!d?<p role="alert">{data.error}</p>:<>
 <HomeIncassi contesto={contesto} snapshot={snapshot} periodo={periodo} onPeriodo={onPeriodo} model={d.model} />
 <div className="hc-kpis">{d.kpis.map((k,index)=><button type="button" className="hc-kpi" key={k.id} data-kpi={k.id} data-guida={{
   fatturato: 'ho-fatturato',
   incassato: 'ho-incassato',
   residuo: 'ho-residuo',
   acquisti: 'ho-acquisti',
   fornitori: 'ho-pagato-fornitori',
   personale: 'ho-pagato-personale',
   spese: 'ho-spese',
   iva: 'ho-iva'
 }[k.id]} onClick={()=>{if(index===5)open({type:'movimenti',metric:pagamentiPersonale});else if(index===6)open({type:'movimenti',metric:usciteAziendali});else open({type:'kpi',index});}}><span>{k.nome}<span aria-hidden="true"> <IconaApp nome="ArrowUpRight" /></span></span><strong className={k.valore===null?'hc-unknown':''}>{euro(k.valore)}</strong><small>{k.valore===null?k.motivo:k.nota}</small></button>)}</div><div className="hc-chart-head"><h3>Andamento economico</h3><label>Serie Home<select data-guida="ho-serie" aria-label="Serie Home" value={series} onChange={e=>setSeries(e.target.value)}>{serieEconomia.map(m=><option key={m.id} value={m.id}>{m.titolo}</option>)}</select></label></div><GraficoMovimenti modello={d.model} metrica={metric} onApri={month=>open({type:'movimenti',metric,month})}/><p className="hc-note">Stesse fonti, selettori e grafici di Economia generale. Importi documentati, dichiarati, pagati e previsti restano distinti; nessun saldo bancario o utile aziendale dedotto.</p></>}
 <button data-guida="ho-economia" type="button" onClick={()=>onNavigate?.('economia')}>Apri Economia generale e contabilità operativa <IconaApp nome="ArrowUpRight" /></button>
 {detail&&d&&<VistaOperativa icona="ChartNoAxesCombined" titolo={detail.type==='kpi'?d.kpis[detail.index].nome:`Movimenti · ${detail.metric.titolo}${detail.month?' · '+detail.month:''}`} etichettaRitorno="← Torna alla Home" onChiudi={()=>setDetail(null)} ritornoFocusRef={back} scrollRef={scroll}><div className="artecna-ds ds-app-integrata hc-economic-detail">
 {detail.type==='kpi'?detail.index===4?<FontiFornitori modello={d.model} fonti={snapshot.fonti}/>:detail.index===7?<DettagliIva fonti={snapshot.fonti} periodo={periodo} archivio={d.archivio} prospetto={d.iva}/>:<DettaglioKpi modello={d.model} fonti={snapshot.fonti} indice={detail.index}/>:<MovementList snapshot={snapshot} model={d.model} selection={detail}/>}
 </div></VistaOperativa>}
 </div>;
}
function MovementList({snapshot,model,selection}:{snapshot:HomeViewProps['snapshot'];model:ReturnType<typeof homeModel>['model'];selection:{metric:Metrica;month?:string}}){const selected=seleziona(model,selection.metric,selection.month);return <><p>{selection.metric.nota} · {euro(selected.centesimi)} · {selected.righe.length} movimenti.</p><div className="ds-tabella-scroll" tabIndex={0} role="region" aria-label="Movimenti Home"><table className="ds-tabella"><caption>Esclusivamente i movimenti che concorrono alla selezione canonica</caption><thead><tr><th>Movimento</th><th>Data</th><th>Importo</th><th>Originale</th></tr></thead><tbody>{selected.righe.map((r,i)=><tr key={`${r.fonte}:${r.id}:${i}`}><th scope="row">{r.descrizione}<small>{r.criterio}</small></th><td><DateLabel value={r.data}/></td><td>{euro(r.importo)}</td><td><OriginaleDocumento fonti={snapshot.fonti} fonte={r.fonte} id={r.id}/></td></tr>)}</tbody></table></div><p>{selected.nonDatati.length} movimenti senza data attribuibile restano separati; nessuna ripartizione inventata.</p></>;}
