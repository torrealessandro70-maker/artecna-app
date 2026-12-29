import type { SupabaseClient } from '@supabase/supabase-js'
import { modalitaTraffico, type Catalogo, type ModalitaTraffico, type Ordine, type Pacchetto } from '../../../lib/quoteTraffico'
import { abbonamentoValido, listinoValido, type Abbonamento, type Periodicita, type Piano } from '../../../lib/abbonamenti'
import { richiediLicenza } from './clientLicenze'

export type Account={id:string,email:string}
export type Impresa={
  abbonamento?:Abbonamento|null,
  chiave:string,persona:string|null,nome:string,account:Account[],
  file:number,dati:number,traffico:number|null,dal:string|null,
  limiteSpazio:number|null,limiteTraffico:number|null,versione:number,
  modalita:ModalitaTraffico,extra:number,limiteEffettivo:number|null
}
export type Quadro=Catalogo & {piani?:Piano[],al:string,mese:string,imprese:Impresa[],nonAttribuiti:number}

const intero=(n:unknown):n is number=>typeof n==='number' && Number.isSafeInteger(n) && n>=0
const misura=(n:unknown)=>n===null || intero(n)
const data=(s:unknown)=>typeof s==='string' && Number.isFinite(Date.parse(s))
const mese=(s:unknown)=>typeof s==='string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s)
const uuid=(s:unknown)=>typeof s==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s)
const chiave=(s:unknown)=>typeof s==='string' && /^[ap]:/.test(s) && uuid(s.slice(2))
const valido=(p:Pacchetto|Ordine)=>!!p && uuid(p.id) && intero(p.byte) && p.byte>0 && p.byte<=1e12 &&
  intero(p.centesimi) && p.centesimi>0 && p.centesimi<=100_000_000

function ordineValido(o:Ordine){
  return valido(o) && chiave(o.chiave) && uuid(o.pacchetto) && uuid(o.richiedente) && data(o.creato) &&
    (o.stato==='attesa' ? o.concluso===null && o.mese===null :
      data(o.concluso) && (o.stato==='accreditato' ? mese(o.mese) : o.stato==='annullato' && o.mese===null))
}
function quotaValida(i:Impresa){
  return modalitaTraffico.includes(i.modalita) && intero(i.extra) &&
    (i.limiteTraffico===null ? i.limiteEffettivo===null && i.modalita==='avviso' :
      intero(i.limiteTraffico) && i.limiteTraffico>0 && intero(i.limiteEffettivo) &&
      i.limiteEffettivo===i.limiteTraffico+i.extra)
}

export async function leggiConsumi(db:SupabaseClient,utente:string):Promise<Quadro>{
  const {quadro:q}=await richiediLicenza(db,{azione:'consumi'},utente) as {quadro?:Quadro}
  if(!q || (q.piani!==undefined && !listinoValido(q.piani)) || !data(q.al) || !mese(q.mese) || !intero(q.nonAttribuiti) ||
    !Array.isArray(q.imprese) || !q.imprese.every(i=>i && chiave(i.chiave) && typeof i.nome==='string' &&
    (i.persona===null || uuid(i.persona)) && Array.isArray(i.account) &&
    i.account.every(a=>a && uuid(a.id) && typeof a.email==='string') &&
    (i.abbonamento==null || (abbonamentoValido(i.abbonamento) &&
      i.abbonamento.traffico===i.limiteTraffico && i.abbonamento.spazio===i.limiteSpazio)) &&
    intero(i.versione) && intero(i.file) && intero(i.dati) && misura(i.traffico) &&
    (i.traffico===null ? i.dal===null : data(i.dal)) && misura(i.limiteSpazio) && quotaValida(i)) ||
    !Array.isArray(q.pacchetti) || !q.pacchetti.every(p=>valido(p) && typeof p.attivo==='boolean' && intero(p.versione)) ||
    !Array.isArray(q.ordini) || !q.ordini.every(ordineValido))
    throw new Error('Dati di consumo incompleti. Aggiorna i consumi e riprova.')
  return q
}

export function leggiCentesimi(valore:string){
  const parti=/^(\d+)(?:[,.](\d{1,2}))?$/.exec(valore.trim())
  if(!parti)throw new Error('Usa un prezzo in euro con al massimo due decimali, senza separatori delle migliaia.')
  const n=Number(parti[1])*100+Number((parti[2]??'').padEnd(2,'0'))
  if(!intero(n) || n<1 || n>100_000_000)throw new Error('Inserisci un prezzo da 0,01 € a 1.000.000 €.')
  return n
}

export async function salvaLimiti(db:SupabaseClient,utente:string,chiave:string,spazio:number|null,traffico:number|null,versione:number,modalita:ModalitaTraffico){
  await richiediLicenza(db,{azione:'limitiConsumi',chiave,spazio,traffico,versione,modalita},utente)
}

export async function associaConsumi(db:SupabaseClient,utente:string,account:string,persona:string|null,precedente:string|null){
  await richiediLicenza(db,{azione:'associaConsumi',account,persona,precedente},utente)
}

export async function creaPacchetto(db:SupabaseClient,utente:string,byte:number,centesimi:number){
  await richiediLicenza(db,{azione:'creaPacchetto',id:crypto.randomUUID(),byte,centesimi},utente)
}
export async function statoPacchetto(db:SupabaseClient,utente:string,p:Pacchetto){
  await richiediLicenza(db,{azione:'statoPacchetto',id:p.id,versione:p.versione,attivo:!p.attivo},utente)
}
export async function esitoOrdine(db:SupabaseClient,utente:string,o:Ordine,stato:'accreditato'|'annullato'){
  await richiediLicenza(db,{azione:'esitoOrdine',id:o.id,chiave:o.chiave,stato},utente)
}

export async function salvaPiano(db:SupabaseClient,utente:string,p:Piano){
  const {codice,versione,attivo,mensile,annuale,spazio,traffico,moduli}=p
  await richiediLicenza(db,{azione:'salvaPiano',codice,versione,attivo,mensile,annuale,spazio,traffico,moduli},utente)
}

export async function assegnaPiano(db:SupabaseClient,utente:string,i:Impresa,p:Piano,
  periodicita:Periodicita,modalita:ModalitaTraffico,rinnovo:boolean){
  await richiediLicenza(db,{azione:'assegnaPiano',chiave:i.chiave,versione:i.versione,
    codice:p.codice,versionePiano:p.versione,periodicita,modalita,rinnovo},utente)
}

export async function rimuoviPiano(db:SupabaseClient,utente:string,i:Impresa){
  await richiediLicenza(db,{azione:'rimuoviPiano',chiave:i.chiave,versione:i.versione},utente)
}
