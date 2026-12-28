'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDownToLine, ArrowUpToLine, CircleHelp, List, X } from 'lucide-react'
import { aiuti, mostra, presente } from './percorsi'
import { mantieniBozzaSal } from './PulsanteGuida'
import { posizioneAiuto, spostaBarraSeCoperta, type Punto } from './posizioneAiuto'
import { ascoltaPressione } from './pressioneGuida'
import { aiutiMenu } from './menu'

const testi: Record<string, readonly [string,string]> = {
  ...aiuti, ...aiutiMenu,
  'apri-menu': ['Menu principale', 'Apri il menu per scegliere una sezione. Su PC puoi ridurlo alle sole icone.'],
  'apri-guida': ['Guida della pagina', 'Riapri la guida per scegliere un percorso o una dimostrazione. Per uscire da Spiegami usa «Fine».'],
}
const selettore = '[data-guida],[data-nav-item],.ao-shell-toggle,.ao-guida-apri'

function chiaveDi(n: HTMLElement) {
  if (n.matches('.ao-shell-toggle')) return 'apri-menu'
  if (n.matches('.ao-guida-apri')) return 'apri-guida'
  return n.dataset.guida ?? 'menu-' + n.dataset.navItem
}

// Usa il bersaglio reale, anche nei menu appena aperti e nelle pagine affiancate.
// I valori e il testo dei campi restano nell'app.
function bersaglio(t: EventTarget | null) {
  if (!(t instanceof Element) || t.closest('.g-dinamica,[inert],[hidden]')) return null
  const n = t.closest<HTMLElement>(selettore)
  return n && testi[chiaveDi(n)] ? n : null
}

function superficie() {
  // La finestra di scelta è ancora aperta nel render che monta Spiegami.
  // Il nuovo pannello deve appartenere alla pagina che resterà visibile.
  const modali = document.querySelectorAll<HTMLDialogElement>('dialog[open]:modal:not(.g-dialogo)')
  return modali[modali.length-1] ??
    document.querySelector<HTMLElement>('.ao-navigation[data-mobile-open="true"]:not([inert])') ??
    document.body
}

function rettangolo(n: HTMLElement) {
  let { top, bottom, left, right } = n.getBoundingClientRect()
  top = Math.max(0, top)
  left = Math.max(0, left)
  bottom = Math.min(window.innerHeight, bottom)
  right = Math.min(window.innerWidth, right)
  for (let p = n.parentElement; p; p = p.parentElement) {
    const css = getComputedStyle(p)
    if (css.overflowY !== 'visible' || css.overflowX !== 'visible') {
      const box = p.getBoundingClientRect()
      if (css.overflowY !== 'visible') {
        top = Math.max(top, box.top)
        bottom = Math.min(bottom, box.bottom)
      }
      if (css.overflowX !== 'visible') {
        left = Math.max(left, box.left)
        right = Math.min(right, box.right)
      }
    }
    // Le finestre fisse possono estendersi anche sopra il menu laterale.
    if (css.position === 'fixed' || p.matches('dialog:modal')) break
  }
  return { left, top, width: Math.max(0,right-left), height: Math.max(0,bottom-top) }
}

type Bersaglio = { nodo: HTMLElement; chiave: string; punto?: Punto; mouse: boolean }

export default function Spiegami({ fine }: { fine: () => void }) {
  const [alto, sposta] = useState(false)
  const [attivo, scegli] = useState<Bersaglio | null>(null)
  const [contenitore, cambia] = useState<HTMLElement>(superficie)
  const [elenco, apriElenco] = useState(false)
  const [opzioni, elenca] = useState<string[]>([])
  const piano = useRef<HTMLDivElement>(null)
  const bordo = useRef<HTMLDivElement>(null)
  const aiuto = useRef<HTMLDivElement>(null)
  const barra = useRef<HTMLDivElement>(null)
  const punti = useRef<HTMLElement[]>([])
  const mouse = useRef<Punto | null>(null)
  const testo = attivo && testi[attivo.chiave]

  useLayoutEffect(() => {
    const livello = piano.current!
    if (livello.isConnected) livello.showPopover?.()
    return () => { if (livello.isConnected) livello.hidePopover?.() }
  }, [contenitore])

  useLayoutEffect(() => {
    let frame = 0
    let movimento = 0
    function indica(nodo: HTMLElement | null, punto?: Punto, hover = false) {
      const chiave = nodo && chiaveDi(nodo)
      scegli(prima => {
        if (!nodo || !chiave) return null
        if (prima?.nodo === nodo && prima.chiave === chiave && prima.mouse === hover) return prima
        return { nodo, chiave, punto, mouse: hover }
      })
    }
    function posizione() {
      if (movimento || !mouse.current) return
      movimento = requestAnimationFrame(() => {
        movimento = 0
        const p = mouse.current
        if (p) indica(bersaglio(document.elementFromPoint(p.x,p.y)), p, true)
      })
    }
    function libera() {
      mouse.current = null
      scegli(null)
    }
    function aggiorna() {
      frame = 0
      const area = superficie()
      if (area !== contenitore) {
        libera()
        apriElenco(false)
        cambia(area)
        return
      }
      scegli(prima => prima && prima.nodo.isConnected && bersaglio(prima.nodo) === prima.nodo &&
        chiaveDi(prima.nodo)===prima.chiave && presente(prima.nodo) ? prima : null)
      posizione()
    }
    function programma() {
      if (!frame) frame = requestAnimationFrame(aggiorna)
    }
    const osserva = new MutationObserver(modifiche => {
      if (modifiche.some(m=>!piano.current?.contains(m.target))) programma()
    })
    programma()
    osserva.observe(document.body, { childList:true, subtree:true, attributes:true,
      attributeFilter:['open','hidden','inert','data-guida','data-mobile-open','aria-current','aria-expanded'] })
    function puntatore(e: PointerEvent) {
      if (e.pointerType !== 'mouse' || e.buttons) return
      mouse.current = { x:e.clientX, y:e.clientY }
      posizione()
    }
    function uscita(e: PointerEvent) {
      if (!e.relatedTarget && e.pointerType==='mouse') libera()
    }
    function azione(e: Event) {
      if (!piano.current?.contains(e.target as Node)) {
        libera()
        apriElenco(false)
      }
    }
    function tastiera(e: KeyboardEvent) {
      if (e.isComposing) return
      if (e.key==='Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        fine()
      } else if (e.key==='Tab') libera()
    }
    function focus(e: FocusEvent) {
      if (e.target instanceof Element && e.target.matches(':focus-visible') && !mouse.current) {
        const nodo = bersaglio(e.target)
        if (nodo) indica(nodo)
      }
    }
    const sospendi = ascoltaPressione(bersaglio, (n,p) => indica(n,p), libera)
    window.addEventListener('pointermove',puntatore,true)
    window.addEventListener('pointerout',uscita,true)
    window.addEventListener('pointerdown',azione,true)
    window.addEventListener('input',azione,true)
    window.addEventListener('keydown',tastiera,true)
    window.addEventListener('focusin',focus,true)
    window.addEventListener('blur',libera)
    window.addEventListener('scroll',posizione,true)
    window.addEventListener('resize',programma)
    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(movimento)
      osserva.disconnect()
      sospendi()
      window.removeEventListener('pointermove',puntatore,true)
      window.removeEventListener('pointerout',uscita,true)
      window.removeEventListener('pointerdown',azione,true)
      window.removeEventListener('input',azione,true)
      window.removeEventListener('keydown',tastiera,true)
      window.removeEventListener('focusin',focus,true)
      window.removeEventListener('blur',libera)
      window.removeEventListener('scroll',posizione,true)
      window.removeEventListener('resize',programma)
    }
  }, [contenitore,fine])

  useLayoutEffect(() => {
    if (!elenco) return
    let frame = 0
    function aggiorna() {
      const elementi = Array.from(contenitore.querySelectorAll<HTMLElement>(selettore))
        .filter(n => bersaglio(n) === n && presente(n))
      punti.current = elementi
      const chiavi = [...new Set(elementi.map(chiaveDi))]
      elenca(prima => prima.length===chiavi.length && prima.every((k,i)=>k===chiavi[i]) ? prima : chiavi)
    }
    function pianifica() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(aggiorna)
    }
    const osserva = new MutationObserver(modifiche=>{
      if (modifiche.some(m=>!piano.current?.contains(m.target))) pianifica()
    })
    aggiorna()
    osserva.observe(contenitore,{childList:true,subtree:true,attributes:true,attributeFilter:['open','hidden','inert','data-guida','aria-expanded']})
    window.addEventListener('resize',pianifica)
    return () => {
      osserva.disconnect()
      cancelAnimationFrame(frame)
      punti.current=[]
      window.removeEventListener('resize',pianifica)
    }
  }, [contenitore,elenco])

  useLayoutEffect(() => {
    if (!attivo) return
    const finestra = aiuto.current!
    const anello = bordo.current!
    const comandiGuida = barra.current!
    const {nodo,punto} = attivo
    function allinea() {
      const r = rettangolo(nodo)
      const visibile = r.width>0 && r.height>0
      finestra.hidden = anello.hidden = !visibile
      if (!visibile) return
      Object.assign(anello.style, {
        left:r.left+'px', top:r.top+'px', width:r.width+'px', height:r.height+'px',
      })
      const box = finestra.getBoundingClientRect()
      const strumenti = comandiGuida.getBoundingClientRect()
      const pos = posizioneAiuto(r, box, {width:window.innerWidth, height:window.innerHeight}, strumenti, punto)
      if (punto && spostaBarraSeCoperta({...pos,width:box.width,height:box.height}, strumenti, window.innerHeight, alto)) {
        sposta(!alto)
      }
      finestra.dataset.lato = pos.lato
      finestra.style.left = pos.left+'px'
      finestra.style.top = pos.top+'px'
      finestra.style.setProperty('--g-punta', pos.freccia+'px')
    }
    allinea()
    const ridimensiona = new ResizeObserver(allinea)
    ridimensiona.observe(finestra)
    ridimensiona.observe(nodo)
    ridimensiona.observe(comandiGuida)
    window.addEventListener('scroll',allinea,true)
    window.addEventListener('resize',allinea)
    return () => {
      ridimensiona.disconnect()
      window.removeEventListener('scroll',allinea,true)
      window.removeEventListener('resize',allinea)
    }
  },[attivo,alto,contenitore,elenco])

  return createPortal(<div className="g-dinamica" ref={piano} popover="manual">
    <div className="g-anello" ref={bordo} hidden={!attivo} aria-hidden="true" />
    {testo && <div ref={aiuto} role="tooltip" className="g-fumetto" id="g-spiegazione">
      <div><CircleHelp size={20} aria-hidden="true" /><strong>{testo[0]}</strong></div>
      <p>{testo[1]}</p>
    </div>}
    <div ref={barra} className="g-aiuto g-barra-dinamica" data-alto={alto} role="region" aria-label="Spiegami"
      onPointerDown={e=>{mantieniBozzaSal(e);e.stopPropagation()}}
      onMouseDown={e=>{mantieniBozzaSal(e);e.stopPropagation()}}
      onClick={e=>e.stopPropagation()}>
      <div className="g-riga">
        <b>Spiegami<small>Comandi attivi</small></b>
        <button type="button" aria-label="Elenco comandi" title="Elenco comandi" aria-expanded={elenco}
          onClick={()=>apriElenco(!elenco)}><List size={18}/></button>
        <button type="button" aria-label="Sposta spiegazione" title="Sposta la barra" onClick={()=>sposta(!alto)}>
          {alto ? <ArrowDownToLine size={17}/> : <ArrowUpToLine size={17}/>}
        </button>
        <button type="button" onClick={fine}><X size={16}/>Fine</button>
      </div>
      {elenco && <select aria-label="Scegli un comando" aria-describedby={testo?'g-spiegazione':undefined}
        value={attivo?.chiave ?? ''} onChange={e=>{
          const nodo=punti.current.find(n=>chiaveDi(n)===e.target.value)
          if(nodo?.isConnected){
            mouse.current=null
            mostra(nodo)
            scegli({nodo,chiave:chiaveDi(nodo),mouse:false})
          }
        }}>
          <option value="" disabled>Scegli un comando</option>
          {opzioni.map(k=><option key={k} value={k}>{testi[k][0]}</option>)}
        </select>}
      <p role="status">{testo ? testo[0]+' — '+testo[1] : 'Passa il mouse o tieni premuto per leggere. I comandi sono attivi.'}</p>
    </div>
  </div>,contenitore)
}
