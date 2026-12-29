'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowDownToLine, ChevronDown, HardDrive, Link2, RefreshCw, Save, TriangleAlert, Unlink } from 'lucide-react'
import { modalitaTraffico, type ModalitaTraffico } from '../../../lib/quoteTraffico'
import { nomiPiano } from '../../../lib/abbonamenti'
import AbbonamentiLicenze, { durataPiano, type ModifichePiano } from './AbbonamentiLicenze'
import PacchettiTraffico from './PacchettiTraffico'
import { misuraApertura } from '../../../lib/trafficoArtecna'
import type { Persona } from './clientLicenze'
import { associaConsumi, leggiConsumi, salvaLimiti, type Impresa, type Quadro } from './clientConsumi'
import { campoMB, leggiMB, livello, quantita } from './indicatoriConsumi'
import { corrisponde, data, nomeCompleto } from './AnagraficaLicenze'
import base from './Avvio.module.css'
import css from './ConsumiLicenze.module.css'

type Props={db:SupabaseClient,utente:string,persone:Persona[],impegna:(valore:boolean)=>void,abbonamenti?:ModifichePiano}
type Modifica=(azione:()=>Promise<void>,messaggio:string)=>void
const periodo=new Intl.DateTimeFormat('it-IT',{month:'long',year:'numeric',timeZone:'Europe/Rome'})
const errore=(e:unknown)=>e instanceof Error?e.message:'Consumi non disponibili. Riprova.'
const spazio=(i:Impresa)=>i.account.length?i.file+i.dati:null
const allerta=(i:Impresa)=>Math.max(livello(spazio(i),i.limiteSpazio),livello(i.traffico,i.limiteEffettivo))
const nomi:Record<ModalitaTraffico,string>={avviso:'Solo avviso',parziale:'Limitazione parziale',blocco:'Blocco automatico'}
const effetti:Record<ModalitaTraffico,string>={
  avviso:'L’impresa può continuare a lavorare online.',
  parziale:'Si sospendono i nuovi download dall’archivio file, la lettura del prezzario online e l’apertura o esportazione completa dei modelli 3D del sopralluogo. I salvataggi restano disponibili.',
  blocco:'Si sospende l’accesso online ai dati aziendali. L’impresa può ancora consultare i consumi e ordinare pacchetti.',
}
const destinatario=(p:Persona)=>[p.ragioneSociale,nomeCompleto(p),p.email].filter(Boolean).join(' · ')
const esatti=(b:number)=>b.toLocaleString('it-IT')+' byte'

function MisuraAvvio(){
  const [misura,aggiorna]=useState(misuraApertura)
  useEffect(()=>{
    if(misura?.conclusa)return
    const id=window.setInterval(()=>aggiorna(misuraApertura()),1000)
    return ()=>window.clearInterval(id)
  },[misura?.conclusa])
  if(!misura)return null
  return <div className={css.misura}>
    <div className={css.intestazione}>
      <strong>Questa apertura · primi 30 s</strong>
      <b>{quantita(misura.byte)}</b>
    </div>
    <small>{misura.conclusa?'Stima completata':'Misurazione in corso'} · {esatti(misura.byte)} in questa scheda dalla prima risposta. Per misurare solo la Home, attendi 30 secondi prima di usare i comandi.</small>
  </div>
}

export default function ConsumiLicenze({db,utente,persone,impegna,abbonamenti}:Props){
  const [quadro,mostra]=useState<Quadro>()
  const [problema,avvisa]=useState('')
  const [esito,segnala]=useState('')
  const [attesa,attendi]=useState(true)
  const [ricerca,cerca]=useState('')
  const [filtro,filtra]=useState('tutte')
  const occupato=useRef(false)
  const riscontro=useRef<HTMLParagraphElement>(null)
  useEffect(()=>{
    let attivo=true
    leggiConsumi(db,utente).then(q=>{if(attivo)mostra(q)})
      .catch(e=>{if(attivo)avvisa(errore(e))})
      .finally(()=>{if(attivo)attendi(false)})
    return ()=>{attivo=false}
  },[db,utente])
  useEffect(()=>{
    if(problema || esito)riscontro.current?.scrollIntoView?.({block:'nearest'})
  },[problema,esito])

  async function aggiorna(azione?:()=>Promise<void>,messaggio=''){
    if(occupato.current || attesa)return
    if(!azione && abbonamenti && !abbonamenti.abbandona())return
    occupato.current=true
    impegna(true)
    attendi(true)
    avvisa('')
    segnala('')
    let salvato=false
    try{
      if(azione){
        await azione()
        salvato=true
      }
      mostra(await leggiConsumi(db,utente))
      abbonamenti?.segnala(false)
      segnala(messaggio)
    }catch(e){
      if(salvato)mostra(undefined)
      avvisa((salvato?'Modifica salvata. Aggiorna i consumi. ':'')+errore(e))
    }finally{
      occupato.current=false
      impegna(false)
      attendi(false)
    }
  }

  const imprese=quadro?.imprese??[]
  const online=imprese.filter(i=>i.account.length)
  const misurate=online.filter(i=>i.traffico!==null)
  const avvisi=online.filter(allerta).length
  const rubrica=new Map(persone.map(p=>[p.id,p]))
  const visibili=imprese.filter(i=>{
    if(filtro==='avvisi' && !allerta(i))return false
    if(filtro==='online' && !i.account.length)return false
    if(filtro==='locali' && i.account.length)return false
    return corrisponde(rubrica.get(i.persona??''),ricerca,[i.nome,...i.account.map(a=>a.email)].join(' '))
  }).sort((a,b)=>allerta(b)-allerta(a) || Number(!a.account.length)-Number(!b.account.length) || a.nome.localeCompare(b.nome,'it'))
  const titolo=abbonamenti?'Abbonamenti':'Consumi per impresa'
  return <section className={css.contenuto} aria-label={titolo} aria-busy={attesa}>
    <div className={base.riga}>
      <div>
        <h3>{titolo}</h3>
        {quadro && <small className={css.periodo}>{periodo.format(new Date(quadro.mese+'-01T12:00:00Z'))} · aggiornati al {data(quadro.al)}</small>}
      </div>
      <button className={base.link} type="button" disabled={attesa} onClick={()=>aggiorna()}>
        <RefreshCw size={15} aria-hidden/> {attesa?'Attendi…':abbonamenti?'Aggiorna piani':'Aggiorna consumi'}
      </button>
    </div>
    {problema && <p role="alert" ref={riscontro}>{problema}</p>}
    {esito && <p role="status" ref={riscontro}>{esito}</p>}
    {quadro && abbonamenti && <AbbonamentiLicenze db={db} utente={utente} quadro={quadro} persone={persone} modifiche={abbonamenti}
      attesa={attesa} modifica={aggiorna} nomi={nomi} effetti={effetti}/>}
    {quadro && !abbonamenti && <>
      <div className={css.totali}>
        <div><b>{online.length?quantita(online.reduce((t,i)=>t+i.file+i.dati,0)):'—'}</b>Spazio stimato</div>
        <div><b>{misurate.length?quantita(misurate.reduce((t,i)=>t+(i.traffico??0),0)):'—'}</b>Traffico stimato</div>
        <div><b>{avvisi}</b>{avvisi===1?'Impresa in avviso':'Imprese in avviso'}</div>
      </div>
      <MisuraAvvio/>
      <small>Avvisi all’80% e al 95%. Al 100% del traffico si applica la modalità scelta per l’impresa. Lo spazio genera solo avvisi.</small>
      {quadro.nonAttribuiti>0 && <p className={base.nota}>I totali escludono {quantita(quadro.nonAttribuiti)} di file senza un account identificato.</p>}
      <details className={css.guida}>
        <summary>Come leggere le stime</summary>
        <p>Lo spazio comprende i file online con proprietario e una stima di Agenda, note, Quaderno e analisi delle varianti associate agli account. Sono esclusi gli altri registri, gli indici e gli archivi locali.</p>
        <p>Il traffico stima le risposte del database e dei file ricevute dall’app online aggiornata. Esclude link diretti, notifiche in tempo reale e operazioni del server. I conteggi arrivano di norma entro 30 secondi e ripartono il primo del mese, ora italiana.</p>
        <p>Le restrizioni riguardano tutti gli account dell’impresa, escluso il titolare di ARTECNA. Restano disponibili i file locali e i link già emessi. Per ripristinare l’accesso puoi aumentare il limite, accreditare traffico sufficiente o scegliere «Solo avviso».</p>
        <p>Usa queste stime per il controllo interno. Per la fatturazione valgono i conteggi del fornitore.</p>
      </details>
      <PacchettiTraffico db={db} utente={utente} quadro={quadro} attesa={attesa} modifica={aggiorna}/>
      <div className={base.form+' '+css.filtri}>
        <label>Cerca impresa<input type="search" value={ricerca} disabled={attesa} placeholder="Nome o email" onChange={e=>cerca(e.target.value)}/></label>
        <label>Mostra<select disabled={attesa} value={filtro} onChange={e=>filtra(e.target.value)}>
          <option value="tutte">Tutte ({imprese.length})</option>
          <option value="avvisi">In avviso ({avvisi})</option>
          <option value="online">Con account ({online.length})</option>
          <option value="locali">Senza account ({imprese.length-online.length})</option>
        </select></label>
      </div>
      {!visibili.length && <p className={base.nota}>{!imprese.length?'Nessun account o licenziatario da mostrare.':
        filtro==='avvisi' && !avvisi?'Nessuna impresa ha raggiunto la soglia di avviso.':'Nessuna corrispondenza. Prova a cambiare ricerca o filtro.'}</p>}
      {visibili.map(i=><Scheda key={i.chiave} impresa={i} imprese={imprese} persone={persone} attesa={attesa}
        modifica={aggiorna} db={db} utente={utente}/>)}
    </>}
  </section>
}

type MisuraProps={titolo:string,uso:number|null,limite:number|null,spazio?:boolean}
function Misura({titolo,uso,limite,spazio:archivio}:MisuraProps){
  const stato=livello(uso,limite)
  const perc=uso===null || !limite?null:uso/limite*100
  const percentuale=perc===null?null:Math.floor(perc*10)/10
  return <div className={css.misura} data-stato={stato}>
    <div className={css.intestazione}>
      <strong>{archivio?<HardDrive size={15} aria-hidden/>:<ArrowDownToLine size={15} aria-hidden/>}{titolo}</strong>
      {percentuale!==null && <b>{percentuale.toLocaleString('it-IT')}%</b>}
    </div>
    <div className={css.valore}>
      {uso===null?'In attesa di dati':<b title={esatti(uso)}>{quantita(uso)}</b>}
      {limite!==null && <> su <span title={esatti(limite)}>{quantita(limite)}</span></>}
    </div>
    {limite===null?<small>Nessun limite</small>:uso!==null && <>
      <div className={css.barra} aria-hidden><div style={{width:Math.min(perc??0,100)+'%'}}/></div>
      <small>{uso>limite?'Oltre il limite di '+quantita(uso-limite):
        uso===limite?'Limite raggiunto':quantita(limite-uso)+' disponibili'}</small>
    </>}
  </div>
}

function SceltaModalita({iniziale,soloAvviso}:{iniziale:ModalitaTraffico,soloAvviso:boolean}){
  const [selezionata,scegli]=useState(iniziale)
  return <fieldset className={css.regole}>
    <legend>Al raggiungimento del limite di traffico</legend>
    <div className={css.opzioni}>
      {modalitaTraffico.map(m=><label key={m}>
        <input type="radio" name="modalita" value={m} checked={selezionata===m} disabled={soloAvviso && m!=='avviso'} onChange={()=>scegli(m)}/>
        {nomi[m]}
      </label>)}
    </div>
    <small aria-live="polite">{effetti[selezionata]}</small>
  </fieldset>
}

type SchedaProps=Omit<Props,'impegna'>&{impresa:Impresa,imprese:Impresa[],attesa:boolean,modifica:Modifica}
function Scheda({db,utente,impresa:i,imprese,persone,attesa,modifica}:SchedaProps){
  const [problema,avvisa]=useState('')
  const stato=allerta(i)
  const sopra=(i.limiteSpazio!==null && i.file+i.dati>i.limiteSpazio) ||
    (i.limiteEffettivo!==null && i.traffico!==null && i.traffico>i.limiteEffettivo)
  const titolare=i.account.some(a=>a.id===utente)
  const applicata=i.modalita!=='avviso' && livello(i.traffico,i.limiteEffettivo)===3 && i.account.some(a=>a.id!==utente)
  const gruppo=!!i.persona
  const piano=i.abbonamento
  const bloccaCollegamento=!!piano && (!gruppo || i.account.length===1)
  function salva(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const campi=new FormData(e.currentTarget)
    try{
      const spazio=leggiMB(String(campi.get('spazio')))
      const traffico=leggiMB(String(campi.get('traffico')))
      const modalita=modalitaTraffico.find(m=>m===campi.get('modalita'))
      if(!modalita)throw new Error('Scegli una modalità di traffico.')
      if(modalita!=='avviso' && traffico===null)throw new Error('Indica il limite di traffico mensile oppure scegli «Solo avviso».')
      avvisa('')
      if(modalita!=='avviso' && traffico!==null && (modalita!==i.modalita || traffico!==i.limiteTraffico)){
        const limite=traffico+i.extra
        const superato=livello(i.traffico,limite)===3
        const quando=superato?'Il limite è già raggiunto. La restrizione si applicherà al prossimo controllo.':'La restrizione si applicherà al raggiungimento del limite.'
        if(!window.confirm('Impostare «'+nomi[modalita]+'» per '+i.nome+'? Il limite con gli extra di questo mese sarà '+quantita(limite)+'. '+quando+' '+effetti[modalita]+(titolare?' Il titolare di ARTECNA è esente.':'')))return
      }
      modifica(()=>salvaLimiti(db,utente,i.chiave,spazio,traffico,i.versione,modalita),'Limiti salvati per '+i.nome+'.')
    }catch(e){avvisa(errore(e))}
  }
  function collega(e:FormEvent<HTMLFormElement>,account:Impresa['account'][number]){
    e.preventDefault()
    const richiesta=new FormData(e.currentTarget).get('persona')
    const persona=persone.find(p=>p.id===richiesta)
    if(!gruppo && !persona)return
    const nome=account.email || account.id
    const abbonamento=persona && imprese.find(g=>g.persona===persona.id)?.abbonamento
    const condizioni=abbonamento?' Si applicherà il piano '+nomiPiano[abbonamento.codice]+', '+durataPiano(abbonamento)+'.':''
    const domanda=persona?'Collegare '+nome+' a '+destinatario(persona)+'? Si sommeranno i consumi del mese e si applicheranno i limiti del gruppo.'+condizioni:
      'Scollegare '+nome+' da '+i.nome+'? I suoi consumi torneranno separati da quelli del gruppo.'
    if(window.confirm(domanda+' Le restrizioni sul traffico potranno cambiare. I dati aziendali restano invariati.'))
      modifica(()=>associaConsumi(db,utente,account.id,persona?.id??null,i.persona),nome+(persona?' collegato a '+destinatario(persona):' scollegato da '+i.nome)+'.')
  }
  return <article className={css.scheda} aria-label={i.nome}>
    <div className={base.riga}>
      <div>
        <strong>{i.nome}</strong>
        <small>{!i.account.length?'Senza account online':gruppo?i.account.length+' account online':'Account singolo'}</small>
        {piano && <small className={piano.scaduto?css.restrizione:css.extra}>
          {nomiPiano[piano.codice]} · {piano.periodicita} · {durataPiano(piano)}
        </small>}
      </div>
      {stato>0 && <strong className={css.avviso} data-stato={stato}>
        <TriangleAlert size={14} aria-hidden/>{sopra?'Limite superato':stato===3?'Limite raggiunto':stato===2?'Soglia del 95%':'Soglia dell’80%'}
      </strong>}
    </div>
    {i.account.length?<div className={css.misure}>
      <Misura titolo="Spazio online" uso={spazio(i)} limite={i.limiteSpazio} spazio/>
      <Misura titolo="Traffico del mese" uso={i.traffico} limite={i.limiteEffettivo}/>
    </div>:<small>Collega un account per monitorarne i consumi online. Puoi già impostare i limiti.</small>}
    <div>
      <small className={applicata?css.restrizione:undefined}>
        Traffico · <b>{nomi[i.modalita]}</b>{applicata?' · Limite raggiunto':''}
      </small>
      {i.extra>0 && <small className={css.extra}>
        {i.limiteTraffico!==null?quantita(i.limiteTraffico)+' di base + ':''}{quantita(i.extra)} extra fino a fine mese.
      </small>}
      {titolare && <small>Il titolare di ARTECNA mantiene sempre l’accesso.</small>}
    </div>
    <details className={css.dettagli}>
      <summary>Limiti e account <ChevronDown size={16} aria-hidden/></summary>
      {!!i.account.length && <div>
        <small>File {quantita(i.file)} · Registri stimati {quantita(i.dati)}</small>
        <small>{i.dal?'Primo rilevamento del mese il '+data(i.dal):'Nessun rilevamento del traffico questo mese.'}</small>
      </div>}
      <form className={base.form} key={i.versione} onSubmit={salva} autoComplete="off">
        <fieldset className={base.form} disabled={attesa}>
          <div className={base.campi}>
            <label>Limite spazio (MB)<input name="spazio" readOnly={!!piano} inputMode="decimal" defaultValue={campoMB(i.limiteSpazio)} placeholder="Nessun limite"/></label>
            <label>Limite traffico mensile (MB)<input name="traffico" readOnly={!!piano} inputMode="decimal" defaultValue={campoMB(i.limiteTraffico)} placeholder="Nessun limite"/></label>
          </div>
          <small>{piano?'I limiti dipendono dal piano. Per cambiarli vai in Abbonamenti. Qui puoi scegliere la modalità per il traffico.':
            '1 GB = 1000 MB. Inserisci il limite di base, senza gli extra. Per togliere il limite, lascia il campo vuoto.'}</small>
          <SceltaModalita iniziale={i.modalita} soloAvviso={!!piano && i.limiteTraffico===null}/>
          {problema && <p role="alert">{problema}</p>}
          <button type="submit" className={base.primario} disabled={!!piano && i.limiteTraffico===null}><Save size={16} aria-hidden/> {piano?'Salva modalità':'Salva limiti'}</button>
        </fieldset>
      </form>
      {i.account.map(a=><form key={a.id} onSubmit={e=>collega(e,a)} className={base.form+' '+css.account}>
        <strong>{a.email || a.id}</strong>
        {bloccaCollegamento && <small>Prima di {gruppo?'scollegare l’ultimo account':'raggruppare questo account'}, rimuovi il piano in Abbonamenti.</small>}
        {!bloccaCollegamento && !gruppo && (persone.length?<label>Raggruppa i consumi con un licenziatario
          <select name="persona" required defaultValue="" disabled={attesa}>
            <option value="">Scegli dall’anagrafica</option>
            {persone.map(p=><option key={p.id} value={p.id} disabled={titolare && !!imprese.find(g=>g.persona===p.id)?.abbonamento}>{destinatario(p)}</option>)}
          </select>
        </label>:<small>Per raggruppare più account, aggiungi un licenziatario in Anagrafica.</small>)}
        {!bloccaCollegamento && (gruppo || !!persone.length) && <button className={base.secondario} type="submit" disabled={attesa}>
          {gruppo?<><Unlink size={15} aria-hidden/> Scollega account</>:<><Link2 size={15} aria-hidden/> Collega account</>}
        </button>}
      </form>)}
    </details>
  </article>
}
