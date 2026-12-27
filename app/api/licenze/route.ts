import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Stesso progetto del client desktop. Nessun indirizzo o ruolo è scelto dal richiedente.
const progetto = 'https://axuiaiglbahygsmeoypy.supabase.co'
const cookie = '__Host-artecna-licenza'
const idValido = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const hash = (valore:string) => createHash('sha256').update(valore).digest('hex')
const azioni = new Set(['titolare','elenco','crea','rinnova','statoLicenza','statoDispositivo','sostituisci'])
const stati: Record<string,number> = {
  dati:400, codice:400, negato:403, sessione:401, bloccata:403, scaduta:403,
  attivazione:403, cookie:409, limite:409, assente:404, rete:503,
}
type Esito = {ok:boolean, errore?:string, titolare?:boolean, scadenza?:string|null, codice?:string}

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
  const r=await fetch(progetto+'/rest/v1/rpc/artecna_licenze_v1',{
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

export async function POST(req:NextRequest){
  const origine=req.headers.get('origin')
  if(!origine || origine!==req.nextUrl.origin ||
    (req.headers.has('sec-fetch-site') && req.headers.get('sec-fetch-site')!=='same-origin'))return errore('negato')
  if(req.headers.get('content-type')?.split(';')[0]!=='application/json' ||
    Number(req.headers.get('content-length'))>2048)return errore('dati')
  let corpo
  try{
    const testo=await req.text()
    if(testo.length>2048)return errore('dati')
    corpo=JSON.parse(testo)
  }catch{return errore('dati')}
  const azione=corpo?.azione
  if(!azioni.has(azione) && azione!=='attiva' && azione!=='verifica')return errore('dati')
  const chiave=process.env.SUPABASE_SERVICE_ROLE_KEY
  if(!chiave || process.env.NEXT_PUBLIC_ARTECNA_LAB_MODE==='true' ||
    (process.env.VERCEL_ENV && process.env.VERCEL_ENV!=='production'))return errore('rete')
  try{
    if(azione==='attiva' || azione==='verifica'){
      if(azione==='verifica' && req.headers.has('authorization')){
        const utente=await autenticato(req,chiave)
        if(utente && (await esegui({azione:'titolare',utente},chiave)).titolare===true)
          return rispondi({ok:true,titolare:true,scadenza:null})
      }
      const dispositivo=req.cookies.get(cookie)?.value
      if(!dispositivo || !/^[0-9a-f]{64}$/.test(dispositivo)){
        // Prima di consumare un posto accertati che il browser conservi il cookie.
        return rispondi({ok:false,errore:azione==='attiva'?'cookie':'attivazione'},randomBytes(32).toString('hex'))
      }
      const hashDispositivo=hash(dispositivo)
      if(azione==='verifica')return rispondi(await esegui({azione,hashDispositivo},chiave))
      const codice=typeof corpo.codice==='string'?corpo.codice.toUpperCase().replace(/[-\s]/g,''):''
      if(!/^AR[0-9A-F]{32}$/.test(codice))return errore('codice')
      if(!nomeValido(corpo.nome))return errore('dati')
      return rispondi(await esegui({azione,hashDispositivo,hashCodice:hash(codice),nome:corpo.nome.trim()},chiave))
    }

    const utente=await autenticato(req,chiave)
    if(!utente)return errore('sessione')
    // Ricostruzione esplicita dei soli argomenti ammessi, incluse le azioni amministrative.
    const p:Record<string,unknown>={azione,utente}
    if(!['titolare','elenco','crea'].includes(azione)){
      if(typeof corpo.id!=='string' || !idValido.test(corpo.id))return errore('dati')
      p.id=corpo.id
    }
    if(azione==='statoLicenza' || azione==='statoDispositivo'){
      if(typeof corpo.attiva!=='boolean')return errore('dati')
      p.attiva=corpo.attiva
    }
    if(azione==='crea' || azione==='rinnova'){
      if(![0,15,30].includes(corpo.giorni))return errore('dati')
      p.giorni=corpo.giorni
    }
    if(azione==='crea'){
      if(!nomeValido(corpo.nome) || !Number.isInteger(corpo.limite) || corpo.limite<1 || corpo.limite>20)
        return errore('dati')
      p.nome=corpo.nome.trim()
      p.limite=corpo.limite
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
