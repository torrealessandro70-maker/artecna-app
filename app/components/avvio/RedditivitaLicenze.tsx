'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useRef, useState } from 'react'
import { Calculator, ChartNoAxesColumn, ChevronDown, RefreshCw, Save, SlidersHorizontal } from 'lucide-react'
import { nomiPiano } from '../../../lib/abbonamenti'
import { costiIniziali, etichetteCosti, ricalcola, type Costi, type ImpresaReddito, type Redditivita } from '../../../lib/redditivita'
import { data } from './AnagraficaLicenze'
import { ErroreLicenza } from './clientLicenze'
import { leggiRedditivita, salvaCosti } from './clientRedditivita'
import { quantita } from './indicatoriConsumi'
import SimulazioneRedditivita, { ProvaConsumoAI } from './SimulazioneRedditivita'
import base from './Avvio.module.css'
import css from './RedditivitaLicenze.module.css'

type Props = {
  db:SupabaseClient, utente:string, impegna:(valore:boolean)=>void
  modifiche:{segnala:(valore:boolean)=>void, abbandona:()=>boolean}
}
type Campi = Record<keyof Costi,string>
type Vista = 'simulazione'|'registrati'
const gruppi:{titolo:string, voci:(keyof Costi)[]}[]=[
  {titolo:'Canoni mensili e cambio',voci:['supabase','vercel','altriEuro','cambio']},
  {titolo:'Traffico e spazio',voci:['trafficoIncluso','trafficoGB','fileInclusi','fileGB','discoIncluso','discoGB']},
  {titolo:'AI · dollari per milione di token',voci:['miniIn','miniCache','miniOut','solIn','solCache','solOut']},
  {titolo:'Audio e ricerche web',voci:['whisperMin','webMille']},
]
const chiavi=gruppi.flatMap(g=>g.voci)
const mese=new Intl.DateTimeFormat('it-IT',{month:'long',year:'numeric',timeZone:'Europe/Rome'})
const euro=new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'})
const numero=new Intl.NumberFormat('it-IT',{maximumFractionDigits:2})
const quota=new Intl.NumberFormat('it-IT',{style:'percent',maximumFractionDigits:1})
const cifra=(n:number)=>Math.abs(n)>0 && Math.abs(n)<0.005?(n<0?'perdita < ':'< ')+'0,01 €':euro.format(n)
const percentuale=(i:Redditivita['totali'])=>i.ricavi>0?quota.format(i.margine/i.ricavi):'—'
const errore=(e:unknown)=>e instanceof Error?e.message:'Impossibile leggere la redditività. Riprova.'
const testi=(c:Costi)=>Object.fromEntries(chiavi.map(k=>[k,String(c[k]).replace('.',',')])) as Campi
function leggi(k:keyof Costi,campo:string){
  const s=campo.trim()
  const n=Number(s.replace(',','.'))
  if(!/^\d+([.,]\d{0,6})?$/.test(s) || (k==='cambio'?n<0.01 || n>100:n>1e6))return null
  return n
}
const variati=(q?:Redditivita,bozza?:Campi)=>!!q && !!bozza && chiavi.some(k=>leggi(k,bozza[k])!==q.parametri[k])
function converti(campi:Campi){
  const valori={} as Costi
  for(const k of chiavi){
    const n=leggi(k,campi[k])
    if(n===null)return null
    valori[k]=n
  }
  return valori
}

export default function RedditivitaLicenze({db,utente,impegna,modifiche}:Props){
  const [quadro,mostra]=useState<Redditivita>()
  const [bozza,scrivi]=useState<Campi>()
  const [scelta,scegli]=useState<Vista>()
  const [attesa,attendi]=useState(true)
  const [problema,avvisa]=useState('')
  const [esito,segnala]=useState('')
  const occupato=useRef(false)
  const riscontro=useRef<HTMLParagraphElement>(null)
  useEffect(()=>{
    let attivo=true
    leggiRedditivita(db,utente).then(q=>{if(attivo)mostra(q)})
      .catch(e=>{if(attivo)avvisa(errore(e))})
      .finally(()=>{if(attivo)attendi(false)})
    return ()=>{attivo=false}
  },[db,utente])
  useEffect(()=>{
    if(problema || esito)riscontro.current?.scrollIntoView?.({block:'nearest'})
  },[problema,esito])

  function modifica(campi?:Campi){
    scrivi(campi)
    modifiche.segnala(variati(quadro,campi))
    segnala('')
  }
  async function aggiorna(costi?:Costi){
    if(occupato.current || attesa)return
    if(!costi && !modifiche.abbandona())return
    if(costi && (!quadro || quadro.soloSimulazione))return
    occupato.current=true
    impegna(true)
    attendi(true)
    avvisa('')
    segnala('')
    let salvato=false
    try{
      if(costi && quadro){
        await salvaCosti(db,utente,quadro.versione,costi)
        salvato=true
      }
      const q=await leggiRedditivita(db,utente)
      modifica()
      mostra(q)
      segnala(salvato?'Parametri salvati e margini aggiornati.':'')
    }catch(e){
      if(salvato || e instanceof ErroreLicenza && ['negato','sessione'].includes(e.motivo)){
        modifica()
        mostra(undefined)
      }
      avvisa((salvato?'Parametri salvati. Aggiorna i dati. ':'')+errore(e))
    }finally{
      occupato.current=false
      impegna(false)
      attendi(false)
    }
  }

  const simulazione=(scelta??(quadro?.totali.ricavi?'registrati':'simulazione'))==='simulazione'
  const diversi=variati(quadro,bozza)
  const costi=bozza && diversi?converti(bozza):quadro?.parametri
  const valori=quadro && (diversi && costi?ricalcola(quadro,costi):quadro)
  return <section className={css.pannello} aria-label="Redditività" aria-busy={attesa}>
    <div className={base.riga}>
      <div>
        <h3>Redditività per impresa</h3>
        {quadro && <small>{mese.format(Date.parse(quadro.mese+'-01T12:00:00Z'))} · aggiornato al {data(quadro.al)}</small>}
      </div>
      <button className={base.link} type="button" disabled={attesa} onClick={()=>aggiorna()}>
        <RefreshCw size={15} aria-hidden/> {attesa?'Attendi…':'Aggiorna dati'}
      </button>
    </div>
    {problema && <p role="alert" ref={riscontro}>{problema}</p>}
    {esito && <p role="status" ref={riscontro}>{esito}</p>}
    {quadro && valori && <>
      <div role="group" aria-label="Origine dei dati" className={css.viste}>
        <button type="button" aria-pressed={simulazione} onClick={()=>scegli('simulazione')}>
          <Calculator size={16} aria-hidden/> Simulazione
        </button>
        <button type="button" aria-pressed={!simulazione} onClick={()=>scegli('registrati')}>
          <ChartNoAxesColumn size={16} aria-hidden/> Dati registrati
        </button>
      </div>
      <details className={css.parametri}>
        <summary>
          <SlidersHorizontal size={16} aria-hidden/>
          <b>Parametri di costo</b>
          <small>{diversi?'In anteprima':quadro.versione?'Salvati':'Valori iniziali'}</small>
          <ChevronDown size={17} aria-hidden/>
        </summary>
        <form className={base.form} onSubmit={e=>{e.preventDefault();if(costi && diversi && !quadro.soloSimulazione)void aggiorna(costi)}}>
          <small>Inserisci i costi della piattaforma per tutte le imprese. Usa la virgola o il punto, fino a sei decimali, senza separatori delle migliaia. I valori iniziali sono ipotesi modificabili.</small>
          {gruppi.map(g=><fieldset key={g.titolo} disabled={attesa}>
            <legend>{g.titolo}</legend>
            <div className={css.campi}>
              {g.voci.map(k=>{
                const v=bozza?.[k]??String(quadro.parametri[k]).replace('.',',')
                const invalido=leggi(k,v)===null
                return <label key={k}>{etichetteCosti[k]}
                  <input type="text" inputMode="decimal" autoComplete="off" maxLength={16} name={k} value={v}
                    aria-invalid={invalido} onChange={e=>modifica({...bozza??testi(quadro.parametri),[k]:e.target.value})}/>
                  {invalido && <small>{k==='cambio'?'Da 0,01 a 100':'Da 0 a 1.000.000'} · massimo 6 decimali</small>}
                </label>
              })}
            </div>
          </fieldset>)}
          <small>{quadro.soloSimulazione?'I valori restano in questa vista fino alla chiusura o all’aggiornamento.':'Il salvataggio aggiorna i conteggi del titolare su tutti i dispositivi. Le tariffe dei clienti restano invariate.'}</small>
          <div className={base.pulsanti}>
            {!quadro.soloSimulazione && <button type="submit" className={base.primario} disabled={attesa || !costi || !diversi}>
              <Save size={16} aria-hidden/> Salva parametri
            </button>}
            <button type="button" className={base.secondario} disabled={attesa || !bozza} onClick={()=>modifica()}>Annulla modifiche</button>
            <button type="button" className={base.link} disabled={attesa} onClick={()=>{
              modifica(chiavi.some(k=>costiIniziali[k]!==quadro.parametri[k])?testi(costiIniziali):undefined)
            }}>Ripristina valori iniziali</button>
          </div>
        </form>
      </details>
      {diversi && <p className={css.avviso}>{costi?quadro.soloSimulazione?'Costi modificati solo per questa prova.':'Anteprima con parametri non ancora salvati.':'Correggi i parametri evidenziati. I risultati usano gli ultimi valori confermati.'}</p>}
      <div hidden={!simulazione}>
        <SimulazioneRedditivita parametri={valori.parametri} piani={quadro.piani}/>
      </div>
      {!simulazione && <Registrati quadro={valori}/>}
    </>}
  </section>
}

function Registrati({quadro:q}:{quadro:Redditivita}){
  const [ricerca,cerca]=useState('')
  const [filtro,filtra]=useState('tutte')
  const t=q.totali
  const ai=!q.soloSimulazione
  const nomi=(i:ImpresaReddito)=>i.abbonamento?nomiPiano[i.abbonamento.codice]:''
  const visibili=q.imprese.filter(i=>{
    if(filtro==='ricavi' && !i.ricavi || filtro==='senza' && i.ricavi || filtro==='perdita' && i.margine>=0 || filtro==='ai' && !i.richieste)return false
    return (i.nome+' '+nomi(i)).toLocaleLowerCase('it-IT').includes(ricerca.trim().toLocaleLowerCase('it-IT'))
  }).sort((a,b)=>b.ricavi-a.ricavi || a.nome.localeCompare(b.nome,'it'))
  return <>
    <div className={css.totali} aria-label="Totali del mese">
      <div>Ricavi mensili<b>{cifra(t.ricavi)}</b></div>
      <div>Costi stimati<b>{cifra(t.costi)}</b></div>
      <div>Margine stimato<b data-segno={Math.sign(t.margine)}>{cifra(t.margine)}</b>
        {t.ricavi>0 && <small>{percentuale(t)} sui ricavi</small>}
      </div>
    </div>
    {ai ? <div className={base.nota}>
      <b>AI del mese · {numero.format(t.richieste)} {t.richieste===1?'richiesta':'richieste'} · {cifra(t.costoAI)} stimati</b>
      <div>Conteggio attivo dal {data(q.dal)}, anche durante le prove. Ogni risposta AI conta una volta.</div>
      <small>Gli account collegati in «Consumi» si sommano per impresa. Se usi lo stesso account per più prove, vedrai un solo totale. Le richieste senza account verificabile appaiono in «AI non attribuita».</small>
    </div> : <p className={css.avviso}>Misurazione AI per impresa non attiva. I costi AI dei dati registrati sono esclusi.</p>}
    {ai && t.incomplete>0 && <p className={css.avviso}>Misurazione AI parziale per {numero.format(t.incomplete)} richieste. Il margine potrebbe essere sovrastimato.</p>}
    <small>I costi sono stime calcolate con i parametri del budget commerciale. Puoi confrontarli con le fatture dei fornitori.</small>
    <small>IVA esclusa. I ricavi sommano i canoni attivi, con l’annuale diviso per 12, e i pacchetti accreditati nel mese. Gli incassi degli abbonamenti si verificano separatamente.</small>
    {t.ricavi===0 && <p className={base.nota}>Nessun ricavo da abbonamenti o pacchetti questo mese. Le licenze di prova e i piani in bozza non generano ricavi.</p>}
    {q.nonRipartiti>0 && <small>I costi totali includono {cifra(q.nonRipartiti)} non attribuiti alle singole imprese.</small>}
    <details className={css.riquadro}>
      <summary><b>Dettaglio dei totali</b><ChevronDown size={17} aria-hidden/></summary>
      <div className={css.dettaglio}>
        <Bilancio importi={t} ai={ai}/>
        {q.nonAttribuiti>0 && <small>File senza account associato · {quantita(q.nonAttribuiti)}</small>}
        {ai && <><h4>Consumi AI complessivi</h4><Consumi dati={t}/></>}
        <small>I costi fissi si dividono tra le imprese con canone positivo. Traffico e archivio oltre le soglie incluse si ripartiscono in base ai consumi. I dati dell’app sono stime e possono differire dalle fatture dei fornitori.</small>
      </div>
    </details>
    <h3>Imprese</h3>
    {!q.imprese.length?<p className={base.nota}>Nessuna impresa collegata. Puoi collegare gli account dalla sezione «Consumi».</p>:<>
      <div className={base.form+' '+css.filtri}>
        <label>Cerca impresa<input type="search" value={ricerca} placeholder="Nome o piano" onChange={e=>cerca(e.target.value)}/></label>
        <label>Mostra<select value={filtro} onChange={e=>filtra(e.target.value)}>
          <option value="tutte">Tutte ({q.imprese.length})</option>
          <option value="ricavi">Con ricavi</option>
          <option value="senza">Senza ricavi</option>
          <option value="perdita">In perdita</option>
          {ai && <option value="ai">Con utilizzo AI</option>}
        </select></label>
      </div>
      {visibili.length!==q.imprese.length && <small>{visibili.length?visibili.length+' su '+q.imprese.length+' imprese visibili. I totali comprendono tutte le imprese.':'Nessuna impresa corrisponde alla ricerca.'}</small>}
      {visibili.map(i=><Scheda key={i.chiave} impresa={i} ai={ai} tariffe={q.parametri}/>)}
    </>}
  </>
}

function Bilancio({importi:i,ai}:{importi:Redditivita['totali'],ai:boolean}){
  return <dl className={css.voci}>
    <div><dt>Canone mensile equivalente</dt><dd>{cifra(i.canone)}</dd></div>
    <div><dt>Pacchetti accreditati</dt><dd>{cifra(i.pacchetti)}</dd></div>
    <div className={css.somma}><dt>Ricavi</dt><dd>{cifra(i.ricavi)}</dd></div>
    <div><dt>Costi fissi</dt><dd>{cifra(i.fissi)}</dd></div>
    <div><dt>Traffico extra</dt><dd>{cifra(i.costoTraffico)}</dd></div>
    <div><dt>Archivio e database extra</dt><dd>{cifra(i.costoArchivio)}</dd></div>
    <div><dt>AI e trascrizioni</dt><dd>{ai?cifra(i.costoAI):'n.d.'}</dd></div>
    <div className={css.somma}><dt>Costi stimati</dt><dd>{cifra(i.costi)}</dd></div>
    <div className={css.somma} data-segno={Math.sign(i.margine)}><dt>Margine stimato</dt><dd>{cifra(i.margine)}</dd></div>
  </dl>
}

type ConsumoAI=ImpresaReddito['ai'][number]
function Consumi({dati:i}:{dati:ConsumoAI|Redditivita['totali']}){
  return <dl className={css.voci}>
    <div><dt>Richieste AI</dt><dd>{numero.format(i.richieste)}</dd></div>
    <div><dt>Token in ingresso</dt><dd>{numero.format(i.ingresso)}</dd></div>
    {i.cache>0 && <div><dt>Di cui in cache</dt><dd>{numero.format(i.cache)}</dd></div>}
    <div><dt>Token in uscita</dt><dd>{numero.format(i.uscita)}</dd></div>
    <div><dt>Minuti audio</dt><dd>{numero.format(i.secondi/60)}</dd></div>
    {i.web>0 && <div><dt>Ricerche web</dt><dd>{numero.format(i.web)}</dd></div>}
    {i.incomplete>0 && <div><dt>Richieste con dati parziali</dt><dd>{numero.format(i.incomplete)}</dd></div>}
  </dl>
}

function Scheda({impresa:i,ai,tariffe}:{impresa:ImpresaReddito,ai:boolean,tariffe:Costi}){
  const a=i.abbonamento
  const nome=a?nomiPiano[a.codice]+' · '+(a.scaduto?'Scaduto':a.periodicita):i.titolare?'Titolare':i.chiave==='non-attribuita'?'Da attribuire':'Senza piano'
  return <details className={css.riquadro}>
    <summary>
      <div className={css.impresa}>
        <div><strong>{i.nome}</strong><small>{nome}</small></div>
        <div><small>Ricavi</small><b>{cifra(i.ricavi)}</b></div>
        <div><small>Costi</small><b>{cifra(i.costi)}</b></div>
        <div data-segno={Math.sign(i.margine)}><small>Margine</small><b>{cifra(i.margine)}</b>
          {i.ricavi>0 && <small>{percentuale(i)}</small>}
        </div>
      </div>
      <ChevronDown size={17} aria-hidden/>
    </summary>
    <div className={css.dettaglio}>
      <small>{i.account} account · {i.ordini} {i.ordini===1?'pacchetto accreditato':'pacchetti accreditati'}
        {a && !a.scaduto && ' · '+cifra(a.centesimi/100)+(a.periodicita==='annuale'?' / anno':' / mese')}</small>
      <Bilancio importi={i} ai={ai}/>
      <h4>Spazio e traffico</h4>
      <dl className={css.voci}>
        <div><dt>File</dt><dd>{i.account?quantita(i.file):'n.d.'}</dd></div>
        <div><dt>Database</dt><dd>{i.account?quantita(i.dati):'n.d.'}</dd></div>
        <div><dt>Traffico del mese</dt><dd>{i.traffico===null?'n.d.':quantita(i.traffico)}</dd></div>
      </dl>
      {i.dal && <small>Traffico rilevato dal {data(i.dal)}.</small>}
      <h4>Consumi AI</h4>
      {ai?<><Consumi dati={i}/>
        {i.ai.map(m=><details key={m.modello} className={css.modello}>
          <summary><b>{m.modello}</b><span>{cifra(m.costo)}</span><ChevronDown size={15} aria-hidden/></summary>
          <Consumi dati={m}/>
        </details>)}
      </>:<small>Misurazione non attiva.</small>}
      {i.chiave!=='non-attribuita' && <details className={css.modello}>
        <summary><b>Simula altri consumi AI</b><ChevronDown size={15} aria-hidden/></summary>
        <div className={css.dettaglio}>
          <small>Per questa simulazione il costo ipotizzato sostituisce quello misurato.</small>
          <ProvaConsumoAI tariffe={tariffe} margine={i.margine+i.costoAI} nome={i.nome}/>
        </div>
      </details>}
    </div>
  </details>
}
