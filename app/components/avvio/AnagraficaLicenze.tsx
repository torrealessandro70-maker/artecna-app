'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CheckCircle2, Clock3, ChevronDown, KeyRound, Mail, Pencil, Save } from 'lucide-react'
import { ErroreLicenza, type Licenza, type Persona } from './clientLicenze'
import base from './Avvio.module.css'
import css from './Licenze.module.css'

export type Modifica = (corpo:Record<string,unknown>, nome?:string) => void
const formato = new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Rome'})
export const data = (iso:string) => formato.format(new Date(iso))
export const nomeCompleto = (persona:Pick<Persona,'nome'|'cognome'>) => persona.nome+' '+persona.cognome
export function corrisponde(persona:Persona | undefined, ricerca:string, extra=''){
  const valori=persona?[nomeCompleto(persona),persona.email,persona.telefono,persona.ragioneSociale,persona.partitaIva,persona.citta]:[]
  const testo=[...valori,extra].join(' ').toLocaleLowerCase('it-IT')
  return ricerca.trim().toLocaleLowerCase('it-IT').split(/\s+/).every(parte=>testo.includes(parte))
}

export function StatoEmail({persona:p}:{persona:Persona}){
  return <div className={css.contatto}>
    <strong>{p.email}</strong>
    {p.verificataIl?
      <small className={css.verificata}><CheckCircle2 size={15} aria-hidden/> Email verificata il {data(p.verificataIl)}</small>:
      <small><Clock3 size={15} aria-hidden/> Email da verificare all’attivazione</small>}
  </div>
}

export function OpzioniPersone({persone}:{persone:Persona[]}){
  return persone.map(p=><option key={p.id} value={p.id}>{nomeCompleto(p)} · {p.email}</option>)
}

export function Durate(){
  return <>
    <option value="15">Demo · 15 giorni</option>
    <option value="30">Demo · 30 giorni</option>
    <option value="365">Annuale · 12 mesi</option>
    <option value="0">Permanente</option>
  </>
}

const campi=['nome','cognome','email','telefono','ragioneSociale','partitaIva','citta','note'] as const
function contatto(form:FormData){
  const persona=Object.fromEntries(campi.map(k=>[k,String(form.get(k)??'').trim()])) as Pick<Persona,typeof campi[number]>
  persona.email=persona.email.toLowerCase()
  return persona
}
function CampiPersona({persona:p}:{persona?:Persona}){
  return <>
    <small>Nome, cognome ed email sono obbligatori. Gli altri dati sono facoltativi.</small>
    <div className={base.campi}>
      <label>Nome<input name="nome" required pattern=".*\S.*" maxLength={60} defaultValue={p?.nome}/></label>
      <label>Cognome<input name="cognome" required pattern=".*\S.*" maxLength={60} defaultValue={p?.cognome}/></label>
      <label>Email<input name="email" type="email" autoCapitalize="none" spellCheck={false} required maxLength={254} defaultValue={p?.email}/></label>
      <label>Telefono<input name="telefono" type="tel" maxLength={35} defaultValue={p?.telefono}/></label>
      <label>Ragione sociale<input name="ragioneSociale" maxLength={120} defaultValue={p?.ragioneSociale}/></label>
      <label>Partita IVA<input name="partitaIva" maxLength={24} defaultValue={p?.partitaIva}/></label>
      <label>Città<input name="citta" maxLength={90} defaultValue={p?.citta}/></label>
    </div>
    <label>Note interne<textarea name="note" rows={2} maxLength={1000} defaultValue={p?.note} placeholder="Visibili solo al titolare"/></label>
    <small>Il salvataggio non invia email. Dopo aver salvato, puoi aprire la scheda e inviare un messaggio di prova.</small>
  </>
}

type ModuloProps={
  perLicenza:boolean,persona?:Persona,persone:Persona[],attesa:boolean,modifica:Modifica,annulla:()=>void
}
export function Modulo({perLicenza,persona,persone,attesa,modifica,annulla}:ModuloProps){
  const [id,scegli]=useState(persona?.id??'')
  const selezionata=persone.find(p=>p.id===id)
  const titolo=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{titolo.current?.focus()},[])
  function salva(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const dati=new FormData(e.currentTarget)
    if(perLicenza){
      const destinatario=selezionata??contatto(dati)
      const scelta=selezionata?{personaId:selezionata.id}:{persona:destinatario}
      modifica({azione:'crea',...scelta,giorni:Number(dati.get('giorni')),limite:Number(dati.get('limite'))},nomeCompleto(destinatario))
      return
    }
    const profilo=contatto(dati)
    if(persona && profilo.email!==persona.email.toLowerCase() && !window.confirm(
      'Cambiare indirizzo per tutte le licenze di '+nomeCompleto(persona)+'? Le richieste in corso verranno annullate. Il nuovo indirizzo dovrà essere verificato alla prossima attivazione.'
    ))return
    modifica({azione:'salvaPersona',id:persona?.id,persona:profilo})
  }
  return <form className={base.form+' '+css.nuova} onSubmit={salva} autoComplete="off">
    <fieldset className={base.form} disabled={attesa}>
      <h3 ref={titolo} tabIndex={-1}>{perLicenza?'Nuova licenza':persona?'Modifica anagrafica':'Nuovo licenziatario'}</h3>
      {perLicenza && <label>Licenziatario<select value={id} onChange={e=>scegli(e.target.value)}>
        <option value="">Nuovo licenziatario</option>
        <OpzioniPersone persone={persone}/>
      </select></label>}
      {perLicenza && selezionata?<StatoEmail persona={selezionata}/>:<CampiPersona persona={perLicenza?undefined:persona}/>}
      {perLicenza && <>
        <div className={base.campi}>
          <label>Durata<select name="giorni"><Durate/></select></label>
          <label>Limite dispositivi<input type="number" inputMode="numeric" name="limite" required defaultValue="1" min="1" max="20"/></label>
        </div>
        <small>Scegli da 1 a 20 dispositivi. La durata parte dalla creazione della licenza.</small>
      </>}
      <div className={base.pulsanti}>
        <button type="submit" className={base.primario}>
          {perLicenza?<><KeyRound size={17} aria-hidden/> Genera codice</>:<><Save size={17} aria-hidden/> Salva anagrafica</>}
        </button>
        <button type="button" className={base.secondario} onClick={annulla}>Annulla</button>
      </div>
    </fieldset>
  </form>
}

type ProvaProps={persona:Persona,attesa:boolean,provaEmail:(persona:Persona)=>Promise<void>}
function ProvaEmail({persona,attesa,provaEmail}:ProvaProps){
  const inCorso=useRef(false)
  const riscontro=useRef<HTMLParagraphElement>(null)
  const [invio,impostaInvio]=useState(false)
  const [esito,mostra]=useState<{errore:boolean,testo:string}>()
  const [pausa,attendi]=useState(false)
  useEffect(()=>{
    if(esito)riscontro.current?.scrollIntoView({block:'nearest'})
  },[esito])
  useEffect(()=>{
    if(!pausa)return
    const timer=setTimeout(()=>attendi(false),60000)
    return ()=>clearTimeout(timer)
  },[pausa])
  async function prova(){
    if(attesa || inCorso.current || pausa || !window.confirm(
      'Inviare un’email di prova a '+persona.email+'?\n\nIl messaggio non contiene codici e non attiva alcuna licenza.'
    ))return
    inCorso.current=true
    impostaInvio(true)
    mostra(undefined)
    try{
      await provaEmail(persona)
      mostra({errore:false,testo:'Gmail ha accettato la prova per '+persona.email+'. Controlla la posta in arrivo e lo spam.'})
      attendi(true)
    }catch(e){
      const incerto=!(e instanceof ErroreLicenza) || e.motivo==='rete' || e.motivo==='provaIncerta'
      mostra({errore:true,testo:incerto?new ErroreLicenza('provaIncerta').message:e.message})
      attendi(incerto)
    }finally{
      inCorso.current=false
      impostaInvio(false)
    }
  }
  return <div className={css.provaEmail}>
    <button type="button" className={base.secondario} onClick={prova} disabled={attesa || invio || pausa}>
      <Mail size={16} aria-hidden/> {invio?'Invio in corso…':'Invia email di prova'}
    </button>
    <small>Puoi fare la prova anche senza licenza. La verifica avviene solo durante l’attivazione, con il codice di 8 cifre.</small>
    {esito && <p ref={riscontro} role={esito.errore?'alert':'status'}>{esito.testo}{pausa?' Puoi riprovare tra un minuto.':''}</p>}
  </div>
}

type SchedaProps=ProvaProps & {licenze:Licenza[],modifica:()=>void,crea:()=>void}
export function SchedaPersona({persona:p,licenze,attesa,modifica,crea,provaEmail}:SchedaProps){
  const campi=[['Telefono',p.telefono],['Ragione sociale',p.ragioneSociale],['Partita IVA',p.partitaIva],['Città',p.citta],['Note interne',p.note]]
  return <details className={css.scheda}>
    <summary>
      <strong>{nomeCompleto(p)}</strong>
      <StatoEmail persona={p}/>
      {p.ragioneSociale && <small>{p.ragioneSociale}</small>}
      <ChevronDown size={18} aria-hidden/>
    </summary>
    <div className={css.dettagli}>
      <ProvaEmail key={p.email} persona={p} attesa={attesa} provaEmail={provaEmail}/>
      {campi.some(([,v])=>v) && <dl className={css.campi}>
        {campi.map(([campo,valore])=>valore?<div key={campo}><dt>{campo}</dt><dd>{valore}</dd></div>:null)}
      </dl>}
      <div className={base.pulsanti}>
        <button type="button" className={base.secondario} disabled={attesa} onClick={modifica}><Pencil size={16} aria-hidden/> Modifica anagrafica</button>
        <button type="button" className={base.primario} disabled={attesa} onClick={crea}><KeyRound size={16} aria-hidden/> Nuova licenza</button>
      </div>
      <h3>Licenze associate</h3>
      {!licenze.length?<small>Nessuna licenza associata.</small>:licenze.map(l=><small key={l.id}>
        {l.id.slice(0,8)} · {l.tipo==='annuale'?'Annuale':l.tipo==='demo'?'Demo':'Permanente'} · {!l.attiva?'Bloccata':l.scaduta?'Scaduta':'Attiva'}
        {l.scadenza?' · Scadenza '+data(l.scadenza):''}
      </small>)}
    </div>
  </details>
}
