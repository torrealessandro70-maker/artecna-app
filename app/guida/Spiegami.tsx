'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUpToLine, X } from 'lucide-react'
import { aiuti, comandi, mostra } from './percorsi'

// Il dialogo nativo rende inerti anche checkbox, select, link e azioni distruttive.
// Si usano solo posizione e chiave del comando, mai testo o valori aziendali.
function rettangolo(n: HTMLElement) {
  let { top, bottom, left, right } = n.getBoundingClientRect()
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

function scorri(ambito: HTMLElement, dx: number, dy: number, x: number, y: number) {
  // Mantieni scorrevoli le schede e le tabelle sotto il vetro inerte.
  for (const zona of ambito.querySelectorAll<HTMLElement>('nav, [data-guida-scroll]')) {
    const r = rettangolo(zona)
    if (x < r.left || x >= r.left+r.width || y < r.top || y >= r.top+r.height) continue
    if (Math.abs(dx) > Math.abs(dy) && zona.scrollWidth > zona.clientWidth) {
      zona.scrollBy(dx, 0)
      return
    }
    if (zona.hasAttribute('data-guida-scroll') && (dy < 0 ? zona.scrollTop > 0 : dy > 0 && zona.scrollTop+zona.clientHeight < zona.scrollHeight-1)) {
      zona.scrollBy(0, dy)
      return
    }
  }
  for (let p: HTMLElement | null = ambito; p; p = p.parentElement) {
    if (!/auto|scroll/.test(getComputedStyle(p).overflowY)) continue
    if (p.scrollHeight > p.clientHeight || p.scrollWidth > p.clientWidth) {
      p.scrollBy(dx, dy)
      break
    }
  }
}

export default function Spiegami({ ambito, fine }: { ambito: HTMLElement; fine: () => void }) {
  const [alto, sposta] = useState(false)
  const [chiave, scegli] = useState('')
  const [opzioni, elenca] = useState<string[]>([])
  const bordo = useRef<HTMLDivElement>(null)
  const piano = useRef<HTMLDivElement>(null)
  const corrente = useRef<HTMLElement | null>(null)
  const trascina = useRef<{x:number;y:number} | null>(null)

  function indica(n: HTMLElement | null) {
    corrente.current = n
    scegli(n?.dataset.guida ?? '')
    const r = n && rettangolo(n)
    if (!bordo.current) return
    bordo.current.hidden = !r || !r.width || !r.height
    if (r) Object.assign(bordo.current.style, {
      left:r.left+'px', top:r.top+'px', width:r.width+'px', height:r.height+'px',
    })
  }

  useLayoutEffect(() => {
    const layer = piano.current!
    let elementi: HTMLElement[] = []
    let frame = 0
    function aggiorna() {
      elementi = comandi(ambito)
      const unici = [...new Set(elementi.map(n => n.dataset.guida!))]
      elenca(unici)
      indica(corrente.current && elementi.includes(corrente.current) ? corrente.current : null)
    }
    function posizione() {
      if (corrente.current) indica(corrente.current)
    }
    const osserva = new MutationObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(aggiorna)
    })
    aggiorna()
    osserva.observe(ambito, {childList:true, subtree:true, attributes:true, attributeFilter:['open','hidden','data-guida']})
    const indicaPunto = (x: number,y: number) => {
      // Un controllo annidato ha la precedenza sulla scheda che lo contiene.
      const trovato = elementi.findLast(n => {
        const r = n.getBoundingClientRect()
        if (x<r.left || x>r.right || y<r.top || y>r.bottom) return false
        const taglio = rettangolo(n)
        return x>=taglio.left && x<taglio.left+taglio.width && y>=taglio.top && y<taglio.top+taglio.height
      })
      if (trovato) indica(trovato)
    }
    const puntatore = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') indicaPunto(e.clientX,e.clientY)
    }
    const tocca = (e: MouseEvent) => indicaPunto(e.clientX,e.clientY)
    layer.addEventListener('pointermove', puntatore)
    layer.addEventListener('click', tocca)
    window.addEventListener('scroll', posizione,true)
    window.addEventListener('resize', posizione)
    return () => {
      cancelAnimationFrame(frame)
      osserva.disconnect()
      layer.removeEventListener('pointermove', puntatore)
      layer.removeEventListener('click', tocca)
      window.removeEventListener('scroll', posizione,true)
      window.removeEventListener('resize', posizione)
    }
  }, [ambito])

  return <>
    <div className="g-vetro" ref={piano} aria-hidden="true"
      onWheel={e => scorri(ambito,e.deltaX,e.deltaY,e.clientX,e.clientY)}
      onTouchStart={e => { const t=e.touches[0]; trascina.current={x:t.clientX,y:t.clientY} }}
      onTouchMove={e => {
        const t=e.touches[0], prima=trascina.current
        if(prima && e.touches.length===1) scorri(ambito,prima.x-t.clientX,prima.y-t.clientY,prima.x,prima.y)
        trascina.current={x:t.clientX,y:t.clientY}
      }} />
    <div className="g-anello" ref={bordo} hidden aria-hidden="true" />
    <div className="g-aiuto" data-alto={alto}>
      <div className="g-riga">
        <b>Spiegami · comandi sospesi</b>
        <button type="button" aria-label="Sposta spiegazione" onClick={()=>sposta(!alto)}>
          {alto ? <ArrowDownToLine size={17}/> : <ArrowUpToLine size={17}/>}
        </button>
        <button type="button" onClick={fine}><X size={16}/>Fine</button>
      </div>
      <select aria-label="Scegli un comando" value={chiave} onChange={e=>{
        const nodo=comandi(ambito).find(n=>n.dataset.guida===e.target.value)
        if(nodo){mostra(nodo); indica(nodo)}
      }}>
        <option value="" disabled>Indica o scegli un comando</option>
        {opzioni.map(k=><option key={k} value={k}>{aiuti[k][0]}</option>)}
      </select>
      <p role="status">{chiave ? aiuti[chiave][1] : 'Passa il mouse o tocca un comando della pagina. Puoi anche scorrere o sceglierlo dall’elenco.'}</p>
    </div>
  </>
}
