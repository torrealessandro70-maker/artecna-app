import 'server-only'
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
const azioni = new Set(['titolare','elenco','crea','rinnova','statoLicenza','statoDispositivo','sostituisci','salvaPersona','associa'])
const stati: Record<string,number> = {
  duplicata:409, anagrafica:409, otp:400, scadutoOtp:410, frequenza:429, tentativi:429, posta:503, aggiorna:409,
  dati:400, codice:400, negato:403, sessione:401, bloccata:403, scaduta:403,
  attivazione:403, cookie:409, limite:409, assente:404, rete:503,
}
type Esito = {ok:boolean, id?:string, email?:string, errore?:string, titolare?:boolean, scadenza?:string|null, codice?:string}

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

async function esegui(p:Record<string,unknown>, chiave:string):Promise<Esito>{
  const r=await fetch(progetto+'/rest/v1/rpc/artecna_licenze_v2',{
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

// La risposta di ContentService può essere servita con un secondo GET.
// Il corpo della richiesta resta sull'endpoint configurato, senza inoltri.
async function inviaGmail(script:string,chiave:string,email:string,otp:string,id:string){
  const signal=AbortSignal.timeout(16000)
  let r=await fetch('https://script.google.com/macros/s/'+script+'/exec',{
    method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',redirect:'manual',signal,
    body:JSON.stringify({chiave,email,otp,id,istante:Date.now()}),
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

async function nuovaRichiesta(corpo:Record<string,unknown>,hashDispositivo:string,chiave:string){
  const codice=typeof corpo.codice==='string'?corpo.codice.toUpperCase().replace(/[-\s]/g,''):''
  const email=emailSingola(corpo.email)
  if(!/^AR[0-9A-F]{32}$/.test(codice) || !email)return errore('codice')
  if(!nomeValido(corpo.nome))return errore('dati')
  const script=process.env.ARTECNA_LICENZE_GMAIL_ID
  const token=process.env.ARTECNA_LICENZE_GMAIL_KEY
  if(!script || !/^[\w-]{40,160}$/.test(script) || !token || !/^[a-f0-9]{64}$/.test(token))return errore('posta')
  const id=randomUUID()
  const otp=randomInt(100000000).toString().padStart(8,'0')
  const hashOtp=improntaOtp(id,hashDispositivo,otp,chiave)
  const esito=await esegui({azione:'richiediOtp',id,hashOtp,hashDispositivo,hashCodice:hash(codice),
    nome:corpo.nome.trim(),email},chiave)
  if(!esito.ok)return errore(esito.errore||'rete')
  if(esito.id!==id || esito.email!==email || !esito.scadenza ||
     !await inviaGmail(script,token,esito.email,otp,id).catch(()=>false)){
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
  if(!azioni.has(azione) && !locale)return errore('dati')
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
