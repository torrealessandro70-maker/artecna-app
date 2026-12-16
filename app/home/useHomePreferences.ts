'use client';
import { useSyncExternalStore } from 'react';
import { HOME_KEY, defaults, decode, normalize, type HomePreferences } from './preferences';
function freeze(p:HomePreferences){Object.freeze(p.order);Object.freeze(p.hidden);Object.freeze(p.actions);Object.freeze(p.open);return Object.freeze(p);}
const server=Object.freeze({prefs:freeze(defaults()),ready:false,message:''});
function makeStore(){let storage:Storage|undefined;try{storage=window.localStorage;}catch{}
 const read=()=>{try{return decode(storage?.getItem(HOME_KEY)??null);}catch{return defaults();}};
 let snapshot={prefs:freeze(read()),ready:true,message:''};const listeners=new Set<()=>void>();
 const publish=(prefs:HomePreferences,message:string)=>{snapshot={prefs:freeze(normalize(prefs)),ready:true,message};listeners.forEach(f=>f());};
 window.addEventListener('storage',e=>{if(e.key===HOME_KEY||e.key===null)publish(read(),'Disposizione aggiornata da questo browser.');});
 return{getSnapshot:()=>snapshot,subscribe:(f:()=>void)=>{listeners.add(f);return()=>listeners.delete(f);},save:(prefs:HomePreferences)=>{const p=normalize(prefs);let message='Disposizione salvata automaticamente in questo browser.';try{if(!storage)throw Error();storage.setItem(HOME_KEY,JSON.stringify(p));}catch{message='Salvataggio locale non disponibile: disposizione valida solo in questa sessione.';}publish(p,message);}};
}
let client:ReturnType<typeof makeStore>|undefined;
const fallback={getSnapshot:()=>server,subscribe:()=>()=>{},save:(p:HomePreferences)=>{void p;}};
export function useHomePreferences(){const store=typeof window==='undefined'?fallback:client??=makeStore();return{...useSyncExternalStore(store.subscribe,store.getSnapshot,()=>server),save:store.save};}
