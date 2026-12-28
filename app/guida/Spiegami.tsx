'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDownToLine, ArrowUpToLine, CircleHelp, X } from 'lucide-react'
import { aiuti, comandi, mostra, presente } from './percorsi'

import { posizioneAiuto, spostaBarraSeCoperta, type Punto } from './posizioneAiuto'
import { aiutiMenu } from './menu'

const testi = { ...aiuti, ...aiutiMenu }

// Il dialogo nativo rende inerti anche checkbox, select, link e azioni distruttive.
// Si usano solo posizione e chiave del comando, mai testo o valori aziendali.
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

function menuVisibile(ambito: HTMLElement) {
  if (ambito.closest('dialog[open],[role="dialog"],[aria-modal="true"]')) return null
  for (let p: HTMLElement | null = ambito; p && p.tagName !== 'MAIN'; p = p.parentElement) {
    if (getComputedStyle(p).position === 'fixed') return null
  }
  return document.querySelector<HTMLElement>('.ao-navigation:not([inert])')
}

function scorri(ambito: HTMLElement, dx: number, dy: number, x: number, y: number) {
  const menu = menuVisibile(ambito)
  if (menu) {
    const r = menu.getBoundingClientRect()
    if (x >= r.left && x < r.right && y >= r.top && y < r.bottom) {
      menu.scrollBy(dx,dy)
      return
    }
  }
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

function chiaveDi(n: HTMLElement) {
  return n.dataset.guida ?? 'menu-' + n.dataset.navItem
}

type Bersaglio = { nodo: HTMLElement; chiave: string; punto?: Punto; mouse: boolean }

export default function Spiegami({ ambito, fine }: { ambito: HTMLElement; fine: () => void }) {
  const [alto, sposta] = useState(false)
  const [attivo, scegli] = useState<Bersaglio | null>(null)
  const [opzioni, elenca] = useState<string[]>([])
  const bordo = useRef<HTMLDivElement>(null)
  const piano = useRef<HTMLDivElement>(null)
  const aiuto = useRef<HTMLDivElement>(null)
  const barra = useRef<HTMLDivElement>(null)
  const punti = useRef<HTMLElement[]>([])
  const mouse = useRef<Punto | null>(null)
  const trascina = useRef<Punto | null>(null)
  const testo = attivo && testi[attivo.chiave]

  useLayoutEffect(() => {
    const layer = piano.current!
    let frame = 0
    let movimento = 0
    function indicaPunto(punto: Punto, hover: boolean) {
      const {x,y} = punto
      // Un controllo annidato ha la precedenza sulla scheda che lo contiene.
      const trovato = punti.current.findLast(n => {
        const r = n.getBoundingClientRect()
        if (x<r.left || x>=r.right || y<r.top || y>=r.bottom) return false
        const taglio = rettangolo(n)
        return x>=taglio.left && x<taglio.left+taglio.width && y>=taglio.top && y<taglio.top+taglio.height
      })
      scegli(prima => {
        if (!trovato) return null
        const chiave = chiaveDi(trovato)
        // Il fumetto rimane fermo finché il puntatore resta sullo stesso comando.
        if (prima?.nodo === trovato && prima.chiave === chiave && prima.mouse === hover) return prima
        return { nodo: trovato, chiave, punto, mouse: hover }
      })
    }
    function posizione() {
      if (movimento || !mouse.current) return
      movimento = requestAnimationFrame(() => {
        movimento = 0
        if (mouse.current) indicaPunto(mouse.current, true)
      })
    }
    function aggiorna() {
      const voci = menuVisibile(ambito)?.querySelectorAll<HTMLElement>('[data-nav-item]') ?? []
      const elementi = [...comandi(ambito), ...Array.from(voci).filter(n=>presente(n) && testi[chiaveDi(n)])]
      punti.current = elementi
      elenca([...new Set(elementi.map(chiaveDi))])
      scegli(prima => prima && elementi.includes(prima.nodo) && chiaveDi(prima.nodo)===prima.chiave ? prima : null)
      posizione()
    }
    const osserva = new MutationObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(aggiorna)
    })
    aggiorna()
    osserva.observe(ambito, {childList:true, subtree:true, attributes:true, attributeFilter:['open','hidden','data-guida']})
    const puntatore = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      mouse.current = { x:e.clientX, y:e.clientY }
      posizione()
    }
    const esci = () => {
      mouse.current = null
      scegli(prima => prima?.mouse ? null : prima)
    }
    const tocca = (e: MouseEvent) => {
      indicaPunto({x:e.clientX,y:e.clientY}, !!mouse.current)
    }
    layer.addEventListener('pointermove', puntatore)
    layer.addEventListener('pointerleave', esci)
    layer.addEventListener('click', tocca)
    window.addEventListener('blur', esci)
    window.addEventListener('scroll', posizione,true)
    window.addEventListener('resize', posizione)
    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(movimento)
      osserva.disconnect()
      layer.removeEventListener('pointermove', puntatore)
      layer.removeEventListener('pointerleave', esci)
      layer.removeEventListener('click', tocca)
      window.removeEventListener('blur', esci)
      window.removeEventListener('scroll', posizione,true)
      window.removeEventListener('resize', posizione)
    }
  }, [ambito])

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
  },[attivo,alto,opzioni])

  return <>
    <div className="g-vetro" ref={piano} aria-hidden="true"
      onWheel={e => scorri(ambito,e.deltaX,e.deltaY,e.clientX,e.clientY)}
      onTouchStart={e => { mouse.current=null; const t=e.touches[0]; trascina.current={x:t.clientX,y:t.clientY} }}
      onTouchMove={e => {
        const t=e.touches[0], prima=trascina.current
        if(prima && e.touches.length===1) scorri(ambito,prima.x-t.clientX,prima.y-t.clientY,prima.x,prima.y)
        trascina.current={x:t.clientX,y:t.clientY}
      }} />
    <div className="g-anello" ref={bordo} hidden={!attivo} aria-hidden="true" />
    {testo && <div ref={aiuto} role="tooltip" className="g-fumetto" id="g-spiegazione">
      <div><CircleHelp size={20} aria-hidden="true" /><strong>{testo[0]}</strong></div>
      <p>{testo[1]}</p>
    </div>}
    <div ref={barra} className="g-aiuto" data-alto={alto}>
      <b>Spiegami · comandi sospesi</b>
      <div className="g-riga">
        <select aria-label="Scegli un comando" aria-describedby={testo?'g-spiegazione':undefined} value={attivo?.chiave ?? ''} onChange={e=>{
          const nodo=punti.current.find(n=>chiaveDi(n)===e.target.value)
          if(nodo){
            mouse.current=null
            mostra(nodo)
            scegli({nodo,chiave:chiaveDi(nodo),mouse:false})
          }
        }}>
          <option value="" disabled>Passa il mouse o tocca un punto</option>
          {opzioni.map(k=><option key={k} value={k}>{testi[k][0]}</option>)}
        </select>
        <button type="button" aria-label="Sposta spiegazione" title="Sposta la barra" onClick={()=>sposta(!alto)}>
          {alto ? <ArrowDownToLine size={17}/> : <ArrowUpToLine size={17}/>}
        </button>
        <button type="button" onClick={fine}><X size={16}/>Fine</button>
      </div>
      <p role="status">{testo ? testo[0]+' — '+testo[1] : 'Passa il mouse o tocca un comando della pagina. Puoi anche sceglierlo dall’elenco.'}</p>
    </div>
  </>
}
