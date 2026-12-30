'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X, ArrowDownToLine, ArrowUpToLine } from 'lucide-react'
import { mantieniBozzaSal } from './PulsanteGuida'
import { aiuti, ambitoAttivo, mostra, tappe } from './percorsi'
import { ascoltaCompilazione, ritrova, seguente } from './compilazione'

type Vista = {
  ambito: HTMLElement
  nodi: HTMLElement[]
  indice: number
  origine?: HTMLElement
  passo?: 'campo' | 'prossimo'
}
type Props = { partenza: HTMLElement; fine: () => void }

// L'utente mantiene il controllo dei campi e delle azioni. La guida cambia
// finestra solo dopo che l'app ha aperto il relativo editor.
export default function SullaPagina({ partenza, fine }: Props) {
  const [vista, imposta] = useState<Vista>(()=>({ambito:partenza,nodi:tappe(partenza),indice:0}))
  const [alto, sposta] = useState(false)
  const {ambito, nodi, indice, origine, passo} = vista
  const attivo = nodi[indice]
  const pannello = useRef<HTMLElement>(null)
  const contenitore = ambito.closest('dialog[open]') ?? document.body
  const testo = attivo && aiuti[attivo.dataset.guida!]

  useLayoutEffect(()=>{
    // Appartenenza al dialogo nativo di Attività per non ereditarne l'inert.
    const scheda = pannello.current!
    if (scheda.isConnected) scheda.showPopover?.()
    return () => { if (scheda.isConnected) scheda.hidePopover?.() }
  },[contenitore])

  useLayoutEffect(()=>{
    if (!attivo) return
    attivo.setAttribute('data-guida-attivo',passo==='prossimo'?'prossimo':'')
    return ()=>attivo.removeAttribute('data-guida-attivo')
  },[attivo,passo])

  useLayoutEffect(()=>{
    if (!attivo) return
    // Solo la navigazione esplicita centra il comando. Durante la compilazione
    // si sposta il pannello, lasciando fermi pagina, selezione e tastiera.
    if (!passo) mostra(attivo)
    const schermo = window.visualViewport
    const scheda = pannello.current!
    function posiziona() {
      const top = schermo?.offsetTop ?? 0
      const h = schermo?.height ?? window.innerHeight
      scheda.style.setProperty('--g-top',top+'px')
      scheda.style.setProperty('--g-bottom',Math.max(0,window.innerHeight-top-h)+'px')
      scheda.style.setProperty('--g-max',Math.round(h*.46)+'px')
      const b = (passo && origine || attivo).getBoundingClientRect()
      const bordo = scheda.offsetHeight+22
      const basso = top+h-b.bottom
      const alto = b.top-top
      if (basso < bordo) sposta(alto>basso)
      else if (alto < bordo || !passo) sposta(false)
    }
    const cambia = requestAnimationFrame(posiziona)
    schermo?.addEventListener('resize',posiziona)
    schermo?.addEventListener('scroll',posiziona)
    return ()=>{
      cancelAnimationFrame(cambia)
      schermo?.removeEventListener('resize',posiziona)
      schermo?.removeEventListener('scroll',posiziona)
    }
  },[attivo,origine,passo,contenitore])

  useLayoutEffect(()=>ascoltaCompilazione((partenza,avanti)=>{
    imposta(prima=>{
      const nodo=ritrova(prima.ambito,partenza)
      if (!nodo) return prima
      if (!avanti && prima.origine===nodo && prima.passo==='campo') return prima
      const nodi = tappe(prima.ambito,nodo)
      const qui = nodi.indexOf(nodo)
      if (qui<0) return prima
      const indice = avanti ? seguente(nodi,qui) : qui
      return {ambito:prima.ambito,nodi,indice,origine:nodo,passo:indice===qui?'campo':'prossimo'}
    })
  }),[])

  useLayoutEffect(()=>{
    const principale=document.getElementById('area-lavoro-principale')
    if(!principale)return
    let attesa=0
    let frame=requestAnimationFrame(aggiorna)
    function aggiorna(){
      const nuovo=ambitoAttivo()
      if(!nuovo){
        // Durante il passaggio da Agenda ad Attività la scheda può essere in caricamento.
        const area=document.querySelector<HTMLElement>('[data-nav-item][aria-current="page"]')?.dataset.navItem
        if(area && !['agenda','attivita','rapportini','sopralluoghi','quaderno','creaPreventivo','creaPos','creaPimus','registro','elenco','scheda','economia','analisi','fascicolo'].includes(area))fine()
        else if(!attesa)attesa=window.setTimeout(fine,5000)
        return
      }
      clearTimeout(attesa)
      attesa=0
      const inArchivio=nuovo.dataset.guidaScope==='qu-archivio'
      const staScrivendo=nuovo.contains(document.activeElement)
      imposta(attuale=>{
        const origine = nuovo===attuale.ambito ? ritrova(nuovo,attuale.origine) : undefined
        const prossimi=tappe(nuovo,origine)
        if(attuale.ambito===nuovo && attuale.nodi.length===prossimi.length &&
          attuale.origine===origine && attuale.nodi.every((n,i)=>n===prossimi[i]))return attuale
        if (origine && attuale.passo) {
          const qui=prossimi.indexOf(origine)
          if (qui>=0) {
            // Il selettore del piano resta montato mentre vengono lette le fonti.
            const pianoCaricato = (nuovo.dataset.guidaScope==='pos' || nuovo.dataset.guidaScope==='pimus')
              && qui===0 && attuale.nodi.length===1 && prossimi.length>1
            const indice=attuale.passo==='prossimo'||pianoCaricato?seguente(prossimi,qui):qui
            return {ambito:nuovo,nodi:prossimi,indice,origine,passo:indice===qui?'campo':'prossimo'}
          }
        }
        const precedente=attuale.nodi[attuale.indice]
        // A caricamento concluso la ricerca precede il titolo del progetto nuovo.
        // Mantieni il punto corrente se l'utente ha già iniziato la compilazione.
        const riparti=inArchivio && attuale.indice===0 && !staScrivendo
        const i=nuovo===attuale.ambito&&!riparti?prossimi.indexOf(precedente):-1
        return {ambito:nuovo,nodi:prossimi,indice:Math.max(i,0),origine}
      })
    }
    const osservatore=new MutationObserver(modifiche=>{
      if (modifiche.every(m=>pannello.current?.contains(m.target))) return
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(aggiorna)
    })
    osservatore.observe(document.body,{subtree:true,childList:true,attributes:true,
      attributeFilter:['open','hidden','aria-current','data-guida','data-guida-scope','inert','disabled','readonly','aria-disabled']})
    const esci=(e:KeyboardEvent)=>{
      if(e.key==='Escape' && !e.isComposing){
        e.preventDefault()
        e.stopPropagation()
        fine()
      }
    }
    window.addEventListener('keydown',esci,true)
    return ()=>{
      cancelAnimationFrame(frame)
      clearTimeout(attesa)
      osservatore.disconnect()
      window.removeEventListener('keydown',esci,true)
    }
  },[fine])

  function vai(indice: number) {
    imposta({...vista,indice,passo:undefined})
  }
  function conservaCampo(e: {preventDefault:()=>void}) {
    mantieniBozzaSal(e)
    if (document.activeElement?.matches('input,textarea,select')) e.preventDefault()
  }

  return createPortal(<aside className="g-vivo g-aiuto" popover="manual" ref={pannello}
      onPointerDown={conservaCampo} onMouseDown={conservaCampo}
      aria-label="Guida sulla pagina" data-alto={alto} data-passo={passo}>
    <div className="g-riga">
      <div aria-live="polite" aria-atomic="true">
        <b>{passo==='prossimo'?'Prossimo passo':'Pagina reale'}{attivo && ' · '+(indice+1)+' di '+nodi.length}</b>
        <strong>{testo?.[0] ?? 'Controlla la pagina'}</strong>
      </div>
      <button type="button" aria-label="Sposta guida" onClick={()=>sposta(!alto)}>
        {alto?<ArrowDownToLine size={17}/>:<ArrowUpToLine size={17}/>}
      </button>
      <button type="button" aria-label="Chiudi guida" onClick={fine}><X size={18}/></button>
    </div>
    <p>{testo?.[1] ?? 'Non ci sono ancora comandi disponibili. Attendi il caricamento o verifica gli avvisi nella scheda.'}</p>
    <div className="g-riga">
      <button disabled={indice===0} type="button" onClick={()=>vai(indice-1)}>
        <ChevronLeft size={17}/>Indietro
      </button>
      {passo && <button type="button" onClick={()=>vai(indice)}>Mostra</button>}
      <button type="button" className="g-primario" onClick={()=>{
        if(indice+1<nodi.length)vai(indice+1)
        else fine()
      }}>{indice+1<nodi.length?'Avanti':'Fine'}<ChevronRight size={17}/></button>
    </div>
  </aside>,contenitore)
}
