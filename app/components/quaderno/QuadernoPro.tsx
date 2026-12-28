'use client'

import { Children, type ReactNode, createContext, useContext, useEffect, useRef, useState, type RefObject } from 'react'
import { Box, ArrowUpRight, Circle, CornerDownRight, Eraser, Highlighter, MapPin, Pencil, RectangleHorizontal, Slash, Type, PanelsTopLeft, PanelRight, Layers, SlidersHorizontal, PencilRuler, EyeOff, Eye, Moon, Sun, Scan, Minimize, FileSearch } from 'lucide-react'
import type { StrumentoDisegno } from '../note/types'
import './quaderno-pro.css'

export const iconeDisegno = { penna:Pencil, evidenziatore:Highlighter, freccia:ArrowUpRight, linea:Slash, perpendicolare:CornerDownRight, rettangolo:RectangleHorizontal, cerchio:Circle, testo:Type, gomma:Eraser, pin:MapPin } satisfies Record<StrumentoDisegno,typeof Pencil>
export function DisegnoIcon({tipo}:{tipo:StrumentoDisegno}) {
  const Icon = iconeDisegno[tipo]
  return <Icon size={18} aria-hidden />
}

export const VistaPro = createContext({ nascosta:false, scura:false, richiamo:0, visibile:true, davanti:'', portaAvanti:(_nome:string)=>{} })

export function useVistaPro(root:RefObject<HTMLElement|null>, attiva:boolean) {
  const [nascosta,nascondi]=useState(false)
  const [scura,tema]=useState(false)
  const [richiamo,richiama]=useState(0)
  const [davanti,portaAvanti]=useState('')
  const [visibile,mostra]=useState(false)
  useEffect(()=>{
    const node=root.current
    if (!attiva || !node) { mostra(false); return }
    // The autonomous notebook can remain mounted under a hidden app section.
    const verifica=()=>mostra(node.getClientRects().length>0 && !node.closest('[hidden],[inert]'))
    verifica()
    const observer=new ResizeObserver(verifica)
    observer.observe(node)
    const changes=new MutationObserver(verifica)
    for(let el:HTMLElement|null=node;el;el=el.parentElement)
      changes.observe(el,{attributes:true,attributeFilter:['hidden','inert','style','class']})
    return ()=>{observer.disconnect();changes.disconnect()}
  },[attiva,root])
  return {value:{nascosta,scura,richiamo,visibile,davanti,portaAvanti},nascondi,tema,richiama}
}

export function ComandiPro({aperti,cambia,vista,espanso,espandi,anteprima,riordina,attivo,apri3D}:{
  aperti:boolean[]; cambia:(i:number)=>void; vista:ReturnType<typeof useVistaPro>
  apri3D:()=>void; espanso:boolean; espandi:()=>void; anteprima:()=>void; riordina:()=>void; attivo:string
}) {
  const {nascosta,scura}=vista.value
  if(nascosta)return <button data-guida="qu-mostra-pannelli" className="qp-show" type="button" onClick={()=>vista.nascondi(false)}><Eye size={18}/> Mostra pannelli</button>
  return <nav className="qp-nav" aria-label="Quaderno Pro" data-print-ui="true">
    <strong>QUADERNO <b>PRO</b></strong>
    {['Strumenti','Foglio','Livelli','Proprietà'].map((nome,i)=>{
      const Icon=[PencilRuler,PanelRight,Layers,SlidersHorizontal][i]
      return <button type="button" key={nome} data-guida={['qu-strumenti','qu-foglio','qu-livelli','qu-proprieta'][i]} aria-pressed={aperti[i]} onClick={()=>cambia(i)}><Icon size={19}/>{nome}</button>
    })}
    <button data-guida="qu-3d" className="qp-3d" type="button" onClick={apri3D} title="Apri il foglio in 3D" aria-label="Apri il foglio in 3D"><Box size={20}/>3D</button>
    <span className="qp-current">{attivo}</span>
    {([
      [FileSearch,'Anteprima foglio',anteprima],
      [scura?Sun:Moon,scura?'Tema chiaro':'Tema CAD scuro',()=>vista.tema(!scura)],
      [PanelsTopLeft,'Richiama tutti i pannelli',riordina],
      [espanso?Minimize:Scan,espanso?'Riduci quaderno':'Espandi quaderno',espandi],
      [EyeOff,'Nascondi pannelli',()=>vista.nascondi(true)]
    ] as const).map(([Glyph,label,action],i)=>{
      return <button key={label} type="button" data-guida={['qu-anteprima','qu-tema','qu-richiama-pannelli',espanso?'qu-riduci':'qu-espandi','qu-nascondi'][i]} title={label} aria-label={label} onClick={action}><Glyph size={20}/></button>
    })}
  </nav>
}

// React portals keep the editor as the single source of truth. No project data
// is serialized or sent to another origin.
export function useFinestra(titolo:string, aperto:boolean, width:number, height:number){
  const vista=useContext(VistaPro)
  const [popup,setPopup]=useState<Window|null>(null)
  const [errore,setErrore]=useState(false)
  const ref=useRef<Window|null>(null)
  function rientra(){
    const w=ref.current
    ref.current=null
    if(w && !w.closed) w.close()
    setPopup(null)
  }
  useEffect(()=>{
    const chiudi=()=>{const w=ref.current;ref.current=null;if(w && !w.closed)w.close()}
    window.addEventListener('pagehide',chiudi)
    return ()=>{window.removeEventListener('pagehide',chiudi);chiudi()}
  },[])
  useEffect(()=>{rientra();setErrore(false)},[vista.richiamo,aperto,vista.visibile,vista.nascosta])
  useEffect(()=>{
    if(!popup)return
    const id=window.setInterval(()=>{if(popup.closed && ref.current===popup)rientra()},500)
    return ()=>window.clearInterval(id)
  },[popup])
  function stacca(){
    if(ref.current)return
    let w:Window|null=null
    try {
      w=window.open('','_blank',`popup=yes,resizable=yes,width=${Math.max(350,width)},height=${Math.max(320,height)}`)
      if(!w || w.closed)throw Error()
      const doc=w.document
      doc.title='ARTECNA · '+titolo
      doc.documentElement.lang='it'
      doc.body.style.margin='0'
      // Copy only the bundled panel rules. Do not copy scripts or app metadata.
      const style=doc.createElement('style')
      for(const sheet of Array.from(document.styleSheets)){
        try{for(const rule of Array.from(sheet.cssRules)){
          if(rule.cssText.includes('.qp-'))style.append(rule.cssText+'\n')
        }}catch{ /* unrelated cross-origin stylesheets */ }
      }
      doc.head.append(style)
      if(!doc.body || !style.sheet?.cssRules.length)throw Error()
      w.addEventListener('keydown',e=>{
        if(e.defaultPrevented||e.isComposing||e.altKey||
          (e.target as Element)?.closest?.('input,textarea,select,[contenteditable=true]'))return
        const k=new KeyboardEvent('keydown',{key:e.key,code:e.code,ctrlKey:e.ctrlKey,metaKey:e.metaKey,
          shiftKey:e.shiftKey,repeat:e.repeat,cancelable:true,bubbles:true})
        if(!document.body.dispatchEvent(k))e.preventDefault()
      })
      const child=w
      const closed=()=>{if(ref.current===child)rientra()}
      w.addEventListener('pagehide',closed,{once:true})
      w.opener=null
      ref.current=w
      setErrore(false)
      setPopup(w)
    } catch {
      w?.close()
      setErrore(true)
    }
  }
  return {popup,stacca,rientra,errore,vista}
}

export function GruppiPro({children,chiudi}:{children:ReactNode;chiudi:()=>void}){
  const [indice,cambia]=useState(1)
  const gruppi=['Vista','Disegno','Precisione','Misure','Stile','Cronologia']
  return <>
    <div className="qp-groups" role="group" aria-label="Gruppi strumenti">
      {gruppi.map((nome,i)=><button type="button" key={nome} aria-pressed={i===indice}
        onClick={e=>{cambia(i);const body=e.currentTarget.closest('.qp-content');if(body)body.scrollTop=0}}>
        {nome}
      </button>)}
    </div>
    {Children.toArray(children).map((child,i)=>
      <div key={gruppi[i]} className="qp-group" data-current={i===indice} onClick={e=>{
        if (!window.matchMedia('(max-width:760px)').matches || ![0,1,3].includes(i))return
        const target=e.target as Element
        if(target.closest('button[aria-pressed]'))chiudi()
      }}>{child}</div>)}
  </>
}
