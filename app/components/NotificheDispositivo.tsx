'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { BellRing, Camera, CalendarDays, ClipboardCheck, KeyRound, ReceiptText, Wallet, CalendarClock, FileText, ClipboardClock, Phone, Wrench } from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import { osservaRientro } from '../hooks/rientro'
import css from './NotificheDispositivo.module.css'

const canali = [
  ['agenda','Appuntamenti e attività',CalendarDays],
  ['interventi','Interventi da eseguire',Phone],
  ['manutenzioni','Manutenzioni in scadenza',Wrench],
  ['sopralluoghi','Sopralluoghi',CalendarClock],
  ['consegne','Nuovi rapportini degli operai',ClipboardCheck],
  ['foto','Nuove foto di cantiere',Camera],
  ['scadenziario','Scadenze fiscali',ReceiptText],
  ['pagamenti_fornitori','Pagamenti ai fornitori',Wallet],
  ['licenze','Nuove attivazioni di licenza',KeyRound],
  ['rapportini','Rapportini attesi',ClipboardClock],
  ['fatture_da_emettere','Fatture da emettere',FileText],
] as const
const messaggi:Record<string,string>={
  sessione:'Accedi di nuovo per gestire le notifiche.',
  negato:'Iscrizione non disponibile per questo account. Controlla il profilo del browser.',
  dati:'Iscrizione non valida. Riprova dall’app aggiornata.',
  limite:'Hai raggiunto il limite di 15 dispositivi. Disattiva le notifiche su uno di quelli inutilizzati.',
  frequenza:'Per una nuova prova attendi un minuto.',
  scaduta:'Iscrizione scaduta. Attiva di nuovo le notifiche.',
  invio:'Il servizio non ha confermato la prova. Riprova più tardi.',
  rete:'Servizio notifiche non disponibile. Controlla la rete e premi Rileggi.',
  permesso:'Autorizzazione non concessa. Per ricevere avvisi consenti le notifiche nelle impostazioni del dispositivo o del sito.',
  locale:'Il browser non è riuscito a mostrare la prova locale. Controlla i permessi delle notifiche del dispositivo.',
}
type Stato={attivo:boolean,titolare:boolean,registri?:boolean,categorie:string[],extra:Record<string,number>,numero:number,fino:string,chiave:string,idProva?:string}
export type RegistroAvviso='interventi'|'manutenzioni'
function registro(id:string):id is RegistroAvviso {
  return id==='interventi'||id==='manutenzioni'
}
function disponibile(id:string,dati:Stato) {
  if(registro(id))return dati.registri===true
  return id!=='licenze'||dati.titolare
}
type Props={utente:string,onRegistro?:(id:RegistroAvviso)=>void,vista:'centro'|'preferenze'|null,rilettura:number,onApri:()=>void,onExtra:(n:number)=>void}
type Operazione='stato'|'salva'|'disattiva'|'prova'|'lette'
const cacheDiagnosi = 'artecna-diagnosi-notifiche-v1'
const percorsoDiagnosi = '/__artecna_diagnosi_notifiche__/'

async function richiedi(utente:string,azione:Operazione,iscrizione:PushSubscription|null,opzioni:object={}):Promise<Stato>{
  const {data:{session}}=await supabase.auth.getSession()
  if(!session || session.user.id!==utente) throw Error('sessione')
  const res=await fetch('/api/notifiche',{
    method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({azione,iscrizione,...opzioni}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(22000),
  })
  const r=await res.json()
  if(!res.ok || r?.ok!==true)throw Error(r?.errore || 'rete')
  return r
}
async function icona(numero:number,reg?:ServiceWorkerRegistration,chiudi=false){
  try{
    if(numero>0)await navigator.setAppBadge?.(numero)
    else await navigator.clearAppBadge?.()
  }catch{ /* Il browser può mostrare solo il pallino. */ }
  if(chiudi && reg)try{
    for(const n of await reg.getNotifications({tag:'artecna-avvisi'}))n.close()
  }catch{ /* Dispositivo privo della gestione degli avvisi già mostrati. */ }
}
function supporto(){
  if(process.env.NEXT_PUBLIC_ARTECNA_LAB_MODE==='true')return 'Le notifiche sul dispositivo sono disponibili solo nell’azienda online.'
  if((/iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints>0))
    && !matchMedia('(display-mode: standalone)').matches && !(navigator as Navigator & {standalone?:boolean}).standalone)
    return 'Aggiungi ARTECNA alla schermata Home, poi aprila dalla sua icona per attivare gli avvisi.'
  if(!window.isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return 'Questo browser non supporta le notifiche ad app chiusa. Apri ARTECNA da un dispositivo compatibile.'
  return ''
}
async function dispositivo(){
  const reg=await navigator.serviceWorker.getRegistration('/')
  return {reg,sub:await reg?.pushManager.getSubscription()??null}
}
function segnalazione(e:unknown){
  return e instanceof Error && Object.hasOwn(messaggi,e.message)?messaggi[e.message]:messaggi.rete
}

export default function NotificheDispositivo({utente,vista,rilettura,onApri,onExtra,onRegistro}:Props){
  const [stato,imposta]=useState<Stato>()
  const [scelte,scegli]=useState<string[]>([])
  const [limite,limita]=useState('')
  const [errore,avvisa]=useState('')
  const [messaggio,informa]=useState('')
  const [riscontro,mostraRiscontro]=useState('')
  const [attesa,attendi]=useState(false)
  const richiesta=useRef(0)
  const bloccato=useRef(false)
  const modificato=useRef(false)
  const apri=useRef(onApri)
  useEffect(()=>{apri.current=onApri},[onApri])
  const aggiorna=useCallback(async (dati:Stato,reg?:ServiceWorkerRegistration,chiudi=false)=>{
    imposta(dati)
    if(!modificato.current){
      // Un dispositivo già iscritto conserva solo le scelte salvate.
      const selezione=dati.attivo?dati.categorie:canali.map(([id])=>id)
      scegli(selezione.filter(id=>disponibile(id,dati)))
    }
    onExtra(Object.values(dati.extra).reduce((a,b)=>a+b,0))
    if(reg)await icona(dati.numero,reg,chiudi || (dati.attivo && !dati.numero))
  },[onExtra])

  const leggiRiscontro=useCallback(async (idProva?:string)=>{
    try {
      const cache=await caches.open(cacheDiagnosi)
      const chiaveInvio=percorsoDiagnosi+'invio/'+encodeURIComponent(utente)
      if(idProva)await cache.put(chiaveInvio,new Response(idProva))
      const id=idProva??await (await cache.match(chiaveInvio))?.text()
      if(!id){mostraRiscontro('');return}
      const esito=await (await cache.match(percorsoDiagnosi+'ricezione/'+id))?.text()
      mostraRiscontro(esito==='accettata'
        ? 'Push ricevuto dal dispositivo. Il browser ha accettato la richiesta di mostrare l’avviso.'
        : esito==='rifiutata'
          ? 'Push ricevuto dal dispositivo. Il browser ha rifiutato la richiesta di mostrare l’avviso.'
          : 'Invio push accettato dal servizio. Ricezione sul dispositivo ancora da confermare.')
    } catch {
      mostraRiscontro(idProva?'Riscontro di ricezione non disponibile in questo browser.':'')
    }
  },[utente])

  useEffect(()=>{
    if(vista!=='preferenze' || supporto())return
    // Aggiorna il worker già registrato anche sui dispositivi già iscritti.
    void navigator.serviceWorker.getRegistration('/').then(reg=>reg?.update()).catch(()=>{})
  },[vista])

  useEffect(()=>{
    let interrotto=false
    async function leggi(){
      if(bloccato.current || document.hidden)return
      const giro=++richiesta.current
      const impossibile=supporto()
      limita(impossibile)
      if(impossibile)return
      if(vista==='preferenze')void leggiRiscontro()
      try{
        const {reg,sub}=await dispositivo()
        if(interrotto || giro!==richiesta.current || document.hidden)return
        if(!sub && vista!=='preferenze'){
          onExtra(0)
          if(reg)await icona(0,reg,true)
          return
        }
        const dati=await richiedi(utente,'stato',sub)
        if(interrotto || giro!==richiesta.current)return
        avvisa('')
        await aggiorna(dati,reg)
      }catch(e){if(!interrotto && giro===richiesta.current)avvisa(segnalazione(e))}
    }
    const rientro=osservaRientro(leggi,{iniziale:true,intervallo:90_000,online:false})
    // Le modifiche dei registri e i push richiedono lo stato successivo all'evento.
    const rileggi=()=>{
      rientro.annullaAttesa()
      void leggi()
    }
    const messaggiWorker=(e:MessageEvent)=>{
      if(e.data?.tipo==='apri-avvisi'){
        e.ports[0]?.postMessage(true)
        apri.current()
      }else if(e.data?.tipo==='aggiorna-avvisi'){
        window.dispatchEvent(new Event('artecna:notifiche-rileggi'))
        if(vista==='preferenze' && bloccato.current)void leggiRiscontro()
        rileggi()
      }
    }
    navigator.serviceWorker?.addEventListener('message',messaggiWorker)
    window.addEventListener('artecna:scadenze-registri',rileggi)
    const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{
      if(event==='SIGNED_OUT' && 'serviceWorker' in navigator){
        ++richiesta.current
        void dispositivo().then(async ({reg,sub})=>{
          await sub?.unsubscribe()
          await icona(0,reg,true)
        }).catch(()=>{})
      }
    })
    return ()=>{
      interrotto=true
      rientro.chiudi()
      subscription.unsubscribe()
      navigator.serviceWorker?.removeEventListener('message',messaggiWorker)
      window.removeEventListener('artecna:scadenze-registri',rileggi)
    }
  },[utente,vista,rilettura,onExtra,aggiorna,leggiRiscontro])

  async function esegui(azione:Exclude<Operazione,'stato'>|'locale'){
    if(bloccato.current || !stato)return
    bloccato.current=true
    ++richiesta.current
    attendi(true);avvisa('');informa('')
    try{
      // iOS richiede la richiesta di permesso direttamente dal gesto dell'utente.
      if(azione==='salva' && Notification.permission!=='granted' && await Notification.requestPermission()!=='granted')throw Error('permesso')
      let {reg,sub}=await dispositivo()
      if(azione==='locale'){
        if(Notification.permission!=='granted')throw Error('permesso')
        if(!reg?.active)throw Error('locale')
        await reg.showNotification('ARTECNA OS',{
          body:'Notifica locale di prova.',
          tag:'artecna-prova-locale',
          icon:'/branding/artecna-192.png',
          lang:'it',
        })
        informa('Prova locale richiesta al dispositivo. Controlla la tendina delle notifiche.')
        return
      }
      if(azione==='salva' && !sub){
        await navigator.serviceWorker.register('/artecna-push.js',{scope:'/',updateViaCache:'none'})
        reg=await navigator.serviceWorker.ready
        sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:stato.chiave})
      }
      if(!sub)throw Error('scaduta')
      const dati=await richiedi(utente,azione,sub,azione==='salva'?{categorie:scelte}:azione==='lette'?{fino:stato.fino}:{})
      if(azione==='disattiva')await sub.unsubscribe().catch(()=>false)
      if(azione==='disattiva'||azione==='salva')modificato.current=false
      await aggiorna(dati,reg,azione==='disattiva')
      if(azione==='prova' && dati.idProva)await leggiRiscontro(dati.idProva)
      informa(azione==='prova'?'Prova accettata dal servizio. Controlla gli avvisi del dispositivo.':
        azione==='disattiva'?'Notifiche disattivate su questo dispositivo.':
        azione==='lette'?'Aggiornamenti segnati come letti.':'Scelta salvata su questo dispositivo.')
    }catch(e){
      if(e instanceof Error && e.message==='scaduta'){
        const attuale=await dispositivo().catch(()=>null)
        await attuale?.sub?.unsubscribe().catch(()=>false)
        await icona(0,attuale?.reg,true)
        imposta({...stato,attivo:false,extra:{},numero:0})
        onExtra(0)
      }
      avvisa(Notification.permission==='denied'?messaggi.permesso:
        azione==='locale' && (!(e instanceof Error) || e.message!=='permesso')?messaggi.locale:segnalazione(e))
    }finally{attendi(false);bloccato.current=false}
  }

  if(!vista)return null
  const nuovi=canali.filter(([id])=> stato && disponibile(id,stato) && (stato.extra[id]??0)>0)
  if(vista==='centro' && !nuovi.length)return null
  return <section className={css.scheda} aria-label="Notifiche sul dispositivo">
    <div className={css.testa}>
      <BellRing size={21} aria-hidden/>
      <h3>{vista==='centro'?'Nuovi aggiornamenti':'Avvisi ad app chiusa'}</h3>
      {vista==='preferenze' && stato && <span data-attivo={stato.attivo}>{stato.attivo?'Attivi':'Disattivati'}</span>}
    </div>
    {vista==='centro'?<>
      {nuovi.map(([id,nome,Icona])=><div key={id} className={css.riga}>
        <Icona size={18} aria-hidden/><span>{nome}</span><b>{stato?.extra[id]}</b>
        {registro(id)&&onRegistro&&<button type="button" className={css.apri} disabled={attesa}
          aria-label={id==='interventi'?'Apri registro interventi':'Apri registro manutenzioni'}
          onClick={()=>onRegistro(id)}>Apri</button>}
      </div>)}
      <button type="button" disabled={attesa} onClick={()=>void esegui('lette')}>Segna questi aggiornamenti come letti</button>
    </>:<>
      <p>La scelta vale solo per questo dispositivo. L’icona può mostrare un numero o un pallino. Sullo schermo bloccato compare un avviso generico.</p>
      {limite?<p role="status">{limite}</p>:stato?<>
        <div className={css.griglia}>
          {canali.filter(([id])=>disponibile(id,stato)).map(([id,titolo,Icona])=>
            <label key={id} className={css.riga}>
              <Icona size={18} aria-hidden/><span>{titolo}</span>
              <input type="checkbox" checked={scelte.includes(id)} disabled={attesa} onChange={e=>{
                modificato.current=true
                informa('');scegli(e.target.checked?[...scelte,id]:scelte.filter(k=>k!==id))
              }}/>
            </label>)}
        </div>
        {stato.registri && <p>Gli avvisi automatici partono dalle 08:00 del giorno previsto, con l’anticipo indicato per le manutenzioni. In «Avviso da · Ripeti» puoi scegliere altri orari per ciascuna scheda. Il servizio controlla le scadenze ogni 15 minuti. Nessun messaggio ai clienti.</p>}
        <p>Mantieni attive le notifiche generali. Per le altre categorie riceverai solo i nuovi avvisi, secondo le impostazioni qui sotto.</p>
        {Notification.permission==='denied' && <p>{messaggi.permesso}</p>}
        <div className={css.azioni}>
          <button type="button" className={css.attiva} disabled={attesa||!scelte.length||Notification.permission==='denied'} onClick={()=>void esegui('salva')}>
            {stato.attivo?'Salva scelte sul dispositivo':'Attiva su questo dispositivo'}</button>
          {stato.attivo && <>
            <button type="button" disabled={attesa} onClick={()=>void esegui('locale')}>Prova notifica locale</button>
            <button type="button" disabled={attesa} onClick={()=>void esegui('prova')}>Invia notifica di prova</button>
            <button type="button" disabled={attesa} onClick={()=>void esegui('disattiva')}>Disattiva su questo dispositivo</button>
          </>}
        </div>
        {stato.attivo && riscontro && <p role="status">{riscontro}</p>}
        {!scelte.length && <p>Seleziona almeno una categoria o disattiva gli avvisi.</p>}
      </>:!errore && <p role="status">Controllo del dispositivo…</p>}
    </>}
    {errore && <p role="alert">{errore}</p>}
    {(attesa||messaggio) && <p role="status">{attesa?'Operazione in corso…':messaggio}</p>}
  </section>
}
