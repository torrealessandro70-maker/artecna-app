import type { SupabaseClient } from '@supabase/supabase-js'

export type Dispositivo={id:string,nome:string,attiva:boolean,corrente:boolean,prima:string,ultima:string}
export type Persona={
  id:string,nome:string,cognome:string,email:string,telefono:string,ragioneSociale:string,
  partitaIva:string,citta:string,note:string,verificataIl:string|null
}
export type Richiesta={id:string,licenza:string,dispositivo:string,creata:string,scadenza:string,pronta:boolean}
export type Licenza={
  personaId:string|null,tipo:'demo'|'annuale'|'permanente',storico:Array<{data:string,evento:string}>
  id:string,nome:string,attiva:boolean,scaduta:boolean,creata:string,scadenza:string|null,
  limite:number,dispositivi:Dispositivo[]
}
export type RisultatoLicenza={ok:true,id?:string,titolare?:boolean,persone?:Persona[],richieste?:Richiesta[],licenze?:Licenza[],codice?:string,scadenza?:string|null}
const messaggi:Record<string,string>={
  attivazione:'Per usare gli archivi locali serve un codice di attivazione.',
  bloccata:'Licenza o dispositivo bloccato. Chiedi al titolare di riattivare l’accesso.',
  scaduta:'Licenza scaduta. Chiedi al titolare di rinnovarla.',
  codice:'Controlla il codice di attivazione e l’indirizzo email comunicato al titolare.',
  pianoAttivo:'C’è un abbonamento associato. Verifica prima il piano e i collegamenti in Abbonamenti.',
  pianoAssente:'Piano non disponibile. Aggiorna il listino e verifica l’abbonamento dell’impresa.',
  pianoScaduto:'Abbonamento scaduto. Contatta il titolare per il rinnovo prima di acquistare altro traffico.',
  ordineAperto:'C’è un ordine in attesa. Controlla gli ordini prima di continuare.',
  limiteAssente:'Per usare i pacchetti o limitare il traffico serve una quota mensile.',
  extraAttivo:'Sono presenti GB aggiuntivi per questo mese. Verifica gli accrediti prima di procedere.',
  conflittoConsumi:'Le condizioni o i collegamenti sono cambiati. Aggiorna i dati e controllali prima di riprovare.',
  duplicata:'Esiste già un licenziatario con questa email. Selezionalo dall’anagrafica.',
  anagrafica:'Chiedi al titolare di associare il tuo indirizzo email a questa licenza.',
  otp:'Il codice email non è corretto. Controlla le 8 cifre dell’ultimo messaggio.',
  scadutoOtp:'Il codice è scaduto o è già stato usato. Richiedine uno nuovo.',
  frequenza:'Attendi almeno un minuto tra le richieste. Puoi ricevere fino a 5 codici in 15 minuti.',
  tentativi:'Hai esaurito i 5 tentativi. Richiedi un nuovo codice.',
  posta:'Email non inviata. Riprova tra un minuto o contatta il titolare.',
  emailCambiata:'L’indirizzo è cambiato. Aggiorna l’elenco e controlla la scheda prima di riprovare.',
  provaIncerta:'Invio non confermato. Controlla la posta prima di riprovare.',
  mittente:'Il servizio di invio non è configurato. La prova non è partita.',
  aggiorna:'È disponibile una nuova versione. Ricarica l’app per continuare.',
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
    if((corpo.azione==='verifica'||corpo.azione==='confermaOtp') && risultato.scadenza!==null &&
       (typeof risultato.scadenza!=='string'|| !Number.isFinite(Date.parse(risultato.scadenza))))
      throw new ErroreLicenza('rete')
    return risultato as RisultatoLicenza
  }
  try{
    const scadenza=new Promise<never>((_,rifiuta)=>{
      const durata=corpo.azione==='provaEmail'?38000:corpo.azione==='richiediOtp'?32000:20000
      timer=setTimeout(()=>{controller.abort();rifiuta(new ErroreLicenza('rete'))},durata)
    })
    return await Promise.race([invia(),scadenza])
  }catch(e){throw e instanceof ErroreLicenza?e:new ErroreLicenza('rete')}
  finally{clearTimeout(timer)}
}
