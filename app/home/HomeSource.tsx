'use client';
import { useEffect, useState } from 'react';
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
 useEffect(()=>{const client=props.client;if(!client)return;let active=true;void readHome(client,periodo).then(snapshot=>{if(active)setResult({client,request,...periodo,snapshot});}).catch(()=>{if(active)setResult({client,request,...periodo,snapshot:emptySnapshot()});});return()=>{active=false;};},[props.client,periodo,request]);
 useEffect(()=>{const invalidate=()=>setRequest(n=>n+1),events=[EVENTO_FATTURE_AGGIORNATE,'artecna-incassi-lordi-aggiornati','artecna-clienti-incassi-aggiornati'];events.forEach(e=>window.addEventListener(e,invalidate));const auth=props.client?.auth?.onAuthStateChange(invalidate);return()=>{events.forEach(e=>window.removeEventListener(e,invalidate));auth?.data.subscription.unsubscribe();};},[props.client]);
 const valid=result?.client===props.client&&result?.request===request&&result?.da===periodo.da&&result?.a===periodo.a;
 return <HomeCockpit {...props} snapshot={valid?result.snapshot:emptySnapshot()} periodo={periodo} onPeriodo={onPeriodo} refresh={()=>setRequest(n=>n+1)}/>;
}
