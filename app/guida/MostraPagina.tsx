'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, ShieldCheck, X } from 'lucide-react'
import { creaScene, posizionePannello, salvaPosizioni, testoAnimato } from './dimostrazione'
import { rettangolo } from './posizioneAiuto'
import './mostra.css'

type Props = { ambito: HTMLElement; chiudi: () => void; esempio?: () => void }
type Riquadro = ReturnType<typeof rettangolo>
type Posizione = { riquadri: Riquadro[]; alto: boolean; x: number; y: number }

// Tutto il player è figlio del dialogo modale della guida. Nessun campo o
// comando dell'app riceve focus, input o clic dalla dimostrazione.
export default function MostraPagina({ambito,chiudi,esempio}: Props) {
  const [scene, aggiorna] = useState(()=>creaScene(ambito))
  const [scorrimento] = useState(salvaPosizioni)
  const [ridotto] = useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [stato, imposta] = useState({indice:0,tempo:0,pausa:false})
  const {indice,tempo,pausa} = stato
  const passo = scene[indice]
  const [pos, posiziona] = useState<Posizione>()
  const pannello = useRef<HTMLDivElement>(null)
  const punta = useRef<{x:number;y:number} | null>(null)
  const ultimo = indice===scene.length-1
  const durata = passo ? Math.max(5500,passo.testo.length*54+1300) : 0
  function vai(i: number) {
    imposta(s=>({indice:i,tempo:s.pausa?2100:0,pausa:s.pausa}))
  }
  useLayoutEffect(()=>scorrimento.ripristina,[scorrimento])

  useLayoutEffect(()=>{
    if (!passo) {
      scorrimento.ripristina()
      return
    }
    const box = pannello.current!
    const x = punta.current?.x ?? window.innerWidth/2
    const y = punta.current?.y ?? window.innerHeight*.76
    let frame=0
    function misura() {
      frame=0
      if (!ambito.isConnected) { chiudi(); return }
      const n = passo.bersaglio
      if (!n.isConnected || !n.getClientRects().length) {
        aggiorna(creaScene(ambito))
        return
      }
      const riquadri = scene.slice(0,indice+1).map(s=>rettangolo(s.bersaglio))
      const b = riquadri[indice]
      posiziona({riquadri,x,y,alto:posizionePannello(b,box.offsetHeight,window.innerHeight)})
    }
    function pianifica(){
      if (!frame) frame=requestAnimationFrame(misura)
    }
    scorrimento.centra(passo.bersaglio)
    misura()
    const ridimensiona = new ResizeObserver(pianifica)
    ridimensiona.observe(box)
    ridimensiona.observe(passo.bersaglio)
    ridimensiona.observe(ambito)
    const modifiche = new MutationObserver(lista=>{
      if (lista.some(m=>!box.closest('dialog')?.contains(m.target))) pianifica()
    })
    modifiche.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','hidden','inert']})
    window.addEventListener('resize',pianifica)
    window.addEventListener('scroll',pianifica,true)
    return ()=>{
      cancelAnimationFrame(frame)
      ridimensiona.disconnect()
      modifiche.disconnect()
      window.removeEventListener('resize',pianifica)
      window.removeEventListener('scroll',pianifica,true)
    }
  },[ambito,indice,passo,scene,chiudi,scorrimento])

  useLayoutEffect(()=>{
    if (pausa || !passo) return
    let ultimoTempo=performance.now()
    let frame=0
    function avanza(ora:number) {
      const dt=ora-ultimoTempo
      if (dt>=24) {
        ultimoTempo=ora
        imposta(s=>{
          if (s.pausa || s.indice!==indice) return s
          const tempo=s.tempo+dt
          return tempo>=durata ? {indice:s.indice+1,tempo:0,pausa:false} : {...s,tempo}
        })
      }
      frame=requestAnimationFrame(avanza)
    }
    function sospendi() {
      if (document.hidden) imposta(s=>({...s,pausa:true}))
    }
    sospendi()
    document.addEventListener('visibilitychange',sospendi)
    frame=requestAnimationFrame(avanza)
    return ()=>{
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange',sospendi)
    }
  },[indice,durata,passo,pausa])

  const b = passo && pos?.riquadri.length===indice+1 ? pos.riquadri[indice] : undefined
  const luce = b && b.width>0 && b.height>0
  const t = ridotto ? 1 : Math.min(1,tempo/680)
  const volo = t*t*(3-2*t)
  const pressione = !ridotto && tempo>=680 && tempo<1010
  const puntaX = b ? b.left + b.width*.76 : 0
  const puntaY = b ? b.top + b.height*.68 : 0
  const x = pos ? pos.x+(puntaX-pos.x)*volo : 0
  const y = pos ? pos.y+(puntaY-pos.y)*volo : 0
  useLayoutEffect(()=>{
    if (luce) punta.current={x,y}
  },[x,y,luce])
  return <>
    <div className="gm-scena" aria-hidden="true">
      {passo && pos?.riquadri.map((r,i)=>{
        const s=scene[i]
        if (!s?.valore || !r.width || !r.height || i>indice) return null
        const attuale=i===indice
        const testo=attuale&&!ridotto ? testoAnimato(s.valore,tempo,s.scelta) : s.valore
        return <div key={s.chiave} className="gm-campo" data-esempio={s.chiave} style={r}
          data-piccolo={r.width<85} data-multilinea={r.height>56}
          data-scrive={attuale && tempo>=680 && testo.length<s.valore.length}>{testo}</div>
      })}
      {luce && <div className="gm-anello" style={b}/>}
      {passo && <div className="gm-cursore" data-premuto={pressione}
        style={{visibility:luce?'visible':'hidden',transform:'translate3d('+x+'px,'+y+'px,0)'}}>
        <svg viewBox="0 0 30 34" width="30" height="34">
          <path d="M2 2 26 19 15.8 20.1 10.1 29.5Z" stroke="white" strokeWidth="2.4" strokeLinejoin="round" fill="currentColor"/>
        </svg>
      </div>}
    </div>
    <div ref={pannello} className="gm-pannello" data-punto={passo?.chiave}
      data-alto={pos?.alto} data-fine={!passo}>
      <div className="gm-testa">
        <b>Mostrami{passo && ' · '+(indice+1)+' di '+scene.length}</b>
        <span><ShieldCheck size={16}/>Nessun salvataggio</span>
        <button type="button" aria-label="Chiudi guida" onClick={chiudi}><X size={19}/></button>
      </div>
      <div className="gm-avanzamento" aria-hidden="true">
        <div style={{transform:'scaleX('+(passo?(indice+tempo/durata)/scene.length:1)+')'}}/>
      </div>
      <div aria-live="polite" aria-atomic="true" className="gm-messaggio">
        <div className="gm-info" key={indice}>
          <strong>{passo?.titolo ?? (scene.length?'Dimostrazione conclusa':'Nessun comando visibile')}</strong>
          <p>{passo?.testo ?? (scene.length?'I dati mostrati erano di esempio. La scheda è rimasta invariata.':'Apri una scheda da compilare e scegli di nuovo «Mostrami».')}</p>
          {passo?.valore && <span className="gm-lettura">Valore di esempio {passo.valore}</span>}
        </div>
      </div>
      <div className="gm-comandi">
        {passo ? <>
          <button type="button" disabled={!indice} onClick={()=>vai(indice-1)}><ChevronLeft size={17}/>Indietro</button>
          <button type="button" className="gm-pausa" onClick={()=>imposta(s=>({...s,pausa:!s.pausa}))}>
            {pausa?<><Play size={16}/>Riprendi</>:<><Pause size={16}/>Pausa</>}
          </button>
          <button type="button" className="gm-azione" onClick={()=>ultimo?chiudi():vai(indice+1)}>
            {ultimo?'Fine':'Avanti'}<ChevronRight size={17}/>
          </button>
        </> : <>
          {!!scene.length && <button type="button" onClick={()=>vai(0)}><RotateCcw size={16}/>Rivedi</button>}
          <button type="button" className="gm-azione" onClick={chiudi}>Fine</button>
        </>}
      </div>
      <div className="gm-nota">Dati di esempio{esempio && <button type="button" onClick={esempio}>Esempio completo<ChevronRight size={15}/></button>}</div>
    </div>
  </>
}
