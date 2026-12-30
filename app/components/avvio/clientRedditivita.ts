import type { SupabaseClient } from '@supabase/supabase-js'
import { calcolaRedditivita, type Redditivita } from '../../../lib/redditivita'
import { leggiConsumi, type Quadro } from './clientConsumi'

// L'elenco amministrativo è autorizzato nel registro dei consumi di produzione.
// Nel pannello non occorrono email, identificativi dei dispositivi o nominativi degli acquirenti.
export function quadroProve(q:Quadro,utente:string):Redditivita{
  const ordini=q.ordini.filter(o=>o.stato==='accreditato' && o.mese===q.mese)
  const imprese=q.imprese.map((i,n)=>{
    const titolare=i.account.some(a=>a.id===utente)
    const acquisti=ordini.filter(o=>o.chiave===i.chiave)
    return {
      chiave:i.chiave,titolare,account:i.account.length,
      nome:titolare?'ARTECNA · Titolare':i.persona?i.nome:'Account online '+(n+1),
      file:i.file,dati:i.dati,traffico:i.traffico,dal:i.dal,
      abbonamento:i.abbonamento??null,ordini:acquisti.length,
      pacchetti:acquisti.reduce((s,o)=>s+o.centesimi,0),ai:[],
    }
  })
  return calcolaRedditivita({mese:q.mese,al:q.al,dal:q.al,piani:q.piani??[],versione:0,
    nonAttribuiti:q.nonAttribuiti,imprese,parametri:null,soloSimulazione:true})
}
export async function leggiRedditivita(db:SupabaseClient,utente:string):Promise<Redditivita>{
  return quadroProve(await leggiConsumi(db,utente),utente)
}
