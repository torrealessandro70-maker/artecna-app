import type { SupabaseClient } from '@supabase/supabase-js'
import { abbonamentoValido, listinoValido } from '../../../lib/abbonamenti'
import { calcolaRedditivita, costiValidi, type Costi, type Redditivita, type RegistroReddito, type UsoAI } from '../../../lib/redditivita'
import { richiediLicenza } from './clientLicenze'

const intero=(v:unknown):v is number=>typeof v==='number' && Number.isSafeInteger(v) && v>=0
const data=(v:unknown)=>typeof v==='string' && Number.isFinite(Date.parse(v))
const chiave=(s:unknown)=>typeof s==='string' && (s==='non-attribuita' ||
  /^[ap]:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s))
function misura(a:UsoAI){
  return a && ['gpt-4.1-mini','gpt-6.1-sol','whisper-1','altro'].includes(a.modello) &&
    [a.richieste,a.ingresso,a.cache,a.uscita,a.web,a.incomplete].every(intero) &&
    a.richieste>0 && a.incomplete<=a.richieste && a.cache<=a.ingresso &&
    Number.isFinite(a.secondi) && a.secondi>=0 && (a.modello!=='altro'||a.incomplete===a.richieste)
}
function valido(q:RegistroReddito){
  return data(q.al) && data(q.dal) && /^\d{4}-(0[1-9]|1[0-2])$/.test(q.mese) &&
    intero(q.versione) && (q.parametri===null ? q.versione===0 : costiValidi(q.parametri)) &&
    listinoValido(q.piani) && intero(q.nonAttribuiti) &&
    Array.isArray(q.imprese) && q.imprese.every(i=>i && chiave(i.chiave) && typeof i.nome==='string' &&
      typeof i.titolare==='boolean' && intero(i.account) && intero(i.file) && intero(i.dati) &&
      (i.traffico===null ? i.dal===null : intero(i.traffico) && data(i.dal)) &&
      (i.abbonamento===null || abbonamentoValido(i.abbonamento)) &&
      intero(i.ordini) && intero(i.pacchetti) && Array.isArray(i.ai) && i.ai.every(misura) &&
      new Set(i.ai.map(a=>a.modello)).size===i.ai.length) &&
    new Set(q.imprese.map(i=>i.chiave)).size===q.imprese.length
}

export async function leggiRedditivita(db:SupabaseClient,utente:string):Promise<Redditivita>{
  const {redditivita:q}=await richiediLicenza(db,{azione:'redditivita'},utente) as {redditivita?:RegistroReddito}
  if(!q || !valido(q))throw new Error('Dati di redditività incompleti. Aggiorna il pannello.')
  return calcolaRedditivita(q)
}
export async function salvaCosti(db:SupabaseClient,utente:string,versione:number,parametri:Costi):Promise<void>{
  if(!intero(versione) || !costiValidi(parametri))throw new Error('Controlla il cambio e le tariffe.')
  const r=await richiediLicenza(db,{azione:'salvaCosti',versione,parametri},utente) as {versione?:number}
  if(r.versione!==versione+1)throw new Error('Salvataggio da verificare. Rileggi i parametri.')
}
