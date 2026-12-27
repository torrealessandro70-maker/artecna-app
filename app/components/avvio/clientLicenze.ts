import type { SupabaseClient } from '@supabase/supabase-js'

export type Dispositivo={id:string,nome:string,attiva:boolean,corrente:boolean,prima:string,ultima:string}
export type Licenza={
  id:string,nome:string,attiva:boolean,scaduta:boolean,creata:string,scadenza:string|null,
  limite:number,dispositivi:Dispositivo[]
}
export type RisultatoLicenza={ok:true,titolare?:boolean,licenze?:Licenza[],codice?:string,scadenza?:string|null}
const messaggi:Record<string,string>={
  attivazione:'Per usare gli archivi locali serve un codice di attivazione.',
  bloccata:'Licenza o dispositivo bloccato. Chiedi al titolare di riattivare l’accesso.',
  scaduta:'Licenza scaduta. Chiedi al titolare di rinnovarla.',
  codice:'Codice non valido. Controlla il codice ricevuto e riprova.',
  limite:'Il numero di dispositivi autorizzati è stato raggiunto. Contatta il titolare.',
  sessione:'Sessione scaduta. Accedi di nuovo alla tua azienda.',
  negato:'Operazione riservata al titolare.',
  assente:'Voce non trovata. Aggiorna l’elenco.',
  dati:'Controlla i dati inseriti e riprova.',
  cookie:'Consenti i cookie per questo sito e riprova. Nessun posto è stato occupato.',
  rete:'Verifica delle licenze non disponibile. Controlla la connessione e riprova.',
}
export class ErroreLicenza extends Error {
  constructor(public motivo:string){super(messaggi[motivo]||messaggi.rete)}
}

export async function richiediLicenza(db:SupabaseClient,corpo:Record<string,unknown>,utente?:string):Promise<RisultatoLicenza>{
  const headers:Record<string,string>={'Content-Type':'application/json'}
  const controller=new AbortController()
  let timer:ReturnType<typeof setTimeout>|undefined
  async function invia(){
    if(utente || corpo.azione==='verifica'){
      const {data:{session}}=await db.auth.getSession()
      if(utente && (!session || session.user.id!==utente))throw new ErroreLicenza('sessione')
      if(session?.access_token)headers.Authorization='Bearer '+session.access_token
    }
    const res=await fetch('/api/licenze',{
      method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',headers,
      signal:controller.signal,body:JSON.stringify(corpo),
    })
    const risultato=await res.json()
    if(!res.ok || risultato?.ok!==true)throw new ErroreLicenza(risultato?.errore||'rete')
    if((corpo.azione==='verifica'||corpo.azione==='attiva') && risultato.scadenza!==null &&
       (typeof risultato.scadenza!=='string'|| !Number.isFinite(Date.parse(risultato.scadenza))))
      throw new ErroreLicenza('rete')
    return risultato as RisultatoLicenza
  }
  try{
    const scadenza=new Promise<never>((_,rifiuta)=>{
      timer=setTimeout(()=>{controller.abort();rifiuta(new ErroreLicenza('rete'))},20000)
    })
    return await Promise.race([invia(),scadenza])
  }catch(e){throw e instanceof ErroreLicenza?e:new ErroreLicenza('rete')}
  finally{clearTimeout(timer)}
}
