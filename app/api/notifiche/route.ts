import 'server-only'
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { chiavePubblica, inviaPush, validaIscrizione, type Iscrizione } from './trasporto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 40

const progetto = 'https://axuiaiglbahygsmeoypy.supabase.co'
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const categorie = new Set(['licenze','foto','consegne','agenda','sopralluoghi','scadenziario','pagamenti_fornitori','fatture_da_emettere','rapportini','interventi','manutenzioni'])
type Consegna = {id:string, iscrizione:Iscrizione, numero:number, categoria:string}
type Risultato = { ok:boolean, errore?:string, invii?:Consegna[], numero?:number, attivo?:boolean,
  titolare?:boolean, registri?:boolean, extra?:Record<string,number>, categorie?:string[], fino?:string }

function risposta(dati:object, status=200) {
  return NextResponse.json(dati,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}})
}
function errore(nome:string) {
  const codici:Record<string,number>={sessione:401,negato:403,dati:400,limite:409,frequenza:429,scaduta:410}
  return risposta({ok:false,errore:nome},codici[nome]||503)
}
async function registro(key:string,p:object):Promise<Risultato> {
  const r=await fetch(progetto+'/rest/v1/rpc/artecna_push_v1',{
    method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({p}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000),
  })
  if(!r.ok) throw new Error()
  const esito=await r.json()
  if(typeof esito?.ok!=='boolean') throw new Error()
  return esito
}

// Vercel Schedules invia la chiave esclusivamente all'esecuzione programmata.
// Il registro ricava destinatari e conteggi. Nessun parametro proviene dal browser.
export async function GET(req:NextRequest) {
  const segreto=process.env.CRON_SECRET
  const chiave=process.env.SUPABASE_SERVICE_ROLE_KEY
  if(!segreto || segreto.length<32 || !chiave || !chiavePubblica() ||
    process.env.VERCEL_ENV!=='production' || process.env.NEXT_PUBLIC_ARTECNA_LAB_MODE==='true')return errore('negato')
  const attesa=Buffer.from('Bearer '+segreto)
  const ricevuta=Buffer.from(req.headers.get('authorization')||'')
  if(attesa.length!==ricevuta.length || !timingSafeEqual(attesa,ricevuta))return errore('negato')
  try {return await distribuisci(chiave)} catch {return errore('rete')}
}

async function distribuisci(key:string) {
  const risultato=await registro(key,{azione:'ritira',id:randomUUID()})
  if(!risultato.ok || !Array.isArray(risultato.invii)) return errore('negato')
  const esiti=await Promise.all(risultato.invii.map(async ({id,iscrizione,categoria,numero})=>({
    id, esito:await inviaPush(iscrizione,{id,categoria,numero}),
  })))
  if(esiti.length && !(await registro(key,{azione:'esiti',esiti})).ok) return errore('rete')
  return risposta({ok:true})
}

export async function POST(req:NextRequest) {
  if(req.headers.get('content-type')?.split(';')[0]!=='application/json' || Number(req.headers.get('content-length'))>8192)
    return errore('dati')
  let corpo
  try {
    const testo=await req.text()
    if(testo.length>8192) return errore('dati')
    corpo=JSON.parse(testo)
  } catch { return errore('dati') }
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY
  if(!key || process.env.NEXT_PUBLIC_ARTECNA_LAB_MODE==='true' ||
    (process.env.VERCEL_ENV && process.env.VERCEL_ENV!=='production') || !chiavePubblica()) return errore('rete')
  try {
    const azione=corpo?.azione
    if(req.headers.get('origin')!==req.nextUrl.origin ||
      (req.headers.has('sec-fetch-site') && req.headers.get('sec-fetch-site')!=='same-origin')) return errore('negato')
    if(!['stato','salva','lette','disattiva','prova'].includes(azione)) return errore('dati')
    const token=req.headers.get('authorization')
    if(!token || !/^Bearer [A-Za-z0-9._-]{20,8192}$/.test(token)) return errore('sessione')
    const auth=await fetch(progetto+'/auth/v1/user',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000),
      headers:{apikey:key,Authorization:token}})
    if(!auth.ok) return errore([401,403].includes(auth.status)?'sessione':'rete')
    const user=await auth.json()
    if(!uuid.test(user?.id) || user.is_anonymous) return errore('sessione')
    const p:Record<string,unknown>={azione,utente:user.id}
    let iscrizione:Iscrizione|undefined
    if(azione!=='stato' || corpo.iscrizione!=null) {
      if(!validaIscrizione(corpo.iscrizione)) return errore('dati')
      const {endpoint,keys:{auth,p256dh}}=corpo.iscrizione
      iscrizione={endpoint,keys:{auth,p256dh}}
      p.iscrizione=iscrizione
      p.impronta=createHash('sha256').update(endpoint).digest('hex')
    }
    if(azione==='salva') {
      const lista=corpo.categorie
      if(!Array.isArray(lista) || !lista.length || lista.length>categorie.size || !lista.every(c=>categorie.has(c))) return errore('dati')
      p.categorie=[...new Set(lista)]
    }
    if(azione==='lette') {
      if(typeof corpo.fino!=='string' || !Number.isFinite(Date.parse(corpo.fino))) return errore('dati')
      p.fino=corpo.fino
    }
    const r=await registro(key,p)
    if(!r.ok) return errore(r.errore||'rete')
    let idProva: string | undefined
    if(azione==='prova' && iscrizione) {
      if(!r.attivo) return errore('negato')
      idProva=randomUUID()
      const esito=await inviaPush(iscrizione,{id:idProva,categoria:'prova',numero:r.numero||0})
      if(esito==='scaduta') {
        await registro(key,{...p,azione:'disattiva'})
        return errore('scaduta')
      }
      if(esito!=='ok') return errore('invio')
    }
    const {attivo,titolare,registri,categorie:scelte,extra,numero,fino}=r
    return risposta({ok:true,attivo,titolare,registri,categorie:scelte,extra,numero,fino,chiave:chiavePubblica(),idProva})
  } catch { return errore('rete') }
}
