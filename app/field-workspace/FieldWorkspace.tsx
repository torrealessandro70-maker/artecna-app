'use client';
import{useSyncExternalStore,type ReactNode}from'react';
import{LayoutGrid,List,RotateCcw}from'lucide-react';
import{KEY,decode,defaults,type Scope,type Preferences}from'./presentation';
import'./field.css';
const server={prefs:defaults(),message:''};let value=server,loaded=false;const listeners=new Set<()=>void>();const emit=()=>listeners.forEach(f=>f());
function get(){if(typeof window==='undefined')return server;if(!loaded){loaded=true;try{value={prefs:decode(localStorage.getItem(KEY)),message:''};}catch{value={prefs:defaults(),message:'Preferenze locali non disponibili.'};}window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null){try{value={prefs:decode(localStorage.getItem(KEY)),message:''};}catch{value=server;}emit();}});}return value;}
function subscribe(f:()=>void){listeners.add(f);return()=>{listeners.delete(f);};}
function save(prefs:Preferences){let message='Vista salvata localmente.';try{localStorage.setItem(KEY,JSON.stringify(prefs));}catch{message='Vista valida solo in questa sessione: salvataggio locale non disponibile.';}value={prefs,message};emit();}
export default function FieldWorkspace({scope,label,children}:{scope:Scope;label:string;children:ReactNode}){const{prefs,message}=useSyncExternalStore(subscribe,get,()=>server);return <section className="field-owner field-workspace" data-field-scope={scope} data-field-view={prefs[scope]} aria-label={label}><div role="group" aria-label={'Visualizzazione '+label} className="field-view-controls"><button type="button" aria-pressed={prefs[scope]==='cards'} onClick={()=>save({...prefs,[scope]:'cards'})}><LayoutGrid size={16}/>Schede</button><button type="button" aria-pressed={prefs[scope]==='list'} onClick={()=>save({...prefs,[scope]:'list'})}><List size={16}/>Elenco</button><button type="button" onClick={()=>save({...prefs,[scope]:defaults()[scope]})}><RotateCcw size={15}/>Ripristina vista</button></div>{children}<p className="field-note" role="status">{message}</p></section>;}
