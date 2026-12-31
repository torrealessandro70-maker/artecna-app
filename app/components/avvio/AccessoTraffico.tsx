'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDownToLine, RefreshCw, X } from 'lucide-react'
import { applicaQuota, rimuoviQuota, type Pacchetto, type ProfiloTraffico, type Quota } from '../../../lib/quoteTraffico'
import { moduli, moduloValido, nomiPiano, type Abbonamento } from '../../../lib/abbonamenti'
import ModelloAziendale from '../../modello/Contesto'
import ModuliAbbonamento from './ModuliAbbonamento'
import { leggiQuota, offerte, ordina } from './clientTraffico'
import { livello, quantita, campoMB } from './indicatoriConsumi'
import base from './Avvio.module.css'
import css from './AccessoTraffico.module.css'

type Props={utente:string,db:SupabaseClient}
const Contesto=createContext<null|(()=>void)>(null)
const data=new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Rome'})
const periodo=new Intl.DateTimeFormat('it-IT',{month:'long',year:'numeric',timeZone:'Europe/Rome'})
const mese=(m:string)=>periodo.format(new Date(m+'-01T12:00Z'))
const euro=new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'})
const descrivi=(e:unknown)=>e instanceof Error?e.message:'Verifica non riuscita. Riprova.'
const dettagli='Sono sospesi i nuovi download del prezzario online, dei modelli 3D del sopralluogo e dei file dall’archivio. Puoi continuare le altre attività e salvare il lavoro.'
const taglio=(byte:number)=>byte%1e9===0?String(byte/1e9)+' GB':campoMB(byte)+' MB'
const nome=(p:Pacchetto)=>'+'+taglio(p.byte)+' · '+euro.format(p.centesimi/100)
const locale=<a className={css.link} href="/quaderno-locale" target="_blank" rel="noopener noreferrer">Apri Quaderno locale</a>

const scaduto=(q:Quota)=>!q.titolare && !!q.abbonamento?.scaduto
const sospeso=(q:Quota)=>scaduto(q) || q.stato==='blocco'
const formatoGiorno=new Intl.DateTimeFormat('it-IT',{dateStyle:'long',timeZone:'UTC'})
const finoAl=(iso:string)=>formatoGiorno.format(new Date(Date.parse(iso)-86400000))
function imminente(a:Abbonamento){
  const oraItaliana=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date())
  const giorni=(Date.parse(a.scadenza)-Date.parse(oraItaliana))/86400000
  return giorni<=7 && giorni>0
}

function PianoImpresa({piano:a}:{piano:Abbonamento}){
  return <section className={css.piano} aria-label="Abbonamento dell’impresa">
    <div className={css.riga}>
      <h3>{nomiPiano[a.codice]}</h3>
      <b>{euro.format(a.centesimi/100)} · {a.periodicita}</b>
    </div>
    <p>{a.scaduto?'Ultimo giorno di validità':'Valido fino al'} {finoAl(a.scadenza)}. Rinnovo manuale, senza addebiti automatici.</p>
    <dl>
      <div><dt>Spazio previsto</dt><dd>{a.spazio===null?'Senza limite':quantita(a.spazio)}</dd></div>
      <div><dt>Traffico mensile</dt><dd>{a.traffico===null?'Senza limite':quantita(a.traffico)}</dd></div>
    </dl>
    <details>
      <summary>Funzionalità incluse</summary>
      <p>Home, sopralluoghi e cantieri</p>
      {!!a.moduli.length && <ul>{a.moduli.map(id=><li key={id}>{moduli[id]}</li>)}</ul>}
    </details>
  </section>
}

export function PulsanteTraffico(){
  const apri=useContext(Contesto)
  if(!apri)return null
  return <button type="button" className={base.apriBackup} onClick={apri} aria-haspopup="dialog">
    <ArrowDownToLine size={16} aria-hidden/> Traffico e pacchetti
  </button>
}

export default function AccessoTraffico({children,...props}:Props & {children:ReactNode}){
  if(process.env.NEXT_PUBLIC_ARTECNA_LAB_MODE==='true')return <>{children}</>
  return <Verifica key={props.utente} {...props}>{children}</Verifica>
}

function Verifica({db,utente,children}:Props & {children:ReactNode}){
  const [quota,mostra]=useState<Quota>()
  const [avviata,avvia]=useState(false)
  const [aperto,apri]=useState(false)
  const [escluso,indica]=useState('')
  const segnalaModulo=useCallback((id:string)=>{
    indica(moduloValido(id)?moduli[id]:'Questa funzionalità')
    apri(true)
  },[])
  const [errore,avvisa]=useState('')
  const [nascosto,nascondi]=useState('')
  const attivo=useRef(false)
  const richiesta=useRef(0)
  const inCorso=useRef(false)
  const aggiornaAncora=useRef(false)
  const ricevi=useCallback((q:Quota)=>{
    if(!attivo.current)return
    richiesta.current++
    applicaQuota(utente,scaduto(q)?'blocco':q.stato)
    mostra(q)
    if(!sospeso(q))avvia(true)
    avvisa('')
  },[utente])
  const controlla=useCallback(async()=>{
    if(inCorso.current){aggiornaAncora.current=true;return}
    inCorso.current=true
    try{
      do{
        aggiornaAncora.current=false
        const n=++richiesta.current
        try{
          const q=await leggiQuota(db,utente)
          if(n===richiesta.current)ricevi(q)
        }catch(e){
          if(attivo.current && n===richiesta.current)avvisa(descrivi(e))
        }
      }while(attivo.current && aggiornaAncora.current)
    }finally{inCorso.current=false}
  },[db,utente,ricevi])
  const mostraPannello=useCallback(()=>apri(true),[])
  useEffect(()=>{
    attivo.current=true
    const aggiorna=()=>{if(!document.hidden)void controlla()}
    const limitata=()=>nascondi('')
    let corrente=true
    queueMicrotask(()=>{if(corrente)void controlla()})
    const timer=window.setInterval(aggiorna,60000)
    document.addEventListener('visibilitychange',aggiorna)
    window.addEventListener('online',aggiorna)
    window.addEventListener('artecna:verifica-traffico',aggiorna)
    window.addEventListener('artecna:operazione-limitata',limitata)
    return ()=>{
      corrente=false
      attivo.current=false
      rimuoviQuota(utente)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange',aggiorna)
      window.removeEventListener('online',aggiorna)
      window.removeEventListener('artecna:verifica-traffico',aggiorna)
      window.removeEventListener('artecna:operazione-limitata',limitata)
    }
  },[utente,controlla])
  const blocco=!!quota && sospeso(quota)
  useEffect(()=>{
    if(!blocco || !avviata)return
    // Mantieni montati gli editor già aperti. Il titolare può sbloccare
    // l’impresa mentre questo dispositivo aspetta, senza ricaricare la pagina.
    const uscita=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',uscita)
    return ()=>window.removeEventListener('beforeunload',uscita)
  },[blocco,avviata])

  if(!quota)return <div className={base.attesa}><section className={base.scheda}>
    <p role="status">{errore||'Verifica della quota di traffico…'}</p>
    {errore && <div className={base.form}>
      <button type="button" className={base.primario} onClick={()=>void controlla()}>Riprova</button>{locale}
    </div>}
  </section></div>

  const soglia=livello(quota.traffico,quota.limiteEffettivo)
  const piano=quota.titolare?null:quota.abbonamento
  const promemoria=piano && imminente(piano)?'Abbonamento '+nomiPiano[piano.codice]+' valido fino al '+finoAl(piano.scadenza)+'. Contatta il titolare per rinnovarlo.':''
  const firma=[promemoria,quota.chiave,quota.mese,quota.limiteEffettivo,soglia,quota.stato].join('-')
  const percentuale=quota.limiteEffettivo?Math.floor(quota.traffico/quota.limiteEffettivo*100):0
  return <Contesto.Provider value={mostraPannello}>
    {avviata && <ModuliAbbonamento abbonamento={piano} avvisa={segnalaModulo}>
      <ModelloAziendale key={quota.chiave} account={utente} db={db} chiave={quota.chiave} titolare={quota.titolare}>
        {children}
      </ModelloAziendale>
    </ModuliAbbonamento>}
    {!blocco && !aperto && (soglia>0 || errore || promemoria) && nascosto!==firma &&
      <aside className={css.avviso} data-alto={soglia>=2} role="status">
        <div><strong>{soglia?'Traffico mensile al '+percentuale+'%':errore?'Verifica del traffico in sospeso':'Abbonamento in scadenza'}</strong>
          {(errore || soglia>0) && <p>{errore || (quota.stato==='parziale'?dettagli:quantita(quota.traffico)+' su '+quantita(quota.limiteEffettivo??0))}</p>}
          {promemoria && <p>{promemoria}</p>}
          <button type="button" className={css.link} onClick={mostraPannello}>Traffico e pacchetti</button>
        </div>
        <button type="button" className={css.icona} aria-label="Nascondi avviso" onClick={()=>nascondi(firma)}><X size={18}/></button>
      </aside>}
    {(blocco || aperto) && createPortal(<Pannello key={quota.chiave} quota={quota} db={db} utente={utente}
      avviata={avviata} ricevi={ricevi} escluso={escluso} chiudi={()=>{apri(false);indica('')}}/>,document.body)}
  </Contesto.Provider>
}

type PannelloProps=Props & {quota:Quota,escluso:string,avviata:boolean,ricevi:(q:Quota)=>void,chiudi:()=>void}
function Pannello({quota:q,utente,db,ricevi,chiudi,avviata,escluso}:PannelloProps){
  const dialogo=useRef<HTMLDialogElement>(null)
  const attivo=useRef(false)
  const occupato=useRef(false)
  const [dati,imposta]=useState<ProfiloTraffico>()
  const [carica,attendi]=useState(true)
  const [problema,avvisa]=useState('')
  const [esito,segnala]=useState('')
  const [scelta,scegli]=useState<{p:Pacchetto,id:string}>()
  const scadenza=scaduto(q)
  const bloccato=sospeso(q)
  const aggiorna=useCallback(async(ordine?:{p:Pacchetto,id:string})=>{
    if(occupato.current)return
    occupato.current=true
    attendi(true)
    avvisa('')
    segnala('')
    try{
      if(ordine){
        await ordina(db,utente,q.chiave,ordine.p,ordine.id)
        if(!attivo.current)return
        segnala('Ordine inviato. Concorda il pagamento con il titolare e indica il riferimento dell’ordine.')
      }
      const offerta=await offerte(db,utente)
      if(!attivo.current)return
      ricevi(offerta.quota)
      imposta(offerta)
      scegli(undefined)
    }catch(e){
      if(attivo.current){
        avvisa(descrivi(e)+(ordine?' Aggiorna per controllare se l’ordine è arrivato prima di riprovare.':''))
        imposta(undefined)
        scegli(undefined)
      }
    }finally{
      occupato.current=false
      if(attivo.current)attendi(false)
    }
  },[db,utente,ricevi,q.chiave])
  useEffect(()=>{
    const d=dialogo.current!
    attivo.current=true
    d.showModal()
    queueMicrotask(()=>{if(attivo.current)void aggiorna()})
    return ()=>{attivo.current=false;d.close()}
  },[aggiorna])
  const pendente=dati?.ordini.find(o=>o.stato==='attesa')
  const residuo=q.limiteEffettivo===null?null:Math.max(0,q.limiteEffettivo-q.traffico)
  const soglia=livello(q.traffico,q.limiteEffettivo)
  const percentuale=q.limiteEffettivo?Math.min(100,q.traffico/q.limiteEffettivo*100):0
  const durata='Il traffico extra vale dalla conferma dell’incasso fino alla fine dello stesso mese, ora italiana. Non si rinnova.'
  const esci=async()=>{
    if(avviata && !window.confirm('Uscire dall’account? Le modifiche non salvate potrebbero andare perse.'))return
    try{
      const esito=await db.auth.signOut({scope:'local'})
      if(esito.error)throw esito.error
    }catch{avvisa('Uscita non riuscita. Riprova.')}
  }
  return <dialog ref={dialogo} className={base.modale+' '+css.pannello} aria-labelledby="titolo-traffico"
    onCancel={e=>{e.preventDefault();if(!bloccato && !carica)chiudi()}}>
    <div className={css.testa}>
      <div>
        <div className={base.etichetta}>La tua impresa · {mese(q.mese)}</div>
        <h2 id="titolo-traffico">Traffico e pacchetti</h2>
      </div>
      {!bloccato && <button className={css.icona} type="button" onClick={chiudi} aria-label="Chiudi traffico e pacchetti"><X size={20}/></button>}
    </div>
    {!bloccato && escluso && <p role="status" className={css.ordine}>Il piano attuale non include «{escluso}». Contatta il titolare per cambiare piano.</p>}
    {bloccato && <div role="alert" className={css.stop}>
      <strong>Accesso online sospeso</strong>
      {scadenza?<p>L’abbonamento è scaduto. Contatta il titolare per rinnovarlo e premi Aggiorna. I dati sono conservati.</p>:
        <p>La quota è esaurita. L’accesso riprende a inizio mese o quando torna disponibile del traffico.</p>}
      {avviata && <p>Lascia aperta la pagina per conservare le modifiche in memoria. Dopo lo sblocco verifica il salvataggio prima di uscire.</p>}
    </div>}
    {q.abbonamento && !q.titolare && <PianoImpresa piano={q.abbonamento}/>}
    {!scadenza && q.stato==='parziale' && <p role="status" className={css.stop}><strong>Limitazione parziale. </strong>{dettagli}</p>}
    <section className={css.totale} data-livello={soglia}>
      <div className={css.riga}><b>{quantita(q.traffico)} utilizzati</b>
        <span>{residuo===null?'Senza limite':quantita(residuo)+' disponibili'}</span></div>
      {q.limiteEffettivo!==null && <>
        <div className={css.barra}><div style={{width:percentuale+'%'}}/></div>
        <div>Quota totale di {quantita(q.limiteEffettivo)}{q.extra>0?' · include '+quantita(q.extra)+' extra':''}</div>
        {q.traffico>q.limiteEffettivo && <b>Superamento di {quantita(q.traffico-q.limiteEffettivo)}</b>}
        <p>{q.titolare?'L’accesso del titolare rimane disponibile.':q.modalita==='avviso'?'Solo avviso. L’accesso resta disponibile.':
          q.modalita==='blocco'?'Al 100% si sospende l’accesso online.':'Al 100% si sospendono i download più pesanti.'}</p>
      </>}
      <small>Stima delle risposte dei dati e dei file ricevuti dall’app. Si aggiorna con un breve ritardo e riparte il primo del mese.</small>
    </section>
    <div className={css.riga}>
      <button type="button" disabled={carica} className={base.secondario} onClick={()=>void aggiorna()}>
        <RefreshCw size={15} aria-hidden/>{carica?'Attendi…':'Aggiorna'}
      </button>
      {locale}
      {bloccato && <button type="button" className={base.link} onClick={()=>void esci()}>Esci dall’account</button>}
    </div>
    {problema && <p role="alert" className={css.stop}>{problema}</p>}
    {esito && <p role="status" className={css.ok}>{esito}</p>}
    {dati && <>
      {pendente && <section className={css.ordine}>
        <h3>In attesa di conferma</h3>
        <b>{taglio(pendente.byte)} · {euro.format(pendente.centesimi/100)}</b>
        <p>{scadenza?'Contatta il titolare prima di pagare questo ordine. Il traffico aggiuntivo non rinnova l’abbonamento.':'Concorda il pagamento fuori dall’app con il titolare. I GB saranno attivati quando avrà verificato l’incasso.'}</p>
        <small>Riferimento ordine</small><code>{pendente.id}</code>
        <p>{durata}</p>
      </section>}
      {!scadenza && !pendente && q.limiteEffettivo!==null && <section>
        <h3>Pacchetti aggiuntivi</h3>
        {dati.pacchetti.length===0?<p>Al momento il titolare non ha pubblicato pacchetti.</p>:<>
          <p>{durata}</p>
          {scelta?<div className={css.ordine}>
            <strong>{nome(scelta.p)}</strong>
            <p>Invii l’ordine per la tua impresa. Pagherai direttamente al titolare fuori dall’app. Nessun addebito automatico.</p>
            {q.limiteEffettivo+scelta.p.byte<=q.traffico && <p role="alert" className={css.stop}>Con questo pacchetto resterai senza traffico disponibile.</p>}
            <div className={css.riga}>
              <button type="button" className={base.primario} disabled={carica} onClick={()=>void aggiorna(scelta)}>Conferma ordine</button>
              <button type="button" className={base.secondario} disabled={carica} onClick={()=>scegli(undefined)}>Indietro</button>
            </div>
          </div>:dati.pacchetti.map(p=><div key={p.id} className={css.offerta}>
            <b>{nome(p)}</b>
            <button type="button" className={base.primario} disabled={carica} onClick={()=>scegli({p,id:crypto.randomUUID()})}>Scegli</button>
          </div>)}
        </>}
      </section>}
      {!scadenza && q.limiteEffettivo===null && !pendente && <p>La tua impresa non ha un limite di traffico. Puoi usare l’app senza acquistare pacchetti.</p>}
      {dati.ordini.some(o=>o.stato!=='attesa') && <details>
        <summary>Storico ordini recenti</summary>
        {dati.ordini.filter(o=>o.stato!=='attesa').map(o=><div className={css.storico} key={o.id}>
          <div className={css.riga}><b>{taglio(o.byte)} · {euro.format(o.centesimi/100)}</b>
            <span>{o.mese?'Accreditato · '+mese(o.mese):'Annullato'}</span></div>
          <small>{data.format(new Date(o.creato))} · {o.id}</small>
        </div>)}
      </details>}
    </>}
  </dialog>
}
