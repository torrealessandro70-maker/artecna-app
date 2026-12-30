import 'server-only'
import { codiceValido, pianoValido } from '../../../lib/abbonamenti'
import { costiValidi } from '../../../lib/redditivita'
import { createHash, createHmac, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 40

// Stesso progetto del client desktop. Nessun indirizzo o ruolo è scelto dal richiedente.
const progetto = 'https://axuiaiglbahygsmeoypy.supabase.co'
const cookie = '__Host-artecna-licenza'
const idValido = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const hash = (valore:string) => createHash('sha256').update(valore).digest('hex')
const azioni = new Set(['titolare','elenco','crea','rinnova','statoLicenza','statoDispositivo','sostituisci','salvaPersona','associa','provaEmail'])
const consumi = new Set([
  'consumi','limitiConsumi','associaConsumi','traffico','quotaTraffico','offerteTraffico',
  'salvaPiano','assegnaPiano','rimuoviPiano',
  'ordinaTraffico','creaPacchetto','statoPacchetto','esitoOrdine',
])
const stati: Record<string,number> = {
  pianoAttivo:409, pianoAssente:409, pianoScaduto:409,
  ordineAperto:409, limiteAssente:409, extraAttivo:409,
  conflittoConsumi:409, duplicata:409, anagrafica:409, otp:400, scadutoOtp:410, frequenza:429, tentativi:429, posta:503, aggiorna:409,
  dati:400, codice:400, negato:403, sessione:401, bloccata:403, scaduta:403,
  attivazione:403, cookie:409, limite:409, assente:404, rete:503,
  emailCambiata:409, mittente:503, provaIncerta:503,
}
type Esito = {ok:boolean, id?:string, email?:string, errore?:string, titolare?:boolean, scadenza?:string|null, codice?:string,
  persone?:Array<{id:string,email:string}>}

function rispondi(r:Esito, nuovo?:string){
  const res=NextResponse.json(r,{
    status:r.ok?200:stati[r.errore||'']||503,
    headers:{'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'},
  })
  if(nuovo)res.cookies.set(cookie,nuovo,{
    secure:true,httpOnly:true,sameSite:'strict',path:'/',maxAge:365*86400,
  })
  return res
}
const errore=(nome:string)=>rispondi({ok:false,errore:nome})

async function esegui(p:Record<string,unknown>, chiave:string, misure:boolean|'redditivita'=false):Promise<Esito>{
  const rpc=misure==='redditivita'?'artecna_redditivita_v1':misure?'artecna_consumi_v2':'artecna_licenze_v2'
  const r=await fetch(progetto+'/rest/v1/rpc/'+rpc,{
    method:'POST',headers:{apikey:chiave,Authorization:'Bearer '+chiave,'Content-Type':'application/json'},
    body:JSON.stringify({p}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),
  })
  if(!r.ok)throw new Error()
  const risultato=await r.json()
  if(typeof risultato?.ok!=='boolean')throw new Error()
  return risultato
}

async function autenticato(req:NextRequest,chiave:string){
  const token=req.headers.get('authorization')
  if(!token || !/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(token))return
  // GoTrue valida il token e restituisce l'identità reale. Mai usare user_metadata o l'id del modulo.
  const r=await fetch(progetto+'/auth/v1/user',{
    headers:{apikey:chiave,Authorization:token},cache:'no-store',redirect:'error',
    signal:AbortSignal.timeout(8000),
  })
  if(!r.ok){
    if(r.status===401 || r.status===403)return
    throw new Error()
  }
  const user=await r.json()
  if(typeof user?.id==='string' && idValido.test(user.id) && !user.is_anonymous)return user.id
}

const nomeValido=(v:unknown):v is string=>typeof v==='string' && v.trim().length>0 &&
  v.length<=80 && !/[\p{Cc}\p{Cf}]/u.test(v)

const uuid=(v:unknown):v is string=>typeof v==='string' && idValido.test(v)
const impresa=(v:unknown)=>typeof v==='string' && /^[ap]:/.test(v) && uuid(v.slice(2))
const intero=(n:unknown,min:number,max:number)=>typeof n==='number' && Number.isSafeInteger(n) && n>=min && n<=max
const limite=(n:unknown)=>n===null || intero(n,1,1e15)

// L'identità proviene da GoTrue. Il registro controlla il ruolo, deriva il gruppo
// dell'acquirente e recupera quantità e prezzo dall'offerta alla versione scelta.
function parametriConsumi(azione:string,c:Record<string,unknown>){
  switch(azione){
    case 'consumi':
    case 'quotaTraffico':
    case 'offerteTraffico':
      return {}
    case 'traffico':
      if(uuid(c.id) && intero(c.byte,1,2**30))return {id:c.id,byte:c.byte}
      break
    case 'limitiConsumi': {
      if(!impresa(c.chiave) || !limite(c.spazio) || !limite(c.traffico) || !intero(c.versione,0,2147483646))break
      const base={chiave:c.chiave,spazio:c.spazio,traffico:c.traffico,versione:c.versione}
      // I client precedenti omettono la modalità. Il registro impedisce che
      // la loro richiesta azzeri una restrizione configurata successivamente.
      if(c.modalita===undefined)return base
      if(c.modalita==='avviso' || (c.traffico!==null && (c.modalita==='parziale' || c.modalita==='blocco')))
        return {...base,modalita:c.modalita}
      break
    }
    case 'salvaPiano': {
      if(!pianoValido(c) || c.versione===2147483647)break
      const {codice,versione,attivo,mensile,annuale,spazio,traffico,moduli}=c
      return {codice,versione,attivo,mensile,annuale,spazio,traffico,moduli}
    }
    case 'assegnaPiano': {
      const {chiave,versione,codice,versionePiano,periodicita,modalita,rinnovo}=c
      if(impresa(chiave) && intero(versione,0,2147483646) && codiceValido(codice) &&
        intero(versionePiano,1,2147483647) && (periodicita==='mensile'||periodicita==='annuale') &&
        (modalita==='avviso'||modalita==='parziale'||modalita==='blocco') && typeof rinnovo==='boolean')
        return {chiave,versione,codice,versionePiano,periodicita,modalita,rinnovo}
      break
    }
    case 'rimuoviPiano':
      if(impresa(c.chiave) && intero(c.versione,1,2147483646))
        return {chiave:c.chiave,versione:c.versione}
      break
    case 'associaConsumi':
      if(uuid(c.account) && ((c.precedente===null && uuid(c.persona)) || (uuid(c.precedente) && c.persona===null)))
        return {account:c.account,persona:c.persona,precedente:c.precedente}
      break
    case 'ordinaTraffico':
      if(uuid(c.id) && uuid(c.pacchetto) && impresa(c.chiave) && intero(c.versione,1,2147483647))
        return {id:c.id,pacchetto:c.pacchetto,chiave:c.chiave,versione:c.versione}
      break
    case 'creaPacchetto':
      if(uuid(c.id) && intero(c.byte,1,1e12) && intero(c.centesimi,1,100000000))
        return {id:c.id,byte:c.byte,centesimi:c.centesimi}
      break
    case 'statoPacchetto':
      if(uuid(c.id) && intero(c.versione,1,2147483646) && typeof c.attivo==='boolean')
        return {id:c.id,versione:c.versione,attivo:c.attivo}
      break
    case 'esitoOrdine':
      if(uuid(c.id) && impresa(c.chiave) && (c.stato==='accreditato' || c.stato==='annullato'))
        return {id:c.id,chiave:c.chiave,stato:c.stato}
      break
  }
  return null
}

function emailSingola(x:unknown){
  if(typeof x!=='string')return
  const email=x.trim().toLowerCase()
  if(email.length>254 || email.includes('..') || email.startsWith('.') || email.includes('.@'))return
  // Indirizzo singolo, mai liste, nomi visualizzati o intestazioni.
  if(/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(email))return email
}
function profilo(valore:unknown){
  if(!valore || typeof valore!=='object' || Array.isArray(valore))return
  const persona=valore as Record<string,unknown>
  const email=emailSingola(persona.email)
  if(!email)return
  const dati:Record<string,string>={email}
  for(const [k,max] of Object.entries({nome:60,cognome:60,telefono:35,ragioneSociale:120,partitaIva:24,citta:90,note:1000})){
    const v=persona[k]??''
    if(typeof v!=='string' || v.length>max || /[\p{Cc}\p{Cf}]/u.test(k==='note'?v.replace(/[\r\n\t]/g,''):v))return
    dati[k]=v.trim()
  }
  if(dati.nome && dati.cognome)return dati
}

function improntaOtp(id:string,dispositivo:string,otp:string,segreto:string){
  return createHmac('sha256',segreto).update(['artecna-otp-v2',id,dispositivo,otp].join('|')).digest('hex')
}

type Mittente={script:string,chiave:string}
function mittenteGmail():Mittente|undefined{
  const script=process.env.ARTECNA_LICENZE_GMAIL_ID
  const chiave=process.env.ARTECNA_LICENZE_GMAIL_KEY
  if(script && /^[\w-]{40,160}$/.test(script) && chiave && /^[a-f0-9]{64}$/.test(chiave))return {script,chiave}
}

// La risposta di ContentService può essere servita con un secondo GET.
// Il corpo della richiesta resta sull'endpoint configurato, senza inoltri.
async function inviaGmail({script,chiave}:Mittente,email:string,id:string,messaggio:{otp:string}|{prova:true}){
  const signal=AbortSignal.timeout(16000)
  // Il servizio accetta sempre otto cifre. Nella prova ignora il valore fisso e non lo invia.
  const contenuto='prova' in messaggio?{prova:true,otp:'00000000'}:messaggio
  let r=await fetch('https://script.google.com/macros/s/'+script+'/exec',{
    method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',redirect:'manual',signal,
    body:JSON.stringify({chiave,email,...contenuto,id,istante:Date.now()}),
  })
  if(r.status===302 || r.status===303){
    const url=new URL(r.headers.get('location')||'')
    if(url.origin!=='https://script.googleusercontent.com' || url.username || url.password)return false
    r=await fetch(url,{method:'GET',cache:'no-store',redirect:'error',signal})
  }
  if(!r.ok)return false
  const risultato=await r.json()
  return risultato?.ok===true && risultato.id===id
}

async function provaEmail(corpo:Record<string,unknown>,utente:string,chiave:string){
  const confermata=emailSingola(corpo.email)
  if(!uuid(corpo.id) || !confermata)return errore('dati')
  // La lettura dell'elenco è riservata al titolare. L'indirizzo mostrato serve solo per confronto.
  const registro=await esegui({azione:'elenco',utente},chiave)
  if(!registro.ok)return errore(registro.errore||'negato')
  if(!Array.isArray(registro.persone))return errore('rete')
  const persona=registro.persone.find(p=>p.id===corpo.id)
  if(!persona)return errore('assente')
  const email=emailSingola(persona.email)
  if(!email || email!==confermata)return errore('emailCambiata')
  const mittente=mittenteGmail()
  if(!mittente)return errore('mittente')
  // Il mittente deduplica le prove allo stesso indirizzo nello stesso minuto, anche da schede diverse.
  const h=hash('prova-email|'+email+'|'+Math.floor(Date.now()/60000))
  const id=[h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20,32)].join('-')
  const accettata=await inviaGmail(mittente,email,id,{prova:true}).catch(()=>false)
  return accettata?rispondi({ok:true}):errore('provaIncerta')
}

async function nuovaRichiesta(corpo:Record<string,unknown>,hashDispositivo:string,chiave:string){
  const codice=typeof corpo.codice==='string'?corpo.codice.toUpperCase().replace(/[-\s]/g,''):''
  const email=emailSingola(corpo.email)
  if(!/^AR[0-9A-F]{32}$/.test(codice) || !email)return errore('codice')
  if(!nomeValido(corpo.nome))return errore('dati')
  const mittente=mittenteGmail()
  if(!mittente)return errore('posta')
  const id=randomUUID()
  const otp=randomInt(100000000).toString().padStart(8,'0')
  const hashOtp=improntaOtp(id,hashDispositivo,otp,chiave)
  const esito=await esegui({azione:'richiediOtp',id,hashOtp,hashDispositivo,hashCodice:hash(codice),
    nome:corpo.nome.trim(),email},chiave)
  if(!esito.ok)return errore(esito.errore||'rete')
  if(esito.id!==id || esito.email!==email || !esito.scadenza ||
     !await inviaGmail(mittente,esito.email,id,{otp}).catch(()=>false)){
    await esegui({azione:'annullaOtp',id,hashDispositivo},chiave).catch(()=>null)
    return errore('posta')
  }
  return rispondi({ok:true,id,scadenza:esito.scadenza})
}

export async function POST(req:NextRequest){
  const origine=req.headers.get('origin')
  if(!origine || origine!==req.nextUrl.origin ||
    (req.headers.has('sec-fetch-site') && req.headers.get('sec-fetch-site')!=='same-origin'))return errore('negato')
  if(req.headers.get('content-type')?.split(';')[0]!=='application/json' ||
    Number(req.headers.get('content-length'))>8192)return errore('dati')
  let corpo
  try{
    const testo=await req.text()
    if(testo.length>8192)return errore('dati')
    corpo=JSON.parse(testo)
  }catch{return errore('dati')}
  const azione=corpo?.azione
  if(azione==='attiva')return errore('aggiorna')
  const locale=azione==='richiediOtp' || azione==='confermaOtp' || azione==='verifica'
  const redditivita=azione==='redditivita'||azione==='salvaCosti'
  if(!azioni.has(azione) && !locale && !consumi.has(azione) && !redditivita)return errore('dati')
  const chiave=process.env.SUPABASE_SERVICE_ROLE_KEY
  if(!chiave || process.env.NEXT_PUBLIC_ARTECNA_LAB_MODE==='true' ||
    (process.env.VERCEL_ENV && process.env.VERCEL_ENV!=='production'))return errore('rete')
  try{
    if(locale){
      if(azione==='verifica' && req.headers.has('authorization')){
        const utente=await autenticato(req,chiave)
        if(utente && (await esegui({azione:'titolare',utente},chiave)).titolare===true)
          return rispondi({ok:true,titolare:true,scadenza:null})
      }
      const dispositivo=req.cookies.get(cookie)?.value
      if(!dispositivo || !/^[0-9a-f]{64}$/.test(dispositivo)){
        // Prima di consumare un posto accertati che il browser conservi il cookie.
        return rispondi({ok:false,errore:azione==='verifica'?'attivazione':'cookie'},randomBytes(32).toString('hex'))
      }
      const hashDispositivo=hash(dispositivo)
      if(azione==='verifica')return rispondi(await esegui({azione,hashDispositivo},chiave))
      if(azione==='richiediOtp')return await nuovaRichiesta(corpo,hashDispositivo,chiave)
      if(!uuid(corpo.id) || typeof corpo.otp!=='string' || !/^[0-9]{8}$/.test(corpo.otp))return errore('otp')
      return rispondi(await esegui({azione,id:corpo.id,hashDispositivo,
        hashOtp:improntaOtp(corpo.id,hashDispositivo,corpo.otp,chiave)},chiave))
    }

    const utente=await autenticato(req,chiave)
    if(!utente)return errore('sessione')
    if(redditivita){
      // La scrittura delle misure AI non è un'azione del client.
      const controllo=await esegui({azione:'titolare',utente},chiave)
      if(!controllo.ok || controllo.titolare!==true)return errore('negato')
      if(azione==='redditivita')return rispondi(await esegui({azione,utente},chiave,'redditivita'))
      const {versione,parametri}=corpo
      if(!intero(versione,0,2147483646) || !costiValidi(parametri))return errore('dati')
      return rispondi(await esegui({azione,utente,versione,parametri},chiave,'redditivita'))
    }
    if(consumi.has(azione)){
      const dati=parametriConsumi(azione,corpo)
      if(!dati)return errore('dati')
      return rispondi(await esegui({azione,utente,...dati},chiave,true))
    }
    if(azione==='provaEmail')return await provaEmail(corpo,utente,chiave)
    // Ricostruzione esplicita dei soli argomenti ammessi, incluse le azioni amministrative.
    const p:Record<string,unknown>={azione,utente}
    if(!['titolare','elenco','crea'].includes(azione) && !(azione==='salvaPersona' && corpo.id===undefined)){
      if(typeof corpo.id!=='string' || !idValido.test(corpo.id))return errore('dati')
      p.id=corpo.id
    }
    if(azione==='statoLicenza' || azione==='statoDispositivo'){
      if(typeof corpo.attiva!=='boolean')return errore('dati')
      p.attiva=corpo.attiva
    }
    if(azione==='crea' || azione==='rinnova'){
      if(![0,15,30,365].includes(corpo.giorni))return errore('dati')
      p.giorni=corpo.giorni
    }
    if(azione==='crea'){
      if(!Number.isInteger(corpo.limite) || corpo.limite<1 || corpo.limite>20)
        return errore('dati')
      p.limite=corpo.limite
    }
    if(azione==='associa' || (azione==='crea' && corpo.personaId!==undefined)){
      if(!uuid(corpo.personaId) || corpo.persona!==undefined)return errore('dati')
      p.personaId=corpo.personaId
    }else if(azione==='salvaPersona' || azione==='crea'){
      const persona=profilo(corpo.persona)
      if(!persona)return errore('dati')
      p.persona=persona
    }
    let codice:string|undefined
    if(azione==='crea' || azione==='sostituisci'){
      const numero=randomBytes(16).toString('hex').toUpperCase()
      p.hashCodice=hash('AR'+numero)
      codice='AR-'+numero.match(/.{4}/g)!.join('-')
    }
    const esito=await esegui(p,chiave)
    if(esito.ok && codice)esito.codice=codice
    return rispondi(esito)
  }catch{return errore('rete')}
}
