'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X, ArrowDownToLine, ArrowUpToLine } from 'lucide-react'
import { mantieniBozzaSal } from './PulsanteGuida'
import { aiuti, ambitoAttivo, mostra, tappe } from './percorsi'

type Vista = { ambito: HTMLElement; nodi: HTMLElement[]; indice: number }
type Props = { partenza: HTMLElement; fine: () => void }

// L'utente mantiene il controllo dei campi e delle azioni. La guida cambia
// finestra solo dopo che l'app ha aperto il relativo editor.
export default function SullaPagina({ partenza, fine }: Props) {
  const [vista, imposta] = useState<Vista>(()=>({ambito:partenza,nodi:tappe(partenza),indice:0}))
  const [alto, sposta] = useState(false)
  const {ambito, nodi, indice} = vista
  const attivo = nodi[indice]
  const pannello = useRef<HTMLElement>(null)
  const contenitore = ambito.closest('dialog[open]') ?? document.body
  const testo = attivo && aiuti[attivo.dataset.guida!]

  useLayoutEffect(()=>{
    // Appartenenza al dialogo nativo di Attività per non ereditarne l'inert.
    const scheda = pannello.current!
    scheda.showPopover?.()
    return () => { if (scheda.isConnected) scheda.hidePopover?.() }
  },[contenitore])

  useLayoutEffect(()=>{
    if (!attivo) return
    attivo.setAttribute('data-guida-attivo','')
    mostra(attivo)
    const b = attivo.getBoundingClientRect()
    const altezza = pannello.current?.offsetHeight ?? 0
    const cambia = requestAnimationFrame(()=>sposta(b.bottom > window.innerHeight - altezza - 22))
    return ()=>{
      cancelAnimationFrame(cambia)
      attivo.removeAttribute('data-guida-attivo')
    }
  },[attivo])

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
        if(area && !['agenda','attivita','rapportini','sopralluoghi','quaderno','creaPreventivo','registro','elenco','scheda','economia','analisi','fascicolo'].includes(area))fine()
        else if(!attesa)attesa=window.setTimeout(fine,5000)
        return
      }
      clearTimeout(attesa)
      attesa=0
      const prossimi=tappe(nuovo)
      const inArchivio=nuovo.dataset.guidaScope==='qu-archivio'
      const staScrivendo=nuovo.contains(document.activeElement)
      imposta(attuale=>{
        if(attuale.ambito===nuovo && attuale.nodi.length===prossimi.length &&
          attuale.nodi.every((n,i)=>n===prossimi[i]))return attuale
        const precedente=attuale.nodi[attuale.indice]
        // A caricamento concluso la ricerca precede il titolo del progetto nuovo.
        // Mantieni il punto corrente se l'utente ha già iniziato la compilazione.
        const riparti=inArchivio && attuale.indice===0 && !staScrivendo
        const i=nuovo===attuale.ambito&&!riparti?prossimi.indexOf(precedente):-1
        return {ambito:nuovo,nodi:prossimi,indice:Math.max(i,0)}
      })
    }
    const osservatore=new MutationObserver(()=>{
      cancelAnimationFrame(frame)
      frame=requestAnimationFrame(aggiorna)
    })
    osservatore.observe(document.body,{subtree:true,childList:true,attributes:true,
      attributeFilter:['open','hidden','aria-current','data-guida','data-guida-scope','inert']})
    const esci=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){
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

  return createPortal(<aside className="g-vivo g-aiuto" popover="manual" ref={pannello}
      onPointerDown={mantieniBozzaSal} onMouseDown={mantieniBozzaSal}
      aria-label="Guida sulla pagina" data-alto={alto}>
    <div className="g-riga">
      <b>Pagina reale{attivo && ' · '+(indice+1)+' di '+nodi.length}</b>
      <button type="button" aria-label="Sposta guida" onClick={()=>sposta(!alto)}>
        {alto?<ArrowDownToLine size={17}/>:<ArrowUpToLine size={17}/>}
      </button>
      <button type="button" aria-label="Chiudi guida" onClick={fine}><X size={18}/></button>
    </div>
    <div aria-live="polite">
      <strong>{testo?.[0] ?? 'Controlla la pagina'}</strong>
      <p>{testo?.[1] ?? 'Non ci sono ancora comandi disponibili. Attendi il caricamento o verifica gli avvisi nella scheda.'}</p>
    </div>
    <div className="g-riga">
      <button disabled={indice===0} type="button" onClick={()=>imposta({...vista,indice:indice-1})}>
        <ChevronLeft size={17}/>Indietro
      </button>
      <button type="button" className="g-primario" onClick={()=>{
        if(indice+1<nodi.length)imposta({...vista,indice:indice+1})
        else fine()
      }}>{indice+1<nodi.length?'Avanti':'Fine'}<ChevronRight size={17}/></button>
    </div>
  </aside>,contenitore)
}
