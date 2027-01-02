'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { BellRing, ChevronDown } from 'lucide-react'
import {
  adessoRoma, controlla, dataOra, iniziale, limiteSuggerito, parametri, primaDi, ripetizioni, sposta,
  type CategoriaPromemoria, type Promemoria, type SceltaAvviso,
} from '../engines/interventi/promemoria'
import css from './PromemoriaRegistro.module.css'

type Props = {tipo: CategoriaPromemoria; id: string; appuntamento?: string; scadenza?: string}
type Azione = 'leggi' | 'salva' | 'ferma'
const orari = Array.from({length:96}, (_,i) =>
  String(Math.floor(i/4)).padStart(2,'0') + ':' + String((i%4)*15).padStart(2,'0'))

function Quando({nome,valore,cambia}:{nome:string;valore:string;cambia:(s:string)=>void}) {
  const ora = valore.slice(11) || '08:00'
  return <div className={css.quando}>
    <label>{nome}<input type="date" value={valore.slice(0,10)}
      onChange={e=>cambia(e.target.value ? e.target.value+'T'+ora : '')} /></label>
    <label>Ora<select aria-label={nome+' · Ora'} value={ora} disabled={!valore}
      onChange={e=>cambia(valore.slice(0,10)+'T'+e.target.value)}>
      {orari.map(t=><option key={t}>{t}</option>)}
    </select></label>
  </div>
}

const motivi:Record<string,string> = {
  dati:'Controlla date e orari. Durante il cambio all’ora legale alcune ore non esistono.',
  conflitto:'La scheda o il promemoria sono cambiati. Rileggi prima di salvare.',
  negato:'Promemoria non disponibile per questa scheda o per questo account.',
}
const rete='Operazione non confermata. Controlla la connessione e rileggi il promemoria.'

// Condiviso tra registro e Agenda. Nessun caricamento per ogni riga di una lista.
export default function PromemoriaRegistro(props:Props) {
  return <Pannello key={props.tipo+':'+props.id+':'+(props.scadenza || '')} {...props} />
}
function Pannello({tipo,id,appuntamento,scadenza}:Props) {
  const pannello=useId()
  const [aperto,apri]=useState(false)
  const [dati,imposta]=useState<Promemoria>()
  const [bozza,scegli]=useState<SceltaAvviso>()
  const [attesa,attendi]=useState(false)
  const [errore,avvisa]=useState('')
  const [esito,informa]=useState('')
  const [ora,aggiornaOra]=useState('')
  useEffect(()=>{
    if (!aperto) return
    const aggiorna=()=>aggiornaOra(adessoRoma())
    const timer=setInterval(aggiorna,30_000)
    window.addEventListener('focus',aggiorna)
    return ()=>{clearInterval(timer);window.removeEventListener('focus',aggiorna)}
  },[aperto])
  const modificato=!!dati && !!bozza && (bozza.modo!==dati.modo || (bozza.modo==='personalizzato' &&
    (bozza.da!==dati.da || bozza.ogni!==dati.ogni || (bozza.ogni>0 && bozza.fino!==dati.fino))))
  const blocco=useRef(false)
  const manutenzione=tipo==='manutenzioni'
  const categoria=manutenzione?'Manutenzioni in scadenza':'Interventi da eseguire'
  const problema=dati && bozza ? controlla(bozza,dati.giorno) : ''

  async function esegui(azione:Azione) {
    if (blocco.current || (azione!=='leggi' && (!dati || !bozza || !dati.attivo))) return
    if (azione==='salva' && problema) return
    blocco.current=true
    attendi(true)
    avvisa('')
    informa('')
    try {
      const {supabase}=await import('../../lib/supabaseClient')
      const {data,error}=await supabase.rpc('promemoria_registro_v1',{
        p_tipo:tipo,p_id:id,p_azione:azione,
        ...(azione!=='leggi' && dati ? {p_revisione:dati.revisione,p_giorno:dati.giorno} : {}),
        ...(azione==='salva' && bozza ? parametri(bozza) : {}),
      })
      if (error || data?.ok!==true) {
        avvisa(motivi[data?.errore] || rete)
        return
      }
      const risultato:Promemoria=data
      if (manutenzione && appuntamento && risultato.giorno!==scadenza) {
        imposta(undefined)
        scegli(undefined)
        avvisa('La scadenza nel registro è cambiata. Usa «Apri manutenzione» per gestire gli avvisi della scadenza attuale.')
        return
      }
      imposta(risultato)
      scegli(iniziale(risultato,appuntamento))
      if (azione!=='leggi') {
        informa(azione==='ferma' ? 'Presa visione registrata. Richiami fermati per questa scadenza.' : 'Promemoria salvato.')
        window.dispatchEvent(new Event('artecna:scadenze-registri'))
      }
    } catch { avvisa(rete) }
    finally {blocco.current=false; attendi(false)}
  }

  function cambia(s:SceltaAvviso) {
    if (!bozza) return
    if (s.ogni===0) s.fino=''
    else if ((s.da!==bozza.da || s.ogni!==bozza.ogni) && (!s.fino || s.fino===limiteSuggerito(bozza.da,bozza.ogni)))
      s.fino=limiteSuggerito(s.da,s.ogni)
    scegli(s)
    informa('')
  }

  const proposta=appuntamento && primaDi(appuntamento,30)
  const standard=dati && sposta(dati.giorno+'T08:00',-dati.anticipo*1440)
  const personalizzato=bozza?.modo==='personalizzato'
  const puoFermare=!!dati && !modificato && !dati.fermato && dati.modo!=='spento' && (dati.da || standard || '')<=ora
  const titolo=modificato ? 'Modifiche da salvare' : dati?.fermato ? 'Presa visione' :
    dati?.modo==='spento' ? 'Disattivato' : dati?.da ? dataOra(dati.da) : ''
  return <section className={css.scheda} aria-label="Promemoria personale"
    onKeyDown={e=>{if(e.key==='Enter' && e.target instanceof HTMLInputElement)e.preventDefault()}}>
    <button className={css.testa} type="button" aria-expanded={aperto} aria-controls={pannello}
      onClick={()=>{
        apri(!aperto)
        aggiornaOra(adessoRoma())
        if (!aperto && !modificato) void esegui('leggi')
      }}>
      <BellRing size={19} aria-hidden="true" />
      <span>Avviso da · Ripeti{titolo && <small>{titolo}</small>}</span>
      <ChevronDown size={18} aria-hidden="true" />
    </button>
    <div id={pannello} hidden={!aperto}>
      {aperto && <div className={css.corpo}>
        {attesa && <p role="status">Attendi…</p>}
        {errore && <p role="alert">{errore} <button type="button" disabled={attesa}
          onClick={()=>void esegui('leggi')}>Rileggi</button></p>}
        {dati && !dati.attivo && <p>Questa scheda non genera avvisi nello stato attuale.</p>}
        {dati?.attivo && bozza && <fieldset className={css.campi} disabled={attesa}>
          <legend>Promemoria personale</legend>
          <p>Solo sui tuoi dispositivi con «{categoria}» attivo. Nessun messaggio al cliente.</p>
          {appuntamento && <p>Questo promemoria si salva separatamente dall’appuntamento e segue {manutenzione?'la scadenza della manutenzione':'la data dell’intervento'} nel registro ({dati.giorno.split('-').reverse().join('/')}).</p>}
          {dati.fermato && <p>Hai già preso visione di questa scadenza. Puoi riattivare il promemoria.</p>}
          <div className={css.modi} role="group" aria-label="Tipo di avviso">
            {([['standard','Automatico'],['personalizzato','Personalizza'],['spento','Nessuno']] as const).map(([modo,nome])=>
              <button type="button" key={modo} aria-pressed={bozza.modo===modo}
                onClick={()=>cambia({...bozza,modo})}>{nome}</button>)}
          </div>
          {bozza.modo==='standard' && standard && <p>Una volta, dal {dataOra(standard)}{manutenzione?' secondo l’anticipo della scheda':''}.</p>}
          {personalizzato && <>
            <Quando nome="Avviso da" valore={bozza.da} cambia={da=>cambia({...bozza,da})} />
            <div className={css.rapidi}>
              {proposta && <button type="button" onClick={()=>cambia({...bozza,da:proposta})}>
                30 min prima · {proposta.slice(11)}
              </button>}
              <button type="button" onClick={()=>cambia({...bozza,da:sposta(dati.giorno+'T08:00',-1440)})}>
                Giorno prima alle 08:00
              </button>
              <button type="button" onClick={()=>cambia({...bozza,da:dati.giorno+'T08:00'})}>Giorno stesso alle 08:00</button>
            </div>
            <label>Ripeti ogni
              <select value={bozza.ogni} onChange={e=>cambia({...bozza,ogni:Number(e.target.value)})}>
                {ripetizioni.map(([n,nome])=><option key={n} value={n}>{nome}</option>)}
                {!ripetizioni.some(([n])=>n===bozza.ogni) && <option value={bozza.ogni}>Ogni {bozza.ogni} minuti</option>}
              </select>
            </label>
            {!!bozza.ogni && <>
              <Quando nome="Fino al" valore={bozza.fino} cambia={fino=>cambia({...bozza,fino})} />
              {!problema && <p>Prima ripetizione il {dataOra(sposta(bozza.da,bozza.ogni))}. Puoi fermare i richiami con «Presa visione».</p>}
            </>}
            <p>Ora italiana. Invio al primo controllo utile, circa ogni 15 minuti. Se cambia la data nel registro, anche gli avvisi si spostano dello stesso numero di giorni.</p>
            {!problema && bozza.da<ora && modificato && <p className={css.attenzione}>L’inizio è già passato. Al prossimo controllo può partire un solo avviso di recupero.</p>}
            {problema && <p role="alert">{problema}</p>}
          </>}
          {bozza.modo==='spento' && <p>Disattiva gli avvisi personali per questa scheda anche alle prossime scadenze.</p>}
          {modificato && <p>Conferma con «Salva promemoria» per applicare le modifiche.</p>}
          {esito && <p role="status" className={css.conferma}>{esito}</p>}
          <div className={css.azioni}>
            <button type="button" data-visual-action="primary" disabled={!!problema || !!errore || (!modificato && !dati.fermato)}
              onClick={()=>void esegui('salva')}>{dati.fermato && !modificato ? 'Riattiva promemoria' : 'Salva promemoria'}</button>
            {modificato ? <button type="button" onClick={()=>{
              scegli(iniziale(dati,appuntamento)); informa('')
            }}>Scarta modifiche al promemoria</button> :
              puoFermare &&
                <button type="button" disabled={!!errore} onClick={()=>void esegui('ferma')}>Presa visione</button>}
          </div>
          {puoFermare &&
            <p>«Presa visione» ferma gli avvisi per questa scadenza su tutti i tuoi dispositivi. Lo stato del lavoro resta invariato.</p>}
        </fieldset>}
      </div>}
    </div>
  </section>
}
