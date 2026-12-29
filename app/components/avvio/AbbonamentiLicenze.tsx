'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ArrowDownToLine, CalendarPlus, ChevronDown, HardDrive, Pencil, Save } from 'lucide-react'
import { codiciPiano, moduli, nomiPiano, type Abbonamento, type CodicePiano, type Modulo, type Periodicita, type Piano } from '../../../lib/abbonamenti'
import { modalitaTraffico, type ModalitaTraffico } from '../../../lib/quoteTraffico'
import { assegnaPiano, leggiCentesimi, rimuoviPiano, salvaPiano, type Impresa, type Quadro } from './clientConsumi'
import type { Persona } from './clientLicenze'
import { corrisponde } from './AnagraficaLicenze'
import { campoMB, leggiMB } from './indicatoriConsumi'
import base from './Avvio.module.css'
import css from './AbbonamentiLicenze.module.css'

type Azioni={
  db:SupabaseClient,utente:string,attesa:boolean,
  modifica:(azione:()=>Promise<void>,messaggio:string)=>void
}
type Regole={nomi:Record<ModalitaTraffico,string>,effetti:Record<ModalitaTraffico,string>}
export type ModifichePiano={segnala:(valore:boolean)=>void,abbandona:()=>boolean}
type Props=Azioni & Regole & {quadro:Quadro,persone:Persona[],modifiche:ModifichePiano}
const funzioni=Object.keys(moduli) as Modulo[]
const cadenze:Periodicita[]=['mensile','annuale']
const euro=new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'})
const data=new Intl.DateTimeFormat('it-IT',{dateStyle:'medium',timeZone:'UTC'})
const prezzo=(n:number)=>euro.format(n/100)
const importo=(n:number|null)=>n===null?'':(n/100).toFixed(2).replace('.',',')
const misura=(n:number|null)=>n===null?'senza limite':n%1e9===0?String(n/1e9)+' GB':campoMB(n)+' MB'
const elenco=(p:Piano|Abbonamento)=>p.moduli.map(m=>moduli[m]).join(', ') || 'Nessuna funzione opzionale'
const tariffa=(c:Periodicita,n:number)=>prezzo(n)+(c==='annuale'?' / anno':' / mese')
export const durataPiano=(a:Abbonamento)=>a.scaduto?
  'accesso sospeso dal '+data.format(Date.parse(a.scadenza)):'valido fino al '+data.format(Date.parse(a.scadenza)-86400000)

function leggiPrezzo(campo:FormDataEntryValue|null){
  const valore=String(campo??'').trim()
  if(!valore)return null
  return /^0+([,.]0{1,2})?$/.test(valore)?0:leggiCentesimi(valore)
}

export default function AbbonamentiLicenze({quadro,persone,nomi,effetti,modifiche,...azioni}:Props){
  const [codice,scegli]=useState<CodicePiano>()
  const [ricerca,cerca]=useState('')
  const [filtro,filtra]=useState('tutte')
  if(!quadro.piani)return <p role="alert">Il listino non è disponibile. Aggiorna i piani e riprova.</p>
  const piani=quadro.piani
  const attivi=piani.filter(p=>p.attivo)
  const selezionato=piani.find(p=>p.codice===codice)
  const rubrica=new Map(persone.map(p=>[p.id,p]))
  const imprese=quadro.imprese.filter(i=>i.abbonamento || (i.account.length && !i.account.some(a=>a.id===azioni.utente)))
  const scadute=imprese.filter(i=>i.abbonamento?.scaduto).length
  const visibili=imprese.filter(i=>{
    const a=i.abbonamento
    if(filtro!=='tutte' && filtro!==(!a?'libere':a.scaduto?'scadute':'attive'))return false
    return corrisponde(rubrica.get(i.persona??''),ricerca,[i.nome,...i.account.map(x=>x.email),a?nomiPiano[a.codice]:''].join(' '))
  }).sort((a,b)=>Number(!!b.abbonamento?.scaduto)-Number(!!a.abbonamento?.scaduto) || a.nome.localeCompare(b.nome,'it'))
  if(selezionato)return <Editor key={quadro.al} {...azioni} piano={selezionato} modifiche={modifiche}
    chiudi={()=>{modifiche.segnala(false);scegli(undefined)}}/>
  return <>
    <small>Configura il listino e assegna un piano a ciascuna impresa online. Gli incassi e i rinnovi sono manuali. Le licenze locali restano separate.</small>
    <div className={css.listino}>
      {codiciPiano.map(c=>{
        const p=piani.find(v=>v.codice===c)!
        return <article className={css.piano} key={c} aria-label={nomiPiano[c]}>
          <div className={css.testa}>
            <strong>{nomiPiano[c]}</strong>
            <b className={css.stato} data-attivo={p.attivo}>{p.attivo?'Attivo':'Bozza'}</b>
          </div>
          <div>
            {p.mensile===null && p.annuale===null && <small>Prezzi da impostare</small>}
            {p.mensile!==null && <strong>{tariffa('mensile',p.mensile)}</strong>}
            {p.annuale!==null && <strong>{tariffa('annuale',p.annuale)}</strong>}
          </div>
          <div className={css.quote}>
            <small><HardDrive size={14} aria-hidden/>Spazio {misura(p.spazio)}</small>
            <small><ArrowDownToLine size={14} aria-hidden/>Traffico {misura(p.traffico)}{p.traffico!==null?' al mese':''}</small>
            <small>{p.moduli.length} di {funzioni.length} funzionalità</small>
          </div>
          <button type="button" className={base.secondario} onClick={()=>scegli(c)} disabled={azioni.attesa}>
            <Pencil size={15} aria-hidden/>Configura {nomiPiano[c]}
          </button>
        </article>
      })}
    </div>
    <h3>Abbonamenti per impresa</h3>
    {!attivi.length && <small>Per assegnare un piano, apri «Configura», inserisci almeno un prezzo e rendilo disponibile.</small>}
    {!imprese.length?<p className={base.nota}>Nessun account online oltre al titolare. Puoi già preparare il listino. Collega gli account delle imprese in «Consumi».</p>:<>
      <div className={base.form+' '+css.filtri}>
        <label>Cerca impresa<input type="search" value={ricerca} placeholder="Impresa, email o piano" onChange={e=>cerca(e.target.value)} disabled={azioni.attesa}/></label>
        <label>Stato<select value={filtro} onChange={e=>filtra(e.target.value)} disabled={azioni.attesa}>
          <option value="tutte">Tutte ({imprese.length})</option>
          <option value="attive">Piano attivo</option>
          <option value="scadute">Scaduto ({scadute})</option>
          <option value="libere">Senza piano</option>
        </select></label>
      </div>
      {!visibili.length && <small>Nessuna corrispondenza. Prova a cambiare ricerca o filtro.</small>}
      {visibili.map(i=><ImpresaOnline key={i.chiave+'-'+i.versione} {...azioni} impresa={i} attivi={attivi} nomi={nomi} effetti={effetti}
        inAttesa={quadro.ordini.some(o=>o.chiave===i.chiave && o.stato==='attesa')}/>)}
    </>}
    <small>Le condizioni valgono per tutti gli account collegati all’impresa. Alla scadenza, l’accesso online ai dati si sospende fino al rinnovo. Il titolare resta esente.</small>
  </>
}

function Editor({piano:p,db,utente,attesa,modifica,modifiche,chiudi}:Azioni & {piano:Piano,modifiche:ModifichePiano,chiudi:()=>void}){
  const [attivo,attiva]=useState(p.attivo)
  const [incluse,seleziona]=useState(p.moduli)
  const [problema,avvisa]=useState('')
  const titolo=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{titolo.current?.focus()},[])
  const nome=nomiPiano[p.codice]
  function salva(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    const campi=new FormData(e.currentTarget)
    try{
      const mensile=leggiPrezzo(campi.get('mensile'))
      const annuale=leggiPrezzo(campi.get('annuale'))
      if(attivo && mensile===null && annuale===null)throw new Error('Per rendere disponibile il piano inserisci almeno un prezzo.')
      const spazio=leggiMB(String(campi.get('spazio')))
      const traffico=leggiMB(String(campi.get('traffico')))
      const nuovo={...p,attivo,mensile,annuale,spazio,traffico,moduli:funzioni.filter(m=>incluse.includes(m))}
      if(attivo===p.attivo && mensile===p.mensile && annuale===p.annuale && spazio===p.spazio && traffico===p.traffico &&
        nuovo.moduli.length===p.moduli.length && nuovo.moduli.every(m=>p.moduli.includes(m))){
        chiudi()
        return
      }
      avvisa('')
      const prezzi=[mensile!==null?tariffa('mensile',mensile):'',annuale!==null?tariffa('annuale',annuale):''].filter(Boolean).join(' · ')
      const domanda=attivo?'Rendere disponibile '+nome+' a '+prezzi+'?':'Ritirare '+nome+' dalle nuove assegnazioni?'
      if((attivo || p.attivo) && !window.confirm(domanda+' Gli abbonamenti già assegnati conservano le condizioni attuali.'))return
      modifica(async()=>{await salvaPiano(db,utente,nuovo);chiudi()},nome+(attivo?' disponibile per le imprese.':' salvato in bozza.'))
    }catch(err){avvisa(err instanceof Error?err.message:'Controlla i valori inseriti.')}
  }
  return <form className={base.form+' '+css.editor} onSubmit={salva} onChange={()=>modifiche.segnala(true)} autoComplete="off">
    <h3 tabIndex={-1} ref={titolo}>Configura {nome}</h3>
    <fieldset className={base.form} disabled={attesa}>
      <div className={base.campi}>
        <label>Prezzo mensile (€)<input name="mensile" inputMode="decimal" maxLength={14} defaultValue={importo(p.mensile)} placeholder="Non offerto"/></label>
        <label>Prezzo annuale (€)<input name="annuale" inputMode="decimal" maxLength={14} defaultValue={importo(p.annuale)} placeholder="Non offerto"/></label>
      </div>
      <small>Inserisci il totale per ciascun periodo. Lascia vuota la durata che non offri. Inserisci 0 per offrirla gratis.</small>
      <div className={base.campi}>
        <label>Spazio online (MB)<input name="spazio" inputMode="decimal" maxLength={20} defaultValue={campoMB(p.spazio)} placeholder="Senza limite"/></label>
        <label>Traffico mensile (MB)<input name="traffico" inputMode="decimal" maxLength={20} defaultValue={campoMB(p.traffico)} placeholder="Senza limite"/></label>
      </div>
      <small>1 GB = 1000 MB. Lascia vuoto per non impostare un limite. Lo spazio genera avvisi. Scegli come gestire il traffico quando assegni il piano.</small>
      <fieldset className={css.moduli}>
        <legend>Funzionalità incluse · {incluse.length} su {funzioni.length}</legend>
        <div>
          {funzioni.map(m=><label key={m}>
            <input type="checkbox" checked={incluse.includes(m)} onChange={e=>seleziona(e.target.checked?[...incluse,m]:incluse.filter(x=>x!==m))}/>
            {moduli[m]}
          </label>)}
        </div>
        <button type="button" className={base.link} onClick={()=>{modifiche.segnala(true);seleziona(incluse.length===funzioni.length?[]:funzioni)}}>
          {incluse.length===funzioni.length?'Deseleziona tutte':'Seleziona tutte'}
        </button>
        <small>Home, Cantieri e Sopralluoghi restano inclusi.</small>
      </fieldset>
      <div className={css.disponibile}>
        <label><input type="checkbox" checked={attivo} onChange={e=>attiva(e.target.checked)}/>Disponibile per nuove assegnazioni</label>
        <small>Le imprese già abbonate mantengono le condizioni concordate. Per applicare le modifiche a un’impresa, riassegna il piano.</small>
      </div>
      {problema && <p role="alert">{problema}</p>}
      <div className={base.pulsanti}>
        <button type="submit" className={base.primario}><Save size={16} aria-hidden/>{attivo?'Salva piano':'Salva bozza'}</button>
        <button type="button" className={base.secondario} onClick={()=>{if(modifiche.abbandona())chiudi()}}>Annulla</button>
      </div>
    </fieldset>
  </form>
}

type Cliente=Azioni & Regole & {impresa:Impresa,attivi:Piano[],inAttesa:boolean}
function ImpresaOnline({impresa:i,attivi,db,utente,attesa,modifica,nomi,effetti,inAttesa}:Cliente){
  const a=i.abbonamento
  const [codice,scegli]=useState<string>(a?.codice??'')
  const [durata,imposta]=useState<Periodicita>(a?.periodicita??'mensile')
  const [preferenza,regola]=useState(i.modalita)
  const p=attivi.find(x=>x.codice===codice)
  const periodo=p?.[durata]!=null?durata:p?.mensile!=null?'mensile':'annuale'
  const totale=p?.[periodo]
  const modo=p?.traffico==null?'avviso':preferenza
  const rinnovo=!!a && p?.codice===a.codice && p.versione===a.versione && periodo===a.periodicita
  const azione=rinnovo?'Rinnova':a?'Sostituisci piano':'Assegna piano'
  const effetto=rinnovo && !a.scaduto?'La durata si aggiunge al periodo già pagato.':
    a && !a.scaduto?'Il nuovo piano parte oggi. Sostituisce subito il precedente e i giorni residui non si sommano.':'Il piano parte oggi.'
  const limite=p?.traffico==null?null:p.traffico+i.extra
  const avviso=limite!==null && modo!=='avviso' && (i.traffico??0)>=limite
  const incompatibile=limite===null && (i.extra>0 || inAttesa)
  function assegna(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(!p || totale==null || incompatibile)return
    const messaggio=(rinnovo?'Rinnovare':'Assegnare')+' '+nomiPiano[p.codice]+' per '+i.nome+' a '+tariffa(periodo,totale)+'? '+
      effetto+' Spazio '+misura(p.spazio)+'. Traffico mensile '+misura(p.traffico)+'. '+nomi[modo]+'. '+
      (avviso?'Il limite è già raggiunto. '+effetti[modo]+' ':'')+'Nessun addebito automatico.'
    if(window.confirm(messaggio))modifica(()=>assegnaPiano(db,utente,i,p,periodo,modo,rinnovo),
      nomiPiano[p.codice]+(rinnovo?' rinnovato per ':' assegnato a ')+i.nome+'.')
  }
  function rimuovi(){
    if(a && window.confirm('Rimuovere '+nomiPiano[a.codice]+' da '+i.nome+'? L’impresa tornerà subito alle funzionalità e ai limiti precedenti al primo abbonamento.'))
      modifica(()=>rimuoviPiano(db,utente,i),'Ripristinate le condizioni precedenti per '+i.nome+'.')
  }
  return <details className={css.impresa}>
    <summary>
      <div>
        <strong>{i.nome}</strong>
        <small>{a?nomiPiano[a.codice]+' · '+tariffa(a.periodicita,a.centesimi)+' · '+durataPiano(a):'Senza piano'}</small>
      </div>
      <b className={css.apri}>{a?'Gestisci':'Assegna'}<ChevronDown size={16} aria-hidden/></b>
    </summary>
    <div className={css.corpo}>
      <small>Account online · {i.account.map(c=>c.email||c.id).join(', ')}</small>
      {a && <div>
        <b>{nomiPiano[a.codice]} dal {data.format(Date.parse(a.dal))}</b>
        <small>Spazio {misura(a.spazio)} · Traffico mensile {misura(a.traffico)} · {nomi[i.modalita]}</small>
        <small>{elenco(a)}</small>
        {a.scaduto && <small className={css.critico}>Accesso online sospeso. Rinnova o seleziona un piano disponibile.</small>}
      </div>}
      {attivi.length>0 && !!i.account.length && <form className={base.form} onSubmit={assegna}>
        <fieldset className={base.form} disabled={attesa}>
          <div className={base.campi}>
            <label>Piano<select required value={p?.codice??''} onChange={e=>scegli(e.target.value)}>
              <option value="">Scegli un piano</option>
              {attivi.map(v=><option key={v.codice} value={v.codice}>{nomiPiano[v.codice]}</option>)}
            </select></label>
            {p && <label>Durata<select value={periodo} onChange={e=>imposta(e.target.value==='annuale'?'annuale':'mensile')}>
              {cadenze.map(c=>p[c]!==null && <option key={c} value={c}>{c==='annuale'?'12 mesi':'1 mese'} · {prezzo(p[c])}</option>)}
            </select></label>}
          </div>
          {p && totale!=null && <>
            <div className={css.sintesi}>
              <strong>{nomiPiano[p.codice]} · {tariffa(periodo,totale)}</strong>
              <small>Spazio {misura(p.spazio)} · Traffico mensile {misura(p.traffico)}</small>
              {i.extra>0 && <small>Traffico aggiuntivo questo mese · {misura(i.extra)}</small>}
              <small>{elenco(p)}</small>
            </div>
            {p.traffico!==null && <label>Al limite del traffico
              <select value={modo} onChange={e=>regola(modalitaTraffico.find(m=>m===e.target.value)??'avviso')}>
                {modalitaTraffico.map(m=><option value={m} key={m}>{nomi[m]}</option>)}
              </select>
            </label>}
            {p.traffico!==null && <small className={avviso?css.critico:undefined}>{avviso?'Limite già raggiunto. ':''}{effetti[modo]}</small>}
            {incompatibile?<small className={css.critico}>Per passare al traffico illimitato occorre prima chiudere gli ordini in attesa o attendere la scadenza degli extra.</small>:<>
              <small>{effetto} {totale>0?'Verifica l’incasso esterno prima di confermare.':'Il periodo selezionato è gratuito.'}</small>
              <button type="submit" className={base.primario}><CalendarPlus size={16} aria-hidden/>{azione}</button>
            </>}
          </>}
        </fieldset>
      </form>}
      {a && <button type="button" className={base.secondario+' '+css.rimuovi} disabled={attesa} onClick={rimuovi}>Rimuovi piano</button>}
    </div>
  </details>
}
