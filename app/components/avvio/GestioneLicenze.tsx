'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { lazy, Suspense, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { ChartNoAxesColumn, Ban, CheckCircle2, ChevronDown, Copy, KeyRound, Plus, RefreshCw, X, Users, History, Mail, Layers, TrendingUp } from 'lucide-react'
import { richiediLicenza, type Licenza, type Persona, type Richiesta } from './clientLicenze'
import { Durate, Modulo, OpzioniPersone, SchedaPersona, StatoEmail, corrisponde, data, nomeCompleto, type Modifica } from './AnagraficaLicenze'
import ConsumiLicenze from './ConsumiLicenze'
import redditivita from './RedditivitaLicenze.module.css'
import base from './Avvio.module.css'
import css from './Licenze.module.css'

const RedditivitaLicenze = lazy(()=>import('./RedditivitaLicenze'))
type Props = { db:SupabaseClient, utente:string }
type Invito = { nome:string, codice:string }
type Sezione = 'licenze'|'persone'|'consumi'|'abbonamenti'|'redditivita'
type Formulario = {perLicenza:boolean,persona?:Persona}
type Registro = {licenze:Licenza[],persone:Persona[],richieste:Richiesta[]}
const vuoto:Registro={licenze:[],persone:[],richieste:[]}
const valida = (l:Licenza) => l.attiva && !l.scaduta
const errore = (err:unknown) => err instanceof Error ? err.message : 'Operazione non riuscita. Riprova.'

export default function GestioneLicenze(props:Props) {
  // Un cambio di account smonta subito il dialogo e tutti i dati del titolare precedente.
  return <GestionePersonale key={props.utente} {...props}/>
}

function GestionePersonale({db,utente}:Props) {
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
  const {licenze,persone,richieste} = await richiediLicenza(db,{azione:'elenco'},utente)
  if(!Array.isArray(licenze) || !Array.isArray(persone) || !Array.isArray(richieste))throw new Error('Elenco non disponibile. Riprova.')
  return {licenze,persone,richieste}
}

function Pannello({db,utente,chiudi}:Props & {chiudi:()=>void}){
  const dialogo=useRef<HTMLDialogElement>(null)
  const titolo=useId()
  const occupato=useRef(false)
  const [attesa,attendi]=useState(true)
  const [{licenze:lista,persone,richieste},imposta]=useState<Registro>(vuoto)
  const [sezione,seleziona]=useState<Sezione>('licenze')
  const modificato=useRef(false)
  const modifiche={
    segnala:(valore:boolean)=>{modificato.current=valore},
    abbandona:()=>!modificato.current || window.confirm(sezione==='redditivita'
      ? 'Scartare le modifiche ai costi non ancora salvate?' : 'Scartare le modifiche al piano non ancora salvate?'),
  }
  const [modulo,mostraModulo]=useState<Formulario>()
  const [ricerca,cerca]=useState('')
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
    if(esci){if(modifiche.abbandona())chiudi();return}
    mostraInvito(null)
    confermaCopia(false)
    segnala('')
  }
  function cambia(destinazione:Sezione,scheda?:Formulario){
    if(occupato.current)return
    if(destinazione!==sezione){
      if(!modifiche.abbandona())return
      modifiche.segnala(false)
    }
    avvisa('')
    segnala('')
    cerca('')
    seleziona(destinazione)
    mostraModulo(scheda)
    dialogo.current?.scrollTo(0,0)
  }
  async function provaEmail({id,email}:Persona){
    if(occupato.current || attesa)throw new Error()
    occupato.current=true
    attendi(true)
    avvisa('')
    segnala('')
    try{
      await richiediLicenza(db,{azione:'provaEmail',id,email},utente)
    }finally{
      occupato.current=false
      attendi(false)
    }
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
        mostraModulo(undefined)
        if(corpo.azione==='salvaPersona')cerca('')
        if(r.codice){
          seleziona('licenze')
          cerca('')
          mostraInvito({nome,codice:r.codice})
          dialogo.current?.scrollTo(0,0)
        }else segnala('Modifica salvata.')
      }
      imposta(await elenco({db,utente}))
    }catch(e){
      if(completata)imposta(vuoto)
      avvisa((completata?'Modifica salvata. Aggiorna l’elenco. ':'')+errore(e))
      dialogo.current?.scrollTo(0,0)
    }finally{
      occupato.current=false
      attendi(false)
    }
  }
  const elencoPersone=sezione==='persone'
  const gestioneOnline=sezione==='consumi' || sezione==='abbonamenti' || sezione==='redditivita'
  function impegna(valore:boolean){occupato.current=valore;attendi(valore)}
  const visibili=persone.filter(p=>corrisponde(p,ricerca))
  const rubrica=new Map(persone.map(p=>[p.id,p]))
  const licenze=lista.filter(l=>corrisponde(rubrica.get(l.personaId??''),ricerca,l.nome+' '+l.id+' '+l.tipo))
  const dispositivi=lista.reduce((n,l)=>n+l.dispositivi.length,0)
  const autorizzati=lista.filter(valida).reduce((n,l)=>n+l.dispositivi.filter(d=>d.attiva && d.corrente).length,0)

  return <dialog className={base.modale+' '+css.pannello} ref={dialogo} aria-labelledby={titolo}
    onCancel={e=>{e.preventDefault();termina(true)}}>
    <div className={base.riga}>
      <strong className={base.etichetta}>ARTECNA OS · Titolare</strong>
      <button type="button" aria-label="Chiudi gestione licenze" className={base.icona}
        disabled={attesa && (gestioneOnline || !!lista.length || !!persone.length)} onClick={()=>termina(true)}><X size={20}/></button>
    </div>
    <h2 id={titolo}>Gestione licenze</h2>
    <div className={css.colonna}>
      {avviso && <p role="alert">{avviso}</p>}
      {invito ? <Codice invito={invito} copiato={()=>confermaCopia(true)} chiudi={()=>termina(false)} attesa={attesa}/> :
        modulo ? <Modulo {...modulo} persone={persone} attesa={attesa} modifica={modifica} annulla={()=>cambia(sezione)}/> :
        <>
          <div className={css.sezioni+' '+redditivita.sezioni} role="group" aria-label="Sezione">
            <button type="button" disabled={attesa} aria-pressed={sezione==='licenze'} onClick={()=>cambia('licenze')}>
              <KeyRound size={16} aria-hidden/> Licenze
            </button>
            <button type="button" disabled={attesa} aria-pressed={elencoPersone} onClick={()=>cambia('persone')}>
              <Users size={16} aria-hidden/> Anagrafica
            </button>
            <button type="button" disabled={attesa} aria-pressed={sezione==='consumi'} onClick={()=>cambia('consumi')}>
              <ChartNoAxesColumn size={16} aria-hidden/> Consumi
            </button>
            <button type="button" disabled={attesa} aria-pressed={sezione==='abbonamenti'} onClick={()=>cambia('abbonamenti')}>
              <Layers size={16} aria-hidden/> Abbonamenti
            </button>
            <button type="button" disabled={attesa} aria-pressed={sezione==='redditivita'} onClick={()=>cambia('redditivita')}>
              <TrendingUp size={16} aria-hidden/> Redditività
            </button>
          </div>
          {sezione==='redditivita' ? <Suspense fallback={<p className={base.nota}>Caricamento redditività…</p>}>
            <RedditivitaLicenze db={db} utente={utente} modifiche={modifiche} impegna={impegna}/>
          </Suspense> : gestioneOnline ? <ConsumiLicenze db={db} utente={utente} persone={persone}
            abbonamenti={sezione==='abbonamenti'?modifiche:undefined} impegna={impegna}/> : <>
          <div className={css.numeri}>
            <div><b>{lista.length}</b>Licenze</div>
            <div><b>{dispositivi}</b>Attivazioni</div>
            <div><b>{autorizzati}</b>Dispositivi abilitati</div>
          </div>
          <small>Sono conteggiate le attivazioni delle licenze emesse. Ogni browser o profilo può occupare un posto.</small>
          <div className={base.riga}>
            <button type="button" className={base.primario} disabled={attesa} onClick={()=>cambia(sezione,{perLicenza:!elencoPersone})}>
              <Plus size={17} aria-hidden/> {elencoPersone?'Nuovo licenziatario':'Nuova licenza'}
            </button>
            <button type="button" className={base.link} onClick={()=>modifica()} disabled={attesa}>
              <RefreshCw size={15} aria-hidden/> {attesa?'Attendi…':'Aggiorna elenco'}
            </button>
          </div>
          {esito && <p role="status">{esito}</p>}
          {!!(elencoPersone?persone.length:lista.length) && <div className={base.form}>
            <label>{elencoPersone?'Cerca licenziatari':'Cerca licenze'}
              <input type="search" value={ricerca} disabled={attesa} placeholder="Nome, email o impresa" onChange={e=>cerca(e.target.value)}/>
            </label>
          </div>}
          {!attesa && !avviso && !(elencoPersone?visibili.length:licenze.length) && <p className={base.nota}>
            {ricerca?'Nessun risultato. Prova con un altro nome o indirizzo email.':elencoPersone?
              'Aggiungi il primo licenziatario. Potrai scegliere la stessa persona per più licenze.':
              'Crea la prima licenza e consegna al destinatario il codice di attivazione.'}
          </p>}
          {elencoPersone?visibili.map(p=><SchedaPersona key={p.id} persona={p} licenze={lista.filter(l=>l.personaId===p.id)}
            attesa={attesa} provaEmail={provaEmail} modifica={()=>cambia(sezione,{perLicenza:false,persona:p})} crea={()=>cambia(sezione,{perLicenza:true,persona:p})}/>):
            licenze.map(l=><Scheda key={l.id} licenza={l} attesa={attesa} modifica={modifica} persone={persone}
              persona={rubrica.get(l.personaId??'')} richieste={richieste.filter(r=>r.licenza===l.id)}/>)}
          {!!lista.length && !elencoPersone && <small>Orari italiani. Le modifiche all’accesso hanno effetto alla prossima verifica online. I dati locali restano sul dispositivo.</small>}
          </>}
        </>}
    </div>
  </dialog>
}

function Codice({invito,copiato,chiudi,attesa}:{invito:Invito,copiato:()=>void,chiudi:()=>void,attesa:boolean}){
  const [esito,segnala]=useState('')
  const [manuale,mostra]=useState('')
  const titolo=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{titolo.current?.focus()},[])
  const messaggio=['Apri ARTECNA OS sul dispositivo da attivare.',
    'https://artecna-app.vercel.app/?avvio=scelta',
    'Installa l’app e aprila dall’icona. Scegli «Configura nuova azienda».',
    'Inserisci l’indirizzo email concordato e il codice di licenza qui sotto.',
    invito.codice,
    'Conferma l’attivazione con le 8 cifre che riceverai via email. Non condividere il codice monouso.'].join('\n')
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

type SchedaProps={licenza:Licenza,attesa:boolean,modifica:Modifica,persona?:Persona,persone:Persona[],richieste:Richiesta[]}
function Scheda({licenza:l,attesa,modifica,persona,persone,richieste}:SchedaProps){
  const [storico,mostraStorico]=useState(false)
  const tipo=l.tipo==='annuale'?'Annuale':l.tipo==='demo'?'Demo':'Permanente'
  const stato=!l.attiva?'Bloccata':l.scaduta?'Scaduta':'Attiva'
  function cambia(id:string,attiva:boolean,nome:string,licenza:boolean){
    if(attiva && !window.confirm('Bloccare '+(licenza?'la licenza di ':'il dispositivo ')+nome+'?'))return
    modifica({azione:licenza?'statoLicenza':'statoDispositivo',id,attiva:!attiva},l.nome)
  }
  function rinnova(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const giorni=Number(new FormData(e.currentTarget).get('giorni'))
    const durata=giorni===365?'12 mesi':giorni+' giorni'
    if(!window.confirm(giorni?'Aggiungere '+durata+' alla licenza di '+l.nome+'?':'Rendere permanente la licenza di '+l.nome+'?'))return
    modifica({azione:'rinnova',id:l.id,giorni},l.nome)
  }
  function associa(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const id=new FormData(e.currentTarget).get('personaId')
    const p=persone.find(p=>p.id===id)
    if(p && window.confirm('Associare la licenza di '+l.nome+' a '+nomeCompleto(p)+' ('+p.email+')? Il codice di verifica per i nuovi dispositivi verrà inviato a questo indirizzo.'))
      modifica({azione:'associa',id:l.id,personaId:p.id})
  }
  function sostituisci(){
    if(window.confirm('Generare un nuovo codice per '+l.nome+'? Quello precedente non sarà più valido. I dispositivi bloccati saranno rimossi e libereranno i posti. Gli altri resteranno registrati. Le richieste di verifica in corso verranno annullate.'))
      modifica({azione:'sostituisci',id:l.id},l.nome)
  }
  return <details className={css.scheda}>
    <summary>
      <div className={base.riga}>
        <strong>{l.nome}</strong>
        <span className={valida(l)?css.valida:css.inattiva}>{stato}</span>
      </div>
      <small>{tipo} · {l.dispositivi.length} / {l.limite} dispositivi{l.scadenza?' · Scadenza '+data(l.scadenza):''}</small>
      {persona?<StatoEmail persona={persona}/>:<small>Licenziatario da associare</small>}
      <ChevronDown size={18} aria-hidden/>
    </summary>
    <div className={css.dettagli}>
      <small>Creata il {data(l.creata)} · Rif. {l.id.slice(0,8)}</small>
      {!persona && <div className={css.colonna}>
        <p>Per le nuove attivazioni serve un indirizzo email. I dispositivi già attivi restano abilitati.</p>
        {persone.length?<form className={base.form} onSubmit={associa}>
          <label>Licenziatario da associare<select name="personaId" required defaultValue="" disabled={attesa}>
            <option value="">Scegli dall’anagrafica</option><OpzioniPersone persone={persone}/>
          </select></label>
          <button type="submit" className={base.secondario} disabled={attesa}>Associa licenziatario</button>
        </form>:<small>Apri Anagrafica e aggiungi un licenziatario, poi torna qui per associarlo.</small>}
      </div>}
      {richieste.map(r=><div key={r.id} className={css.richiesta}>
        <strong><Mail size={15} aria-hidden/> Verifica email · {r.dispositivo}</strong>
        <small>{r.pronta?'In attesa del codice monouso':'Invio in corso'} · Scadenza {data(r.scadenza)}</small>
      </div>)}
      <div className={base.pulsanti}>
        <Comando licenza attiva={l.attiva} attesa={attesa} clic={()=>cambia(l.id,l.attiva,l.nome,true)}/>
        <button type="button" className={base.secondario} disabled={attesa} onClick={sostituisci}><KeyRound size={16} aria-hidden/> Sostituisci codice</button>
      </div>
      {l.scadenza && <form onSubmit={rinnova} className={css.rinnovo}>
        <select name="giorni" aria-label="Durata del rinnovo" defaultValue={l.tipo==='annuale'?'365':'15'} disabled={attesa}><Durate/></select>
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
      <button type="button" className={base.link+' '+css.espandi} aria-expanded={storico} onClick={()=>mostraStorico(!storico)}>
        <History size={16} aria-hidden/> Storico <ChevronDown size={16} aria-hidden/>
      </button>
      {storico && (!l.storico.length?<small>Nessun evento registrato.</small>:
        <ol className={css.storico}>{l.storico.map((v,i)=><li key={i}>
          <time dateTime={v.data}>{data(v.data)}</time> {v.evento}
        </li>)}</ol>)}
    </div>
  </details>
}

function Comando({licenza,attiva,attesa,clic}:{licenza?:boolean,attiva:boolean,attesa:boolean,clic:()=>void}){
  return <button type="button" className={base.secondario+' '+(attiva?css.blocca:css.riattiva)} disabled={attesa} onClick={clic}>
    {attiva?<><Ban size={16} aria-hidden/> Blocca</>:<><CheckCircle2 size={16} aria-hidden/> Riattiva</>}
    {licenza?' licenza':' dispositivo'}
  </button>
}
