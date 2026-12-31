'use client'

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ChevronRight, CirclePlay, MousePointerClick, Route, ScanSearch, X } from 'lucide-react'
import Esercitazione from './Esercitazione'
import Spiegami from './Spiegami'
import SullaPagina from './SullaPagina'
import MostraPagina from './MostraPagina'
import type { Area, Richiesta } from './PulsanteGuida'
import { aiuti, ambitoAttivo, areaAmbito, percorsoMenu, prefissi, sezioni } from './percorsi'
import VideoGuida from './VideoGuida'
import './guida.css'

type Modalita = 'menu' | 'video' | 'esplora' | 'spiega' | 'scegli' | 'prova' | 'mostra' | 'pagina' | 'diretta'
const istruzioni = 'Passa il mouse o tieni premuto per leggere. Puoi cambiare pagina. Clic e tocchi brevi eseguono azioni reali, anche i salvataggi.'

type Props = Richiesta & { chiudi: () => void }

function Elenco({area}:{area:Area}) {
  const elenco=Object.entries(aiuti).filter(([k])=>k.startsWith(prefissi[area]))
    .sort((a,b)=>a[1][0].localeCompare(b[1][0],'it'))
  const [scelta,cambia]=useState(elenco[0][0])
  return <div className="g-elenco">
    <label>Comandi di {sezioni[area][0]}
      <select value={scelta} onChange={e=>cambia(e.target.value)}>
        {elenco.map(([k,[titolo]])=><option key={k} value={k}>{titolo}</option>)}
      </select>
    </label>
    <p role="status">{aiuti[scelta][1]}</p>
    <small>Per indicare un elemento sullo schermo apri «{percorsoMenu(area)}» dal menu principale e scegli di nuovo «Spiegami».</small>
  </div>
}

function Opzione({icona,nome,testo,apri}:{icona:ReactNode;nome:string;testo:string;apri:()=>void}) {
  return <button type="button" className="g-opzione" onClick={apri}>
    <span>{icona}</span><span><b>{nome}</b><small>{testo}</small></span><ChevronRight size={18} aria-hidden="true"/>
  </button>
}

function Pannello({area,contesto,origine,chiudi}:Props){
  const [modo,apri]=useState<Modalita>('menu')
  const dialogo=useRef<HTMLDialogElement>(null)
  const [ambito]=useState(()=>origine.closest<HTMLElement>('[data-guida-scope]') ?? ambitoAttivo())
  const [home]=useState(()=>document.querySelector<HTMLElement>('[data-guida-contesto="home"]:not([hidden])'))
  const corrente=areaAmbito(ambito)||area
  const inizio=!corrente || !ambito
  const [esplora,impostaEsplora]=useState(inizio)
  const [sezione,cambia]=useState<Area>(corrente??'agenda')
  const qui=corrente===sezione && ambito?.isConnected ? ambito : null
  const piano=sezione==='pos'||sezione==='pimus'
  // Senza una scheda caricata c'è solo il selettore del cantiere. La
  // dimostrazione completa può partire subito con il cantiere di esempio.
  const soloEsempio=piano && qui && !qui.querySelector('[data-guida="po-fonti"],[data-guida="pi-fonti"]')
  const superficie=esplora ? home : qui
  const diretta=modo==='diretta' && superficie
  const inFinestra=modo!=='pagina' && modo!=='esplora'
  const esempio=modo==='mostra'||modo==='prova'
  const torna=()=>apri('menu')
  useLayoutEffect(()=>{
    if(!inFinestra)return
    const d=dialogo.current!
    if(!d.open)d.showModal()
    // Il primo Esc chiude la guida, lasciando intatte le finestre sottostanti.
    const esci=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&!e.isComposing){
        e.stopPropagation()
        e.preventDefault()
        chiudi()
      }
    }
    window.addEventListener('keydown',esci,true)
    return ()=>{
      window.removeEventListener('keydown',esci,true)
      if(d.open)d.close()
    }
  },[inFinestra,chiudi])
  useLayoutEffect(()=>{
    const d=dialogo.current
    if(!d)return
    d.scrollTop=0
    d.querySelector<HTMLElement>('.g-testa button,.gm-pausa,.gm-comandi button:enabled')?.focus({preventScroll:true})
  },[modo])
  if(modo==='esplora')return <Spiegami fine={chiudi} />
  if(modo==='pagina' && ambito)return <SullaPagina partenza={ambito} fine={chiudi} />
  const titolo=modo==='video'?'Video pratici':esempio?sezioni[sezione][1]:modo==='scegli'?'Come vuoi procedere?':
    modo==='spiega'?'Spiegami':contesto?'Guida della scheda':'Guida ARTECNA'
  return <dialog ref={dialogo} className={diretta?'g-dialogo gm-dialogo':modo==='video'?'g-dialogo gv-dialogo':'g-dialogo'}
    aria-label={diretta?'Mostrami sulla pagina reale':titolo} onCancel={e=>{e.preventDefault();e.stopPropagation();chiudi()}}
    onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
    {diretta ? <MostraPagina ambito={diretta} chiudi={chiudi} esempio={qui?()=>apri('mostra'):undefined}/> : <>
      <div className="g-testa">
        {modo!=='menu' && <button type="button" aria-label="Torna alla guida" onClick={torna}><ArrowLeft size={19}/></button>}
        <h2>{titolo}</h2>
        <button type="button" aria-label="Chiudi guida" onClick={chiudi}><X size={20}/></button>
      </div>
      {modo==='video' && <VideoGuida/>}
      {modo==='menu' && <>
        <button type="button" className="gv-apri" onClick={()=>apri('video')}>
          <CirclePlay size={22} aria-hidden="true"/><b>Video pratici</b>
          <span>Incassi, fatture e Agenda</span><ChevronRight size={17} aria-hidden="true"/>
        </button>
        {esplora && <div className="g-scelte">
          <Opzione icona={<ScanSearch/>} nome="Spiegami" apri={()=>apri('esplora')} testo={istruzioni}/>
          {home && <Opzione icona={<CirclePlay/>} nome="Mostrami" apri={()=>apri('diretta')}
            testo="Segui il cursore sulla Home senza cambiare impostazioni o dati."/>}
        </div>}
        {esplora && <h3>Guide per sezione</h3>}
        {inizio && !esplora && <button type="button" className="g-ritorno" onClick={()=>impostaEsplora(true)}>
          <ArrowLeft size={16}/> Torna alla guida della pagina</button>}
        <div className="g-aree" role="group" aria-label="Sezione della guida">
          {(Object.keys(sezioni) as Area[]).map(k=><button type="button" key={k} aria-pressed={!esplora && sezione===k}
            onClick={()=>{impostaEsplora(false);cambia(k)}}>{sezioni[k][0]}</button>)}
        </div>
        {esplora ? <p className="g-nota">Scegli una sezione per consultare i comandi, esercitarti con «Guidami» o seguire una dimostrazione con «Mostrami».</p> : <>
        <h3>{sezioni[sezione][1]}</h3>
        <div className="g-scelte">
          <Opzione icona={<ScanSearch/>} nome="Spiegami" apri={()=>apri(qui?'esplora':'spiega')}
            testo={qui?istruzioni:'Consulta l’elenco dei comandi della sezione.'}/>
          <Opzione icona={<Route/>} nome="Guidami" apri={()=>apri(qui?'scegli':'prova')}
            testo={qui?'Compila i campi della pagina con i suggerimenti della guida o esercitati con un esempio.':'Esercitati passo per passo con dati di esempio.'}/>
          <Opzione icona={<CirclePlay/>} nome="Mostrami" apri={()=>apri(qui && !soloEsempio?'diretta':'mostra')}
            testo={soloEsempio?'Guarda l’esempio completo. Per seguire il cursore sulla tua scheda, seleziona prima il cantiere.':
              qui && piano?'Segui il cursore sulla scheda aperta o scegli «Esempio completo». Nessun salvataggio o invio all’AI.':
              qui?'Segui il cursore sulla pagina aperta. I campi mostrano dati di esempio senza modifiche né salvataggi.':'Segui il cursore in una dimostrazione con dati di esempio.'}/>
        </div>
        {!qui&&<p className="g-nota">Per il supporto sui comandi reali apri «{percorsoMenu(sezione)}» e premi «? Guida».</p>}
        </>}
      </>}
      {modo==='scegli' && <div className="g-scelte">
        <Opzione icona={<Route/>} nome="Con dati di esempio" testo="Prova i passaggi in sicurezza. Nessun dato aziendale viene modificato." apri={()=>apri('prova')}/>
        {qui && <Opzione icona={<MousePointerClick/>} nome="Sulla pagina reale"
          testo="Compila un campo e la guida ti suggerisce il passo successivo. Il cursore resta dove scrivi. I salvataggi sono reali." apri={()=>apri('pagina')}/>}
      </div>}
      {modo==='spiega'&&!qui&&<Elenco area={sezione}/>}
      {esempio&&<Esercitazione area={sezione} automatico={modo==='mostra'} onFine={torna}/>}
    </>}
  </dialog>
}

export default function Guida(props:Props){
  return <Pannello key={props.contesto??props.area??'menu'} {...props} />
}
