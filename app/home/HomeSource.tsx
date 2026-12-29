'use client';
import { useEffect, useState } from 'react';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { readHome } from './readHome';
import { fontiInCaricamento, periodoPreset } from '../engines/contabilita-ditta/riepilogo';
import { extraM1Vuoto } from '../engines/contabilita-ditta/contabilitaGenerale';
import { EVENTO_FATTURE_AGGIORNATE } from '../engines/contabilita-ditta/modificaFattura';
import HomeCockpit from './HomeCockpit';
import type { HomeClient, HomeProps, HomeSnapshot } from './data';
export const emptySnapshot=():HomeSnapshot=>({fonti:fontiInCaricamento(),extra:extraM1Vuoto(),incassi:null,fotografia:''});
export default function HomeSource(props:HomeProps){
 const [periodo,onPeriodo]=useState(()=>periodoPreset('anno',new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()))),[request,setRequest]=useState(0);
 const [result,setResult]=useState<{client:HomeClient;request:number;da:string;a:string;snapshot:HomeSnapshot}|null>(null);
 const [uscito,setUscito]=useState(false);
 const {da,a}=periodo;
 useEffect(()=>{
   const client=props.client;
   if(!client || uscito)return;
   let active=true;
   // Strict Mode smonta il primo effetto prima della microtask.
   queueMicrotask(async()=>{
     if(!active)return;
     const snapshot=await readHome(client,{da,a}).catch(emptySnapshot);
     if(active)setResult({client,request,da,a,snapshot});
   });
   return()=>{active=false;};
 },[props.client,da,a,request,uscito]);
 useEffect(()=>{
   const invalidate=()=>setRequest(n=>n+1);
   const events=[EVENTO_FATTURE_AGGIORNATE,'artecna-incassi-lordi-aggiornati','artecna-clienti-incassi-aggiornati'];
   events.forEach(e=>window.addEventListener(e,invalidate));
   // AppAutenticata è già montata con la chiave dell'utente. La conferma
   // iniziale, il rinnovo e il ritorno alla scheda non cambiano la fotografia.
   let utente:string|null|undefined;
   const auth=props.client?.auth?.onAuthStateChange((evento:AuthChangeEvent,sessione:Session|null)=>{
     const precedente=utente;
     utente=sessione?.user.id??null;
     if(evento==='SIGNED_OUT'){
       setUscito(true);
       setResult(null);
       return;
     }
     if(utente)setUscito(false);
     if((evento==='INITIAL_SESSION'||evento==='TOKEN_REFRESHED'||evento==='SIGNED_IN')
       && (precedente===undefined||precedente===utente))return;
     invalidate();
   });
   return()=>{events.forEach(e=>window.removeEventListener(e,invalidate));auth?.data.subscription.unsubscribe();};
 },[props.client]);
 const valid=!uscito&&result?.client===props.client&&result?.request===request&&result?.da===periodo.da&&result?.a===periodo.a;
 return <HomeCockpit {...props} snapshot={valid?result.snapshot:emptySnapshot()} periodo={periodo} onPeriodo={onPeriodo} refresh={()=>setRequest(n=>n+1)}/>;
}
