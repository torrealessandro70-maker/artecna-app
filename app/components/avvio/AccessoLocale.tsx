'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, KeyRound, RefreshCw } from 'lucide-react'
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
  const controlla=useCallback((azione?:{codice:string,nome:string})=>{
    if(verificaInCorso.current)return verificaInCorso.current
    attendi(true)
    const richiesta=(async()=>{
      try{
        if(azione)await richiediLicenza(supabase,{azione:'attiva',...azione})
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
  async function verifica(dati?:{codice:string,nome:string}){
    if(await controlla(dati))inizia(true)
  }
  function attiva(evento:FormEvent<HTMLFormElement>){
    evento.preventDefault()
    if(attesa)return
    const form=new FormData(evento.currentTarget)
    void verifica({codice:String(form.get('codice')||''),nome:String(form.get('nome')||'')})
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
          <p role={errore.motivo==='attivazione'?'status':'alert'}>{errore.message}</p>
          {errore.motivo!=='rete' && <form onSubmit={attiva}>
            <fieldset className={css.form} disabled={attesa}>
              <label>Codice di attivazione<input name="codice" required autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={70} placeholder="Incolla il codice ricevuto"/></label>
              <label>Nome del dispositivo<input name="nome" required maxLength={80} defaultValue={nomeDispositivo()} placeholder="Ad esempio PC ufficio"/></label>
              <small>L’attivazione vale per questo browser o per l’app installata. Il titolare vedrà il nome scelto, la data di attivazione e l’ultima verifica. I registri rimangono sul dispositivo.</small>
              <button type="submit" className={css.primario}><KeyRound size={17}/>Attiva dispositivo</button>
            </fieldset>
          </form>}
          <button type="button" className={css.secondario} disabled={attesa} onClick={()=>void verifica()}>
            <RefreshCw size={17}/>{attesa?'Verifica in corso…':'Verifica di nuovo'}</button>
          {iniziato && <small>Lavoro in pausa. Dopo la verifica puoi riprendere da dove eri rimasto.</small>}
        </>}
        <button type="button" className={css.link} onClick={esci}><ArrowLeft size={17}/>Torna alle aziende</button>
      </div>
    </dialog>}
  </>
}
function nomeDispositivo(){
  const ua=navigator.userAgent
  if(/iPad/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1))return 'iPad'
  if(/iPhone/.test(ua))return 'iPhone'
  if(/Android/.test(ua))return 'Android'
  if(/Windows/.test(ua))return 'PC Windows'
  return 'Il mio dispositivo'
}
