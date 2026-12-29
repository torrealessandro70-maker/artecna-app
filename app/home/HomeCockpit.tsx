'use client';
import { useModulo } from '../components/avvio/ModuliAbbonamento'
import { moduloPagina } from '../hooks/useNavigazionePiano'
import { IconaApp } from '../design/IconaApp'
import DateLabel from '../design/final/DateLabel';
import { useRef, useState } from 'react';
import { Settings2, RefreshCw, X, ChevronDown, Building2, Users, ChartNoAxesCombined, ClipboardList, FileText, CalendarDays, Bell, Activity, Archive, Mic, ArrowUpRight } from 'lucide-react';
import { WIDGETS, ACTIONS, type WidgetId, type Destination } from './preferences';
import { useHomePreferences } from './useHomePreferences';
import Personalization from './Personalization';
import LegacyHomeDashboard from './LegacyHomeDashboard';
import HomeEconomy from './HomeEconomy';
import { record, text, date, recent } from './presentation';
import { centesimi } from '../engines/contabilita-ditta/riepilogo';
import { euro } from '../design-system/contratti';
import type { HomeViewProps } from './data';
import './home.css';
const icons={economia:ChartNoAxesCombined,cantieri:Building2,personale:Users,sal:ClipboardList,preventivi:FileText,agenda:CalendarDays,notifiche:Bell,attivita:Activity,legacy:Archive,assistente:Mic};
export default function HomeCockpit(props:HomeViewProps){
 const incluso=useModulo()
 const disponibile=(id:string)=>incluso(moduloPagina(id))
 const {prefs,save,message,ready}=useHomePreferences(),dialog=useRef<HTMLDialogElement>(null),launcher=useRef<HTMLButtonElement>(null);
 const [siteGroup,setSiteGroup]=useState(''),[quoteState,setQuoteState]=useState('');
 const ops=props.operations,sites=props.gruppi,go=(destination:Destination)=>props.onNavigate?.(destination);
 const activity=recent([{source:'rapportini',label:'Rapportino',rows:ops?.rapportini??[]},{source:'preventivi',label:'Preventivo',rows:ops?.preventivi??[]},{source:'sal',label:'SAL',rows:ops?.sal??[]}]);
 const quotes=(ops?.preventivi??[]).map(record).filter(r=>!quoteState||text(r.stato)===quoteState);
 const section=(id:WidgetId)=>{
 switch(id){
 case'economia':return <HomeEconomy contesto={props} snapshot={props.snapshot} periodo={props.periodo} onPeriodo={props.onPeriodo} onNavigate={props.onNavigate}/>;
 case'cantieri':return <><label>Gruppo cantieri<select data-guida="ho-gruppo" aria-label="Gruppo cantieri Home" value={siteGroup} onChange={e=>setSiteGroup(e.target.value)}><option value="">Tutti i gruppi caricati</option>{sites?.map(g=><option key={g.gruppo} value={g.gruppo}>{g.titolo}</option>)}</select></label>{!sites?<p>Elenco cantieri in caricamento o non disponibile.</p>:sites.filter(g=>!siteGroup||g.gruppo===siteGroup).map(g=><div className="hc-site-group" key={g.gruppo}><h3>{g.titolo} <span>{g.cantieri.length}</span></h3>{g.cantieri.slice(0,4).map((c,i)=><button data-guida="ho-scheda" type="button" className="hc-row" key={c.id||i} disabled={!c.id||!props.apriCantiere} onClick={()=>props.apriCantiere?.(c.id)}><span>{c.nome}</span><small>{c.contratto.aggiornato===null?c.contratto.messaggio:props.formatMoney(c.contratto.aggiornato)}</small><ArrowUpRight size={14}/></button>)}{g.cantieri.length>4&&<small>Altri cantieri nel registro operativo.</small>}</div>)}<button data-guida="ho-elenco" type="button" onClick={()=>go('cantieri')}>Apri elenco cantieri <IconaApp nome="ArrowUpRight" /></button></>;
 case'personale':return <><div className="hc-mini-kpis"><div data-guida="ho-anagrafiche"><span>Anagrafiche caricate</span><strong>{ops?.totaleOperai??'Non determinabile'}</strong></div><div data-guida="ho-timbrature"><span>Righe timbratura · oggi</span><strong>{ops?.presenzeOggi??'Non determinabile'}</strong></div><div data-guida="ho-rapportini-oggi"><span>Rapportini · oggi</span><strong>{ops?.totaleRapportiniOggi??'Non determinabile'}</strong></div></div><p className="hc-note"><DateLabel value={ops?.oggi??'Data non disponibile'}/> · Conteggi dei registri caricati, non attestazione di completezza né persone distinte. Ore dichiarate legacy: {ops?.oreTotaliOggi??'Non determinabile'}. Maturato e pagato restano separati in Economia.</p><div className="hc-links">{incluso('rapportini') && <button data-guida="ho-rapportini" type="button" onClick={()=>go('rapportini')}>Rapportini <IconaApp nome="ArrowUpRight" /></button>}{incluso('pagamenti') && <button data-guida="ho-pagamenti" type="button" onClick={()=>go('pagamenti-operai')}>Pagamenti operai <IconaApp nome="ArrowUpRight" /></button>}</div></>;
 case'sal':return <><p className="hc-note">Valori registrati per riga; nessuna percentuale globale o maturato ricalcolato.</p><div data-guida-scroll="home" className="hc-scroll" role="region" tabIndex={0} aria-label="Avanzamento SAL Home"><table><thead><tr><th>SAL</th><th data-guida="ho-percentuale">Avanzamento</th><th data-guida="ho-previsto">Previsto</th><th data-guida="ho-maturato">Maturato registrato</th><th>Cantiere</th></tr></thead><tbody>{(ops?.sal??[]).slice(0,8).map((raw,i)=>{const r=record(raw),p=r.percentuale;return <tr key={text(r.id)||i}><th scope="row">{text(r.id)||'Identità non disponibile'}</th><td data-guida="ho-percentuale">{typeof p==='number'&&Number.isFinite(p)&&p>=0&&p<=100?<><progress max={100} value={p} aria-label={'Avanzamento SAL '+text(r.id)}/>{p}%</>:text(p)||'Non determinabile'}</td><td data-guida="ho-previsto">{euro(centesimi(r.importo_previsto))}</td><td data-guida="ho-maturato">{euro(centesimi(r.importo_maturato))}</td><td>{typeof r.cantiere_id==='string'&&props.apriCantiere?<button data-guida="ho-apri-cantiere" type="button" onClick={()=>props.apriCantiere?.(r.cantiere_id as string)}>Apri cantiere <IconaApp nome="ArrowUpRight" /></button>:'Collegamento non determinabile'}</td></tr>;})}</tbody></table></div>{!ops?.sal.length&&<p>Nessuna riga SAL caricata; completezza non attestata.</p>}<button data-guida="ho-elenco" type="button" onClick={()=>go('cantieri')}>Tutti i SAL nei fascicoli <IconaApp nome="ArrowUpRight" /></button></>;
 case'preventivi':return <><label>Stato registrato<select data-guida="ho-stato" aria-label="Stato preventivi Home" value={quoteState} onChange={e=>setQuoteState(e.target.value)}><option value="">Tutti gli stati disponibili</option>{[...new Set((ops?.preventivi??[]).map(r=>text(record(r).stato)).filter(Boolean))].map(s=><option key={s}>{s}</option>)}</select></label>{quotes.slice(0,6).map((r,i)=><div className="hc-row" key={text(r.id)||i}><span>{text(r.cantiere)||'Cantiere non associato'}</span><small>{text(r.stato)||'Stato non disponibile'} · {date(r.created_at)||'Data non determinabile'}</small></div>)}<p className="hc-note">Stati come registrati. Nessun preventivo viene considerato in corso o accordato senza evidenza.</p>{incluso('registro') && <button data-guida="ho-registro-preventivi" type="button" onClick={()=>go('preventivi')}>Apri registro preventivi <IconaApp nome="ArrowUpRight" /></button>}</>;
 case'agenda':return <><h3>Scadenze disponibili</h3>{props.snapshot.extra.scadenze.errore?<p>{props.snapshot.extra.scadenze.errore}</p>:props.snapshot.extra.scadenze.righe.filter(s=>!s.archiviataAt).slice().sort((a,b)=>a.dataScadenza.localeCompare(b.dataScadenza)).slice(0,5).map(s=><button data-guida="ho-scadenza" type="button" className="hc-row" key={s.id} disabled={!props.onScadenza} onClick={()=>props.onScadenza?.(s.id)}><span>{s.tipo} · <DateLabel value={s.dataScadenza||'Senza data certa'}/></span><small>{s.stato} · {euro(s.importoCentesimi)}</small></button>)}<h3>Appuntamenti sopralluogo caricati</h3>{(ops?.sopralluoghi??[]).filter(r=>date(record(r).data_sopralluogo)).slice(0,4).map((raw,i)=>{const r=record(raw);return <div className="hc-row" key={text(r.id)||i}><span><DateLabel value={date(r.data_sopralluogo)}/></span><small>{text(r.stato)||'Stato non disponibile'}</small></div>;})}<p className="hc-note">Elenco disponibile, non calendario completo. Previsioni e pagamenti hanno significati distinti.</p><button data-guida="ho-agenda" type="button" onClick={()=>go('agenda')}>Apri Agenda <IconaApp nome="ArrowUpRight" /></button></>;
 case'notifiche':return <><div className="hc-mini-kpis"><div data-guida="ho-avvisi-scadenze"><span>Scadenziario · avvisi</span><strong>{ops?.badgeScadenziario??'Non determinabile'}</strong></div><div data-guida="ho-avvisi-fornitori"><span>Fornitori · avvisi</span><strong>{ops?.badgeFornitori??'Non determinabile'}</strong></div><div data-guida="ho-avvisi-agenda"><span>Agenda · avvisi</span><strong>{ops?.badgeAgenda??'Non determinabile'}</strong></div></div><p className="hc-note">Contatori originali, non un nuovo totale. Verifica gli elementi nel centro notifiche.</p><button data-guida="ho-notifiche" type="button" disabled={!ops?.notificationsAvailable} onClick={()=>go('notifiche')}>Apri Centro notifiche <IconaApp nome="ArrowUpRight" /></button>{incluso('attivita') && <button data-guida="ho-attivita" type="button" onClick={()=>go('attivita')}>Attività da verificare <IconaApp nome="ArrowUpRight" /></button>}</>;
 case'attivita':return <><p className="hc-note">Registrazioni caricate ordinate per data disponibile; non è un audit degli eventi aziendali. Righe prive di data separate.</p>{activity.dated.slice(0,8).map(r=><button data-guida="ho-ultima" type="button" className="hc-row" key={`${r.source}:${r.id}:${r.index}`} onClick={()=>go(r.source==='rapportini'?'rapportini':r.source==='preventivi'?'preventivi':'cantieri')}><span>{r.label} · {r.day}</span><small>{r.site||'Cantiere non associato'}</small></button>)}<details><summary data-guida="ho-senza-data">Registrazioni senza data ({activity.undated.length})</summary>{activity.undated.slice(0,8).map(r=><p key={`${r.source}:${r.id}:${r.index}`}>{r.label} · {r.site||'Cantiere non associato'} · data non determinabile</p>)}</details></>;
 case'legacy':return <div className="hc-legacy"><p className="hc-note">Perimetro precedente dei cantieri; utile gestionale e margine non equivalgono a utile aziendale o disponibilità bancaria.</p><LegacyHomeDashboard {...props}/></div>;
 case'assistente':return <><p>I comandi originali aprono rapportino, economia, presenze e timbrature.</p><button data-guida="ho-voce" type="button" className={props.assistenteAttivo?'hc-stop':''} onClick={props.assistenteAttivo?props.fermaAssistenteVocale:props.avviaAssistenteVocale}>{props.assistenteAttivo?'Ferma assistente vocale':'Avvia assistente vocale Artecna'}</button></>;
 }
 };
 return <section data-guida-contesto="home" className="home-cockpit" aria-label="Home e Cockpit direzionale"><header className="hc-header"><div><span className="hc-eyebrow">ARTECNA OS · Centro di controllo</span><h1><IconaApp nome="House" /> Home direzionale</h1><p>Economia e operatività, con fonti e ambiti distinti.</p></div><div className="hc-tools"><button data-guida="ho-aggiorna" type="button" onClick={props.refresh}><RefreshCw size={16}/> Aggiorna fonti</button><button data-guida="ho-personalizza" type="button" ref={launcher} disabled={!ready} onClick={()=>dialog.current?.showModal()}><Settings2 size={16}/> Personalizza Home</button></div></header>
 <nav className="hc-quick" aria-label="Operazioni rapide Home">{prefs.actions.filter(disponibile).map(id=><button type="button" key={id} onClick={()=>go(id)} data-guida={{
   cantieri: 'ho-elenco',
   rapportini: 'ho-rapportini',
   sopralluoghi: 'ho-sopralluoghi',
   preventivi: 'ho-registro-preventivi',
   economia: 'ho-economia',
   'pagamenti-operai': 'ho-pagamenti',
   'pagamenti-fornitori': 'ho-fornitori',
   quaderno: 'ho-quaderno',
   agenda: 'ho-agenda',
   registro: 'ho-registro',
   attivita: 'ho-attivita',
   notifiche: 'ho-notifiche'
 }[id]}>{ACTIONS.find(a=>a[0]===id)?.[1]}<ArrowUpRight size={14}/></button>)}</nav>
 {props.assistenteAttivo&&<p role="status" className="hc-voice-active">Assistente vocale attivo <button data-guida="ho-ferma" type="button" className="hc-stop" onClick={props.fermaAssistenteVocale}>Ferma assistente vocale</button></p>}
 <div className="hc-grid">{prefs.order.filter(id=>!prefs.hidden.includes(id) && disponibile(id)).map(id=>{const Icon=icons[id];return <details key={id} className={'hc-widget hc-widget-'+id} data-widget={id} open={prefs.open[id]} onToggle={e=>{const opened=e.currentTarget.open;if(opened!==prefs.open[id])save({...prefs,open:{...prefs.open,[id]:opened}});}}><summary data-guida={{
   economia: 'ho-box-economia',
   cantieri: 'ho-box-cantieri',
   personale: 'ho-box-personale',
   sal: 'ho-box-sal',
   preventivi: 'ho-box-preventivi',
   agenda: 'ho-box-agenda',
   notifiche: 'ho-box-notifiche',
   attivita: 'ho-box-attivita',
   legacy: 'ho-box-legacy',
   assistente: 'ho-box-voce'
 }[id]}><Icon size={18}/><span>{WIDGETS.find(w=>w[0]===id)![1]}</span><ChevronDown size={16} className="hc-chevron"/></summary>{prefs.open[id]&&<div className="hc-widget-body">{section(id)}</div>}</details>;})}</div>
 {prefs.hidden.length===WIDGETS.length&&<p>Tutti i riquadri sono nascosti. Usa Personalizza Home per ripristinarli.</p>}
 <details className="hc-source-note"><summary data-guida="ho-fonti">Fonti, aggiornamento e limiti</summary><p>{props.snapshot.fotografia?'Letture terminate: '+props.snapshot.fotografia:'Fonti economiche in caricamento o non disponibili.'} Letture separate, non fotografia atomica. I conteggi operativi provengono dai registri già caricati; la loro completezza non è attestata. Nessun dato dimostrativo o valore stimato sostituisce le sorgenti.</p></details><p role="status" className="hc-note">{message}</p>
 <dialog ref={dialog} className="hc-dialog" aria-label="Personalizza Home" onClose={()=>launcher.current?.focus()}><button type="button" className="hc-close" aria-label="Chiudi personalizzazione Home" onClick={()=>dialog.current?.close()}><X size={20}/></button><Personalization prefs={prefs} save={save}/></dialog>
 </section>;
}
