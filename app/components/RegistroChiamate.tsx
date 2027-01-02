'use client'

import {useEffect, useRef, useState} from 'react'
import ManutenzioniProgrammate from './ManutenzioniProgrammate'
import {useArchivioManutenzioni, useObiettivi} from '../hooks/usePreferenzeInterventi'
import {supabase} from '../../lib/supabaseClient'
import {InterventiChiamata, ModuloIntervento, RiepilogoChiamate, type BaseCliente} from './InterventiChiamata'
import {leggiBasiIntervento, salvaTariffaBase, salvaDirittoBase, type BasiIntervento} from '../engines/interventi/chiamate'
import {useChiamate, type Chiamate, type OpzioneRiga, type RichiestaRighe} from '../hooks/useChiamate'
import {anteprima, aperto, nuovoIntervento, prezzoMateriale, valoriIntervento, type Intervento, type Sorgente} from '../engines/interventi/chiamate'
import css from './InterventiChiamata.module.css'

const euro=(n:number)=>n.toLocaleString('it-IT',{style:'currency',currency:'EUR'})
const numero=(n:number)=>String(n).replace('.',',')
const leggi=(s:string)=>/^\d+([.,]\d+)?$/.test(s.trim())?Number(s.trim().replace(',','.')):NaN
const descrivi=(i:Intervento)=>[i.numero,i.cliente,i.giorno.split('-').reverse().join('/')].join(' · ')
type Base={registro:Chiamate; clienti:readonly string[]; addetti?:readonly string[]}

export function ChiamateHome(){
  const c=useChiamate()
  if(!c?.abilitato||c.errore.includes('titolare'))return null
  return <div style={{marginBlock:'1rem'}}>
    {c.errore ? <div role="alert">{c.errore} <button type="button" onClick={()=>void c.aggiorna()}>Ricarica interventi</button></div>
      :c.disponibile && <RiepilogoChiamate interventi={c.interventi} materiali={c.materiali} onApri={c.apri}/>}
  </div>
}

function ScegliRiga({registro:c,clienti,addetti,richiesta,base}:{richiesta:RichiestaRighe;base:BaseCliente}&Base) {
  const [indice,setIndice]=useState(0)
  const [invio,setInvio]=useState(false)
  const [destinazione,setDestinazione]=useState(c.preferito)
  const [nuovo,setNuovo]=useState<Intervento>()
  const [esito,setEsito]=useState<{testo:string; id:string}>()
  if(esito)return <div className={css.area}>
    <h2>Materiale trasferito</h2><p role="status" className={css.conferma}>{esito.testo}</p>
    <div className={css.azioni}>
      <button type="button" data-visual-action="primary" onClick={c.chiudi}>Torna alla fattura</button>
      <button type="button" onClick={()=>c.apri(esito.id)}>Apri intervento</button>
    </div>
  </div>
  const r=richiesta.righe[indice]
  const elenco=c.interventi.filter(aperto)
  const selezionato=elenco.find(i=>i.id===destinazione)
  return <>
    {nuovo && <ModuloIntervento base={base} voce={nuovo} clienti={clienti} addetti={addetti} materiali={[]} altreSchede={c.interventi}
    onChiudi={()=>setNuovo(undefined)} onSalva={async i=>{
      if(!aperto(i))throw Error('Per aggiungere materiali scegli un intervento da eseguire o da fatturare.')
      await c.salva(i);setDestinazione(i.id);setNuovo(undefined)
    }}/>}
    <div hidden={!!nuovo}><div className={css.area}>
    <h2>{r.origine==='personale'?'Trasferisci da spese personali':'Materiali per interventi su chiamata'}</h2>
    <fieldset disabled={invio} className={css.pannello}>
      {richiesta.righe.length>1&&<label>Riga da trasferire
        <select value={indice} onChange={e=>setIndice(Number(e.target.value))}>
          {richiesta.righe.map((x,j)=><option key={x.id} value={j}>{x.posizione ? 'Riga '+x.posizione+' · ' : ''}{x.descrizione} · {euro(x.totale)}</option>)}
        </select>
        <span className={css.nota}>Confermi una riga alla volta. Le altre restano invariate.</span>
      </label>}
      <label>Intervento di destinazione
        <select value={selezionato?.id??''} onChange={e=>setDestinazione(e.target.value)}>
          <option value="">{elenco.length?'Scegli un intervento':'Nessun intervento aperto'}</option>
          {elenco.map(i=><option key={i.id} value={i.id}>{descrivi(i)} · {i.descrizione.slice(0,65)}</option>)}
        </select>
      </label>
      <div className={css.azioni}><button type="button" onClick={()=>setNuovo(nuovoIntervento())}>+ Nuovo intervento</button>
        <small>Puoi aggiungere materiali prima della fatturazione.</small>
      </div>
    </fieldset>
    <Quota invio={invio} setInvio={setInvio} key={r.id} registro={c} opzione={r} destinazione={selezionato} fine={(testo,id)=>setEsito({testo,id})}/>
    </div></div>
  </>
}

function Quota({registro:c,opzione:o,destinazione:i,fine,invio,setInvio}:{invio:boolean;setInvio:(v:boolean)=>void;registro:Chiamate;opzione:OpzioneRiga;destinazione?:Intervento;fine:(testo:string,id:string)=>void}){
  const [fonte,setFonte]=useState<Sorgente>()
  const [errore,setErrore]=useState('')
  const [tentativo,riprova]=useState(0)
  const [linea,setLinea]=useState<number>()
  const [quantita,setQuantita]=useState(''), [ricarico,setRicarico]=useState('0')
  const [conferma,setConferma]=useState('')
  const [collegamento,setCollegamento]=useState<{intervento:string; revisione:number; scelta:string}>()
  const [chiave]=useState(()=>crypto.randomUUID())
  const iniziale=useRef<number|null>(null)
  const lock=useRef(false)
  const uso=c.impieghi.get(o.id)
  const utilizzata=uso?.usata??0
  useEffect(()=>{
    let attivo=true
    void (async()=>{
      try{
        const {data:r,error}=await supabase.from('fatture_fornitori_righe')
          .select('id,fattura_id,descrizione,numero_riga,quantita,unita_misura,totale_riga')
          .eq('fattura_id',o.fattura).eq('id',o.id).single()
        if(!attivo)return
        if(error||!r||r.id!==o.id||r.fattura_id!==o.fattura||Number(r.totale_riga)!==o.totale||!(Number(r.quantita)>0))
          throw Error('Riga cambiata o senza quantità valida. Riapri la fattura.')
        setLinea(r.numero_riga??o.posizione)
        setFonte({fattura_id:o.fattura,riga_id:o.id,personale:o.revisione,origine:o.origine,originale:Number(r.quantita),
          totale:o.totale,descrizione:r.descrizione||o.descrizione,unita:r.unita_misura||''})
        if(iniziale.current===null){
          iniziale.current=utilizzata
          setQuantita(numero(Number((Number(r.quantita)-utilizzata).toFixed(6))))
        }
      }catch(e){if(attivo)setErrore(e instanceof Error?e.message:'Riga non disponibile. Riapri la fattura.')}
    })()
    return ()=>{attivo=false}
  },[o,tentativo,utilizzata])
  const q=leggi(quantita), percento=leggi(ricarico)
  const p=fonte && anteprima(fonte,uso,q,percento)
  const scelta=i?.documenti.length
    ? collegamento?.intervento===i.id && collegamento.revisione===i.revisione ? collegamento.scelta : ''
    : 'aggiungi'
  const precedente=i?.documenti.find(d=>d.id===scelta)
  const daDecidere=scelta!=='aggiungi'&&!precedente
  const firma=i&&p&&!daDecidere?JSON.stringify([i.id,i.revisione,q,percento,p,scelta]):''
  const pronto=!!firma&&firma===conferma
  const personale=o.origine==='personale'
  async function invia(){
    if(!fonte||!p||!i||!pronto||lock.current)return
    lock.current=true;setInvio(true);setErrore('')
    try{
      await c.assegna(i,fonte,uso,q,percento,chiave,scelta)
      fine(fonte.descrizione+' · '+numero(q)+' '+fonte.unita+' su '+descrivi(i)+'. Costo '+euro(p.costo)+'. '+(personale?'Resta personale ':'Resta da destinare ')+euro(p.importoResiduo)+'.'+(precedente?' Sostituita la riga «'+precedente.descrizione+'».':''),i.id)
    }catch(e){
      setConferma('');setErrore(e instanceof Error?e.message:'Esito da verificare. Ricarica il registro.')
    }finally{lock.current=false;setInvio(false)}
  }
  return <div className={css.pannello} aria-busy={invio}>
    <h3>{linea?'Riga '+linea+' · ':''}{o.descrizione}</h3>
    {personale&&<p className={css.nota}>La parte non trasferita resterà nelle spese personali. Puoi annullare il trasferimento dalla scheda dell’intervento aperto.</p>}
    {!fonte&&!errore&&<p role="status">Verifica della riga in corso…</p>}
    {fonte&&<>
      <p>Disponibile <b>{numero(Number((fonte.originale-utilizzata).toFixed(6)))} {fonte.unita}</b> su {numero(fonte.originale)} · Totale riga {euro(fonte.totale)}</p>
      {i && i.documenti.length>0 && <>
        <label>Materiale già inserito da scontrino o fattura?
          <select value={scelta} disabled={invio} onChange={e=>{
            const valore=e.target.value
            setCollegamento({intervento:i.id,revisione:i.revisione,scelta:valore})
            const prima=i.documenti.find(d=>d.id===valore)
            setRicarico(numero(prima?.ricarico??0))
            setConferma('')
          }}>
            <option value="">Scegli per evitare un doppio addebito</option>
            {i.documenti.map(d=><option key={d.id} value={d.id}>Sostituisci · {d.riferimento} · Riga {d.riga} · {d.descrizione} · {numero(d.quantita)} {d.unita} · {euro(d.costo)}</option>)}
            <option value="aggiungi">Articolo diverso · Aggiungi al totale</option>
          </select>
        </label>
        {precedente && <p className={css.avviso}>La riga «{precedente.descrizione}» di {numero(precedente.quantita)} {precedente.unita} verrà sostituita per intero. Controlla quantità e ricarico. Annullando in seguito il trasferimento dovrai reinserire la riga se ti serve ancora.</p>}
      </>}
      <div className={css.campi}>
        <label>Quantità da trasferire<input inputMode="decimal" maxLength={18} disabled={invio} value={quantita} onChange={e=>{setQuantita(e.target.value);setConferma('')}}/></label>
        <label>Ricarico materiali (%)<input inputMode="decimal" maxLength={8} disabled={invio} value={ricarico} onChange={e=>{setRicarico(e.target.value);setConferma('')}}/></label>
      </div>
      {!p?<p role="alert">Controlla la quantità disponibile e il ricarico da 0 a 1.000% con massimo due decimali.</p>:<>
        <dl className={css.importi} aria-live="polite">
          <div><dt>Costo all’intervento</dt><dd>{euro(p.costo)}</dd></div>
          <div><dt>Materiale al cliente</dt><dd>{euro(p.prezzo)}</dd></div>
          <div><dt>{personale?'Resta personale':'Resta da destinare'}</dt><dd>{numero(p.residuo)} {fonte.unita} · {euro(p.importoResiduo)}</dd></div>
        </dl>
        {i&&!daDecidere&&<p className={css.avviso}>Nuovo prezzo calcolato per l’intervento {euro(valoriIntervento(i,c.materiali).proposto+p.prezzo-(precedente?prezzoMateriale(precedente):0))}.
          {i.prezzo!==null&&' Il prezzo concordato resta '+euro(i.prezzo)+'.'}</p>}
        <p className={css.nota}>Il costo usa il totale importato, in proporzione alla quantità. Il ricarico vale solo per il cliente. Nessuna modifica a XML, pagamenti o registri fiscali.</p>
        {pronto&&i&&<p role="status" className={css.conferma}>Confermi il passaggio {linea?'dalla riga '+linea+' ':''}di {numero(q)} {fonte.unita} a {descrivi(i)} per un costo di {euro(p.costo)}?</p>}
        <div className={css.azioni}>
          {pronto&&<button type="button" disabled={invio} onClick={()=>setConferma('')}>Indietro</button>}
          <button type="button" data-visual-action="primary" disabled={!i||daDecidere||!!c.errore||invio} onClick={()=>pronto?void invia():setConferma(firma)}>
            {invio?'Salvataggio…':pronto?'Conferma trasferimento':'Verifica trasferimento'}
          </button>
        </div>
      </>}
    </>}
    {errore&&<div role="alert">{errore} {!fonte&&<button type="button" onClick={()=>{setErrore('');riprova(v=>v+1)}}>Riprova</button>}</div>}
  </div>
}

// Una sola lettura aprendo il registro o il modulo, nessuna richiesta aggiuntiva in Home.
function RegistroManutenzioni({c}:{c:Chiamate}) {
  const archivio=useArchivioManutenzioni(c.utente)
  return <ManutenzioniProgrammate archivio={archivio} interventi={c.interventi} onIntervento={c.apriPiano}
    onAgenda={c.onAgendaManutenzione} daAgenda={c.manutenzioneDaAgenda}/>
}

export function RegistriChiamate({manutenzioni}:{manutenzioni:boolean}) {
  const c=useChiamate()
  if(!c?.abilitato) return null
  return <div className={css.area}>
    {c.errore && <p role="alert">{c.errore}</p>}
    {(!manutenzioni||c.errore) && <div className={css.azioni}>
      <button type="button" onClick={()=>void c.aggiorna()}>Aggiorna elenco</button>
    </div>}
    {!c.disponibile&&!c.errore&&<p role="status">Apertura registro…</p>}
    {c.disponibile && (manutenzioni ? <RegistroManutenzioni key={c.utente} c={c}/> :
      <InterventiChiamata interventi={c.interventi} materiali={c.materiali} onApriScheda={c.apri}/>)}
  </div>
}

function useBasiIntervento(c:Chiamate):BaseCliente {
  const obiettivi=useObiettivi(c.utente)
  const [valore,setValore]=useState<BasiIntervento>()
  const [errore,setErrore]=useState('')
  const [inCorso,setInCorso]=useState<'tariffa'|'diritto'>()
  const [tentativo,riprova]=useState(0)
  const blocco=useRef(false)
  useEffect(()=>{
    let attivo=true
    void leggiBasiIntervento(supabase).then(v=>{
      if(attivo){setValore(v);setErrore('')}
    }).catch(()=>{
      if(attivo)setErrore('Importi base non disponibili. Ricarica oppure indica tariffa e diritto di chiamata nella scheda, anche a zero.')
    })
    return ()=>{attivo=false}
  },[tentativo])
  async function salva(campo:'tariffa'|'diritto',importo:number|null){
    if(blocco.current||!valore||errore)throw Error('Importi base non disponibili.')
    blocco.current=true
    setInCorso(campo)
    try {
      const confermato=campo==='tariffa'
        ?await salvaTariffaBase(supabase,importo,valore.revisione)
        :await salvaDirittoBase(supabase,importo,valore.revisione_diritto)
      setValore({...valore,...confermato})
    } catch(e) {
      setErrore('Salvataggio non confermato. Ricarica gli importi base o indica tariffa e diritto di chiamata nella scheda, anche a zero.')
      throw e
    } finally {blocco.current=false;setInCorso(undefined)}
  }
  return {personale:c.personale,obiettivi,valore,errore,invio:!!inCorso||obiettivi.invio,inCorso,salva,ricarica:()=>{setErrore('');setValore(undefined);riprova(t=>t+1)}}
}

export function FinestraChiamate({registro:c,clienti,addetti=[],onFatture,onAgenda}:Base & {
  onFatture:()=>boolean; onAgenda:(i:Intervento)=>void
}) {
  const dialogo=useRef<HTMLDialogElement>(null)
  const base=useBasiIntervento(c)
  const nomi=Array.from(new Set([...addetti,...c.interventi.map(i=>i.addetto)].filter(Boolean))).sort((a,b)=>a.localeCompare(b,'it'))
  useEffect(()=>{
    const d=dialogo.current
    if(d&&!d.open)d.showModal()
    return ()=>d?.close()
  },[])
  function chiudi(){
    const d=dialogo.current
    if(!d||d.querySelector('[aria-busy="true"]'))return
    if(d.querySelector('[data-modifiche="true"]')&&!window.confirm('Chiudere e scartare le modifiche non salvate?'))return
    c.chiudi()
  }
  return <dialog aria-label="Interventi su chiamata" ref={dialogo} onCancel={e=>{e.preventDefault();chiudi()}}
    style={{margin:'auto',width:'min(980px,96vw)',maxWidth:'96vw',maxHeight:'92dvh',overflow:'auto',
      padding:'clamp(10px,2vw,24px)',border:'1px solid var(--ao-border)',borderRadius:'var(--ao-radius)',
      background:'var(--ao-surface)',color:'var(--ao-text)',boxShadow:'0 16px 70px #0005'}}>
    <div className={css.area}>
      <div className={css.testata}>
        <button type="button" onClick={()=>void c.aggiorna()}>Aggiorna elenco</button>
        <button type="button" onClick={chiudi} aria-label="Chiudi interventi">Chiudi ×</button>
      </div>
      {c.errore&&<p role="alert">{c.errore}</p>}
      {!c.disponibile&&!c.errore&&<p role="status">Apertura registro…</p>}
      {c.disponibile&&(typeof c.finestra==='object'
        ?<ScegliRiga registro={c} clienti={clienti} addetti={nomi} richiesta={c.finestra} base={base}/>
        :<InterventiChiamata interventi={c.interventi} materiali={c.materiali} clienti={clienti} addetti={nomi}
          base={base} apri={c.finestra} iniziale={c.iniziale} onSalva={c.salva} onAnnulla={c.annulla} onAgenda={onAgenda}
          onFatture={id=>{if(onFatture()){c.setPreferito(id);c.chiudi()}}}/>)}
    </div>
  </dialog>
}
