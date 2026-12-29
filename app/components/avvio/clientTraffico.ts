import { abbonamentoValido } from '../../../lib/abbonamenti'
import type { SupabaseClient } from '@supabase/supabase-js'
import { modalitaTraffico, type Quota, type ProfiloTraffico, type Pacchetto } from '../../../lib/quoteTraffico'
import { richiediLicenza } from './clientLicenze'

const numero = (n: unknown): n is number => typeof n==='number' && Number.isSafeInteger(n) && n>=0
const uuid = (id:unknown) => typeof id==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
const mese = (s:unknown) => typeof s==='string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s)
const invalida = () => Error('Verifica del traffico non riuscita. Riprova.')
export function verificaQuota(q:Quota|undefined, utente:string):Quota{
  if(!q || typeof q.chiave!=='string' || !uuid(q.chiave.slice(2)) ||
    !(q.chiave==='a:'+utente || q.chiave.startsWith('p:')) || typeof q.titolare!=='boolean' ||
    !mese(q.mese) || !modalitaTraffico.includes(q.modalita) || !numero(q.traffico) || !numero(q.extra) ||
    (q.limiteTraffico===null ? q.limiteEffettivo!==null || q.modalita!=='avviso' :
      !numero(q.limiteTraffico) || !q.limiteTraffico || q.limiteEffettivo!==q.limiteTraffico+q.extra))
    throw invalida()
  if(q.abbonamento!=null && (!abbonamentoValido(q.abbonamento) ||
    q.abbonamento.traffico!==q.limiteTraffico))throw invalida()
  const atteso = q.titolare || q.modalita==='avviso' || q.limiteEffettivo===null ||
    q.traffico<q.limiteEffettivo ? 'libero' : q.modalita
  if(q.stato!==atteso)throw invalida()
  return q
}

export async function leggiQuota(db:SupabaseClient,utente:string){
  const r=await richiediLicenza(db,{azione:'quotaTraffico'},utente) as {quota?:Quota}
  return verificaQuota(r.quota,utente)
}

function validaOfferta(p:Pick<Pacchetto,'id'|'byte'|'centesimi'>){
  return p && uuid(p.id) && numero(p.byte) && p.byte>0 && p.byte<=1e12 &&
    numero(p.centesimi) && p.centesimi>0 && p.centesimi<=100_000_000
}

export async function offerte(db:SupabaseClient,utente:string):Promise<ProfiloTraffico>{
  const r=await richiediLicenza(db,{azione:'offerteTraffico'},utente) as Partial<ProfiloTraffico>
  const quota=verificaQuota(r.quota,utente)
  if(!Array.isArray(r.pacchetti) || !r.pacchetti.every(p=>validaOfferta(p) && p.attivo===true && numero(p.versione) && p.versione>0) ||
     !Array.isArray(r.ordini) || !r.ordini.every(o=>validaOfferta(o) && o.chiave===quota.chiave &&
       uuid(o.pacchetto) && !o.richiedente && Number.isFinite(Date.parse(o.creato)) &&
       (o.stato==='attesa' ? o.concluso===null && o.mese===null :
         Number.isFinite(Date.parse(o.concluso??'')) && (o.stato==='accreditato'?mese(o.mese):o.stato==='annullato' && o.mese===null))))
    throw invalida()
  return {quota,pacchetti:r.pacchetti,ordini:r.ordini}
}

export async function ordina(db:SupabaseClient,utente:string,chiave:string,p:Pacchetto,id:string){
  const r=await richiediLicenza(db,{azione:'ordinaTraffico',id,pacchetto:p.id,versione:p.versione,chiave},utente)
  if(r.id!==id)throw Error('Conferma non ricevuta. Aggiorna gli ordini prima di riprovare.')
}
