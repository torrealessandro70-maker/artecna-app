import type { SupabaseClient } from '@supabase/supabase-js'
import { richiediLicenza } from './clientLicenze'

export type Account={id:string,email:string}
export type Impresa={
  chiave:string,persona:string|null,nome:string,account:Account[],
  file:number,dati:number,traffico:number|null,dal:string|null,
  limiteSpazio:number|null,limiteTraffico:number|null,versione:number
}
export type Quadro={al:string,mese:string,imprese:Impresa[],nonAttribuiti:number}

const intero=(n:unknown)=>typeof n==='number' && Number.isSafeInteger(n) && n>=0
const misura=(n:unknown)=>n===null || intero(n)
const data=(s:unknown)=>typeof s==='string' && Number.isFinite(Date.parse(s))

export async function leggiConsumi(db:SupabaseClient,utente:string):Promise<Quadro>{
  const {quadro:q}=await richiediLicenza(db,{azione:'consumi'},utente) as {quadro?:Quadro}
  if(!q || !data(q.al) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(q.mese) || !intero(q.nonAttribuiti) ||
    !Array.isArray(q.imprese) || !q.imprese.every(i=>i && typeof i.chiave==='string' && typeof i.nome==='string' &&
    (i.persona===null || typeof i.persona==='string') && Array.isArray(i.account) &&
    i.account.every(a=>a && typeof a.id==='string' && typeof a.email==='string') &&
    intero(i.versione) && intero(i.file) && intero(i.dati) && misura(i.traffico) &&
    (i.traffico===null ? i.dal===null : data(i.dal)) && misura(i.limiteSpazio) && misura(i.limiteTraffico)))
    throw new Error('Dati di consumo incompleti. Aggiorna i consumi e riprova.')
  return q
}

export async function salvaLimiti(db:SupabaseClient,utente:string,chiave:string,spazio:number|null,traffico:number|null,versione:number){
  await richiediLicenza(db,{azione:'limitiConsumi',chiave,spazio,traffico,versione},utente)
}

export async function associaConsumi(db:SupabaseClient,utente:string,account:string,persona:string|null,precedente:string|null){
  await richiediLicenza(db,{azione:'associaConsumi',account,persona,precedente},utente)
}
