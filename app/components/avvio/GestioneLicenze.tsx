'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Ban, CheckCircle2, ChevronDown, Copy, KeyRound, Plus, RefreshCw, X } from 'lucide-react'
import { richiediLicenza, type Licenza } from './clientLicenze'
import base from './Avvio.module.css'
import css from './Licenze.module.css'

type Props = { db:SupabaseClient, utente:string }
type Invito = { nome:string, codice:string }
type Modifica = (corpo:Record<string,unknown>, nome:string) => void
const formato = new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Rome'})
const data = (iso:string) => formato.format(new Date(iso))
const valida = (l:Licenza) => l.attiva && !l.scaduta
const errore = (err:unknown) => err instanceof Error ? err.message : 'Operazione non riuscita. Riprova.'

export default function GestioneLicenze({db,utente}:Props) {
  const [abilitato,abilita] = useState(false)
  const [aperto,apri] = useState(false)
  useEffect(()=>{
    let attivo=true
    richiediLicenza(db,{azione:'titolare'},utente)
      .then(r=>{if(attivo)abilita(r.titolare===true)})
      .catch(()=>{if(attivo)abilita(false)})
    return ()=>{attivo=false}
  },[db,utente])
  if(!abilitato)return null
  return <>
    <button className={base.apriBackup} type="button" aria-haspopup="dialog" onClick={()=>apri(true)}>
      <KeyRound size={16} aria-hidden/> Gestione licenze
    </button>
    {aperto && createPortal(<Pannello db={db} utente={utente} chiudi={()=>apri(false)}/>,document.body)}
  </>
}

async function elenco({db,utente}:Props){
  const {licenze} = await richiediLicenza(db,{azione:'elenco'},utente)
  if(!Array.isArray(licenze))throw new Error('Elenco non disponibile. Riprova.')
  return licenze
}

function Pannello({db,utente,chiudi}:Props & {chiudi:()=>void}){
  const dialogo=useRef<HTMLDialogElement>(null)
  const titolo=useId()
  const occupato=useRef(false)
  const [attesa,attendi]=useState(true)
  const [lista,imposta]=useState<Licenza[]>([])
  const [nuova,mostraNuova]=useState(false)
  const [invito,mostraInvito]=useState<Invito|null>(null)
  const [avviso,avvisa]=useState('')
  const [esito,segnala]=useState('')
  const [copiato,confermaCopia]=useState(false)
  useEffect(()=>{
    const d=dialogo.current!
    d.showModal()
    let attivo=true
    elenco({db,utente}).then(r=>{if(attivo)imposta(r)})
      .catch(e=>{if(attivo)avvisa(errore(e))})
      .finally(()=>{if(attivo)attendi(false)})
    return ()=>{attivo=false;d.close()}
  },[db,utente])
  function termina(esci:boolean){
    if(occupato.current)return
    if(invito && !copiato && !window.confirm('Hai conservato il codice? Chiudendo non potrai più visualizzarlo.'))return
    if(esci){chiudi();return}
    mostraInvito(null)
    confermaCopia(false)
    segnala('')
  }
  async function modifica(corpo?:Record<string,unknown>,nome=''){
    if(occupato.current || attesa)return
    occupato.current=true
    attendi(true)
    avvisa('')
    segnala('')
    let completata=false
    try{
      if(corpo){
        const r=await richiediLicenza(db,corpo,utente)
        completata=true
        mostraNuova(false)
        if(r.codice){
          mostraInvito({nome,codice:r.codice})
          dialogo.current?.scrollTo(0,0)
        }else segnala('Modifica salvata.')
      }
      imposta(await elenco({db,utente}))
    }catch(e){
      if(completata)imposta([])
      avvisa((completata?'Modifica salvata. Aggiorna l’elenco. ':'')+errore(e))
      dialogo.current?.scrollTo(0,0)
    }finally{
      occupato.current=false
      attendi(false)
    }
  }
  function crea(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const dati=new FormData(e.currentTarget)
    const nome=String(dati.get('nome') ?? '').trim()
    if(!nome){avvisa('Inserisci il nome del destinatario.');return}
    void modifica({azione:'crea',nome,giorni:Number(dati.get('giorni')),limite:Number(dati.get('limite'))},nome)
  }
  const dispositivi=lista.reduce((n,l)=>n+l.dispositivi.length,0)
  const autorizzati=lista.filter(valida).reduce((n,l)=>n+l.dispositivi.filter(d=>d.attiva && d.corrente).length,0)

  return <dialog className={base.modale+' '+css.pannello} ref={dialogo} aria-labelledby={titolo}
    onCancel={e=>{e.preventDefault();termina(true)}}>
    <div className={base.riga}>
      <strong className={base.etichetta}>ARTECNA OS · Titolare</strong>
      <button type="button" aria-label="Chiudi gestione licenze" className={base.icona}
        disabled={attesa && !!lista.length} onClick={()=>termina(true)}><X size={20}/></button>
    </div>
    <h2 id={titolo}>Gestione licenze</h2>
    <div className={css.colonna}>
      {avviso && <p role="alert">{avviso}</p>}
      {invito ? <Codice invito={invito} copiato={()=>confermaCopia(true)} chiudi={()=>termina(false)} attesa={attesa}/> :
        <>
          <div className={css.numeri}>
            <div><b>{lista.length}</b>Licenze</div>
            <div><b>{dispositivi}</b>Attivazioni</div>
            <div><b>{autorizzati}</b>Dispositivi abilitati</div>
          </div>
          <small>Sono conteggiate le attivazioni delle licenze emesse. Ogni browser o profilo può occupare un posto.</small>
          <div className={base.riga}>
            <button type="button" className={base.primario} aria-expanded={nuova} disabled={attesa}
              onClick={()=>{mostraNuova(!nuova);segnala('')}}>
              {nuova?<><X size={17} aria-hidden/> Annulla</>:<><Plus size={17} aria-hidden/> Nuova licenza</>}
            </button>
            <button type="button" className={base.link} onClick={()=>modifica()} disabled={attesa}>
              <RefreshCw size={15} aria-hidden/> {attesa?'Attendi…':'Aggiorna elenco'}
            </button>
          </div>
          {esito && <p role="status">{esito}</p>}
          {nuova && <form className={base.form+' '+css.nuova} onSubmit={crea}>
            <fieldset className={base.form} disabled={attesa}>
              <label>Destinatario<input name="nome" required maxLength={80} placeholder="Nome della persona o dell’impresa"/></label>
              <div className={base.campi}>
                <label>Durata<select name="giorni"><Durate/></select></label>
                <label>Limite dispositivi<input type="number" inputMode="numeric" name="limite" required defaultValue="1" min="1" max="20"/></label>
              </div>
              <small>Scegli da 1 a 20 dispositivi. La durata parte dalla creazione della licenza.</small>
              <button type="submit" className={base.primario}><KeyRound size={17} aria-hidden/> Genera codice</button>
            </fieldset>
          </form>}
          {!nuova && !attesa && !avviso && !lista.length && <p className={base.nota}>Crea la prima licenza e consegna il codice alla persona che proverà l’app.</p>}
          {lista.map(l=><Scheda key={l.id} licenza={l} attesa={attesa} modifica={modifica}/>)}
          {!!lista.length && <small>Orari italiani. Le modifiche all’accesso hanno effetto alla prossima verifica online. I dati locali restano sul dispositivo.</small>}
        </>}
    </div>
  </dialog>
}

function Durate(){
  return <><option value="15">15 giorni</option><option value="30">30 giorni</option><option value="0">Permanente</option></>
}

function Codice({invito,copiato,chiudi,attesa}:{invito:Invito,copiato:()=>void,chiudi:()=>void,attesa:boolean}){
  const [esito,segnala]=useState('')
  const [manuale,mostra]=useState('')
  const titolo=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{titolo.current?.focus()},[])
  const messaggio=['Apri ARTECNA OS sul dispositivo che vuoi usare per la prova.',
    'https://artecna-app.vercel.app/?avvio=scelta',
    'Installa l’app e aprila dall’icona. Scegli «Configura nuova azienda» e inserisci il tuo codice quando richiesto.',
    invito.codice].join('\n')
  async function copia(testo:string,esito:string){
    try{
      await navigator.clipboard.writeText(testo)
      mostra('')
      segnala(esito)
      copiato()
    }catch{
      segnala('')
      mostra(testo)
    }
  }
  return <div className={css.colonna}>
    <h3 ref={titolo} tabIndex={-1}>Codice per {invito.nome}</h3>
    <p>Conserva subito il codice. È visibile una sola volta e va comunicato solo al destinatario.</p>
    <code className={css.codice}>{invito.codice}</code>
    <div className={base.pulsanti}>
      <button type="button" className={base.primario} onClick={()=>copia(messaggio,'Invito copiato con link e codice.')}><Copy size={17} aria-hidden/> Copia invito</button>
      <button type="button" className={base.secondario} onClick={()=>copia(invito.codice,'Codice copiato.')}><KeyRound size={17} aria-hidden/> Copia codice</button>
    </div>
    {esito && <p role="status">{esito}</p>}
    {manuale && <label className={base.form}>Seleziona e copia il testo manualmente<textarea readOnly rows={5} value={manuale} onFocus={e=>e.target.select()}/></label>}
    <button type="button" disabled={attesa} className={base.link} onClick={chiudi}>Torna alle licenze</button>
  </div>
}

function Scheda({licenza:l,attesa,modifica}:{licenza:Licenza,attesa:boolean,modifica:Modifica}){
  const stato=!l.attiva?'Bloccata':l.scaduta?'Scaduta':'Attiva'
  function cambia(id:string,attiva:boolean,nome:string,licenza:boolean){
    if(attiva && !window.confirm('Bloccare '+(licenza?'la licenza di ':'il dispositivo ')+nome+'?'))return
    modifica({azione:licenza?'statoLicenza':'statoDispositivo',id,attiva:!attiva},l.nome)
  }
  function rinnova(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const giorni=Number(new FormData(e.currentTarget).get('giorni'))
    if(!window.confirm(giorni?'Aggiungere '+giorni+' giorni alla licenza di '+l.nome+'?':'Rendere permanente la licenza di '+l.nome+'?'))return
    modifica({azione:'rinnova',id:l.id,giorni},l.nome)
  }
  function sostituisci(){
    if(window.confirm('Generare un nuovo codice per '+l.nome+'? Quello precedente non sarà più valido. I dispositivi bloccati saranno rimossi e libereranno i posti. Gli altri resteranno registrati.'))
      modifica({azione:'sostituisci',id:l.id},l.nome)
  }
  return <details className={css.scheda}>
    <summary>
      <div className={base.riga}>
        <strong>{l.nome}</strong>
        <span className={valida(l)?css.valida:css.inattiva}>{stato}</span>
      </div>
      <small>{l.dispositivi.length} / {l.limite} dispositivi · {l.scadenza?'Scadenza '+data(l.scadenza):'Permanente'}</small>
      <ChevronDown size={18} aria-hidden/>
    </summary>
    <div className={css.dettagli}>
      <small>Creata il {data(l.creata)} · Rif. {l.id.slice(0,8)}</small>
      <div className={base.pulsanti}>
        <Comando licenza attiva={l.attiva} attesa={attesa} clic={()=>cambia(l.id,l.attiva,l.nome,true)}/>
        <button type="button" className={base.secondario} disabled={attesa} onClick={sostituisci}><KeyRound size={16} aria-hidden/> Sostituisci codice</button>
      </div>
      {l.scadenza && <form onSubmit={rinnova} className={css.rinnovo}>
        <select name="giorni" aria-label="Durata del rinnovo" disabled={attesa}><Durate/></select>
        <button type="submit" className={base.secondario} disabled={attesa}>Rinnova</button>
      </form>}
      {l.scaduta && !l.attiva && <small>Questa licenza va sia rinnovata che riattivata.</small>}
      <h3>Dispositivi</h3>
      {!l.dispositivi.length?<small>Nessuna attivazione registrata.</small>:<>
        {l.dispositivi.map(d=><div key={d.id} className={css.dispositivo}>
          <div>
            <strong>{d.nome} · {d.id.slice(0,6)}</strong>
            <small>{!d.attiva?'Bloccato':!d.corrente?'In uso con un altro codice':valida(l)?'Abilitato':'Sospeso per licenza '+stato.toLowerCase()}</small>
            <small>Attivazione {data(d.prima)}</small>
            <small>Ultima verifica {data(d.ultima)} · aggiornata ogni 5 min</small>
          </div>
          <Comando attiva={d.attiva} attesa={attesa} clic={()=>cambia(d.id,d.attiva,d.nome,false)}/>
        </div>)}
        <small>Un dispositivo bloccato occupa ancora un posto. Per liberarlo scegli «Sostituisci codice».</small>
      </>}
    </div>
  </details>
}

function Comando({licenza,attiva,attesa,clic}:{licenza?:boolean,attiva:boolean,attesa:boolean,clic:()=>void}){
  return <button type="button" className={base.secondario+' '+(attiva?css.blocca:css.riattiva)} disabled={attesa} onClick={clic}>
    {attiva?<><Ban size={16} aria-hidden/> Blocca</>:<><CheckCircle2 size={16} aria-hidden/> Riattiva</>}
    {licenza?' licenza':' dispositivo'}
  </button>
}
