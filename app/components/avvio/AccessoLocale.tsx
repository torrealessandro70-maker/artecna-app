'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, KeyRound, Mail, RefreshCw } from 'lucide-react'
import { supabase } from '../../../lib/supabaseClient'
import { ErroreLicenza, richiediLicenza } from './clientLicenze'
import css from './Avvio.module.css'

type Props={inUso:boolean,indietro:()=>void,children:ReactNode}
const senzaRete=()=>new ErroreLicenza('rete')

export function useLicenza(){
  const [errore,blocca]=useState<ErroreLicenza>()
  const [attesa,attendi]=useState(false)
  const [abilitato,abilita]=useState(false)
  const verificaInCorso=useRef<Promise<boolean>|null>(null)
  const controlla=useCallback(()=>{
    if(verificaInCorso.current)return verificaInCorso.current
    attendi(true)
    const richiesta=(async()=>{
      try{
        // Anche dopo l'attivazione, il server deve riconoscere il cookie del browser.
        await richiediLicenza(supabase,{azione:'verifica'})
        blocca(undefined)
        abilita(true)
        return true
      }catch(e){
        blocca(e instanceof ErroreLicenza?e:senzaRete())
        return false
      }finally{
        verificaInCorso.current=null
        attendi(false)
      }
    })()
    verificaInCorso.current=richiesta
    return richiesta
  },[])
  return {errore,attesa,abilitato,controlla}
}

export default function AccessoLocale({inUso,indietro,children,licenza}:Props & {licenza:ReturnType<typeof useLicenza>}){
  const {errore,attesa,abilitato,controlla}=licenza
  const dialogo=useRef<HTMLDialogElement>(null)
  const [iniziato,inizia]=useState(false)
  const chiuso=!iniziato || !!errore
  useEffect(()=>{
    let corrente=true
    const aggiorna=()=>{
      if(!document.hidden)void controlla().then(ok=>{if(corrente && ok)inizia(true)})
    }
    aggiorna()
    const timer=setInterval(aggiorna,60000)
    document.addEventListener('visibilitychange',aggiorna)
    window.addEventListener('pageshow',aggiorna)
    window.addEventListener('online',aggiorna)
    return ()=>{
      corrente=false
      clearInterval(timer)
      document.removeEventListener('visibilitychange',aggiorna)
      window.removeEventListener('pageshow',aggiorna)
      window.removeEventListener('online',aggiorna)
    }
  },[controlla])
  useEffect(()=>{
    const d=dialogo.current
    if(!chiuso || !d)return
    d.showModal()
    return ()=>d.close()
  },[chiuso])
  async function verifica(){
    if(await controlla())inizia(true)
  }
  function esci(){
    if(!inUso || !abilitato || window.confirm('Tornare alle aziende? Eventuali modifiche non salvate andranno perse.'))indietro()
  }
  return <>
    {iniziato && children}
    {chiuso && <dialog ref={dialogo} className={css.modale+' '+css.licenza} aria-labelledby="titolo-licenza" onCancel={e=>e.preventDefault()}>
      <div className={css.etichetta}>ARTECNA OS · Archivio locale</div>
      <h2 id="titolo-licenza">{!errore?'Verifica della licenza…':errore.motivo==='attivazione'?'Attiva ARTECNA OS':'Verifica della licenza'}</h2>
      <div className={css.form}>
        {errore && <>
          <Attivazione errore={errore} attesa={attesa} verifica={verifica}/>
          <button type="button" className={css.secondario} disabled={attesa} onClick={()=>void verifica()}>
            <RefreshCw size={17}/>{attesa?'Verifica in corso…':'Verifica di nuovo'}</button>
          {iniziato && <small>Lavoro in pausa. Dopo la verifica puoi riprendere da dove eri rimasto.</small>}
        </>}
        <button type="button" className={css.link} onClick={esci}><ArrowLeft size={17}/>Torna alle aziende</button>
      </div>
    </dialog>}
  </>
}
type DatiInvito={codice:string,email:string,nome:string}
function Attivazione({errore,attesa,verifica}:{errore:ErroreLicenza,attesa:boolean,verifica:()=>Promise<void>}){
  const [invito,memorizza]=useState<DatiInvito>()
  const [richiesta,imposta]=useState<string>()
  const [avviso,avvisa]=useState('')
  const [lavoro,segnala]=useState('')
  const [secondi,conto]=useState(0)
  const campo=useRef<HTMLInputElement>(null)
  const occupato=useRef(false)
  useEffect(()=>{
    if(!richiesta)return
    campo.current?.focus()
    const fine=Date.now()+60000
    const aggiorna=()=>{
      const resta=Math.max(0,Math.ceil((fine-Date.now())/1000))
      conto(resta)
      if(!resta)clearInterval(timer)
    }
    const timer=setInterval(aggiorna,1000)
    return ()=>clearInterval(timer)
  },[richiesta])
  async function invia(dati:DatiInvito){
    if(occupato.current)return
    occupato.current=true
    avvisa('');segnala('Invio in corso…')
    try{
      const esito=await richiediLicenza(supabase,{azione:'richiediOtp',...dati})
      if(!esito.id)throw senzaRete()
      memorizza(dati)
      conto(60)
      imposta(esito.id)
    }catch(e){avvisa(e instanceof ErroreLicenza?e.message:senzaRete().message)}
    finally{occupato.current=false;segnala('')}
  }
  async function conferma(evento:FormEvent<HTMLFormElement>){
    evento.preventDefault()
    if(occupato.current || attesa)return
    const dati=new FormData(evento.currentTarget)
    const valore=(k:string)=>String(dati.get(k)||'').trim()
    if(!richiesta)return invia({codice:valore('codice'),email:valore('email'),nome:valore('nome')})
    occupato.current=true
    avvisa('');segnala('Verifica in corso…')
    try{
      await richiediLicenza(supabase,{azione:'confermaOtp',id:richiesta,otp:valore('otp')})
      await verifica()
    }catch(e){avvisa(e instanceof ErroreLicenza?e.message:senzaRete().message)}
    finally{occupato.current=false;segnala('')}
  }
  return <form className={css.form} onSubmit={conferma}>
    {(!richiesta || errore.motivo==='rete') && <p role={errore.motivo==='attivazione'?'status':'alert'}>{errore.message}</p>}
    <fieldset className={css.form} disabled={!!lavoro || attesa}>
      {richiesta && invito ? <>
        <p role="status">Abbiamo inviato un codice a <b>{invito.email}</b>. Vale per 10 minuti e si usa una sola volta.</p>
        <label>Codice ricevuto via email<input key={richiesta} ref={campo} name="otp" autoComplete="one-time-code" inputMode="numeric"
          required minLength={8} maxLength={8} pattern="[0-9]{8}" placeholder="8 cifre"/></label>
        <small>Se non trovi l’email, controlla anche lo spam. Dopo 5 tentativi serve un nuovo codice.</small>
        {avviso && <p role="alert">{avviso}</p>}
        <button type="submit" className={css.primario}><KeyRound size={17}/>{lavoro||'Attiva dispositivo'}</button>
        <div className={css.riga}>
          <button type="button" className={css.link} onClick={()=>{imposta(undefined);avvisa('')}}>Cambia dati</button>
          <button type="button" className={css.link} disabled={secondi>0} onClick={()=>void invia(invito)}>
            Invia di nuovo{secondi?' ('+secondi+' s)':''}</button>
        </div>
      </>:<>
        <label>Codice di attivazione<input name="codice" required autoComplete="off" autoCapitalize="characters" spellCheck={false} defaultValue={invito?.codice} maxLength={70} placeholder="Incolla il codice ricevuto"/></label>
        <label>Email del licenziatario<input type="email" name="email" required autoComplete="email" autoCapitalize="none" maxLength={254} defaultValue={invito?.email} placeholder="Indirizzo comunicato al titolare"/></label>
        <label>Nome del dispositivo<input name="nome" required maxLength={80} defaultValue={invito?.nome||nomeDispositivo()} placeholder="Ad esempio PC ufficio"/></label>
        <small>Ogni browser o profilo può occupare un posto. Il titolare vedrà il nome del dispositivo, la data di attivazione e l’ultima verifica. I registri restano sul dispositivo.</small>
        {avviso && <p role="alert">{avviso}</p>}
        <button type="submit" className={css.primario}><Mail size={17}/>{lavoro||'Invia codice via email'}</button>
      </>}
    </fieldset>
  </form>
}

function nomeDispositivo(){
  const ua=navigator.userAgent
  if(/iPad/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1))return 'iPad'
  if(/iPhone/.test(ua))return 'iPhone'
  if(/Android/.test(ua))return 'Android'
  if(/Windows/.test(ua))return 'PC Windows'
  return 'Il mio dispositivo'
}
