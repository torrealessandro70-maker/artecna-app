'use client';
import { useSyncExternalStore } from 'react';
import { NAVIGATION_KEY, decodeNavigation, defaults, type NavigationPreferences } from './preferences';
type Snapshot=NavigationPreferences & {ready:boolean;message:string};
const server:Snapshot=Object.freeze({...defaults(),ready:false,message:''});
function makeStore() {
  let storage:Storage|undefined;
  try {storage=window.localStorage;} catch {}
  function read(){try{return decodeNavigation(storage?.getItem(NAVIGATION_KEY)??null);}catch{return defaults();}}
  let value:Snapshot=Object.freeze({...read(),ready:true,message:''});
  const listeners=new Set<()=>void>();
  function publish(prefs:NavigationPreferences,message='') {value=Object.freeze({...prefs,ready:true,message});listeners.forEach(f=>f());}
  function change(part:Partial<NavigationPreferences>){
    const prefs=decodeNavigation(JSON.stringify({...value,...part}));
    let message='';try{if(!storage)throw Error();storage.setItem(NAVIGATION_KEY,JSON.stringify(prefs));}catch{message='Preferenze menu disponibili solo in questa sessione: salvataggio locale non disponibile.';}
    publish(prefs,message);
  }
  window.addEventListener('storage',e=>{if(e.key===NAVIGATION_KEY||e.key===null)publish(read());});
  return {getSnapshot:()=>value,subscribe:(f:()=>void)=>{listeners.add(f);return()=>listeners.delete(f);},replace:(prefs:NavigationPreferences)=>change(prefs)};
}
let client:ReturnType<typeof makeStore>|undefined;
const fallback={getSnapshot:()=>server,subscribe:()=>()=>{},replace:(prefs:NavigationPreferences)=>{void prefs;}};
export function useNavigationPreferences(){
  const store=typeof window==='undefined'?fallback:client??=makeStore();
  const snapshot=useSyncExternalStore(store.subscribe,store.getSnapshot,()=>server);
  return {...snapshot,replace:store.replace};
}
