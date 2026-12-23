'use client'

import {useEffect,useLayoutEffect,useMemo,useRef,useState,type PointerEvent} from 'react'
import {createPortal} from 'react-dom'
import {Check,Copy,ClipboardPaste,Move,Undo2,X,MoveVertical} from 'lucide-react'
import {createCadLine,createCadDimension,type CadPoint as Point,type CadEntity,type CadDimensionEntity,type CadLineEntity} from '../../engines/cad/entities'
import type { SnapPoint } from '../../engines/cad/snap/types'
import {getEntitySnapPoints} from '../../engines/cad/snap/providers'
import {applyOrtho} from '../../engines/cad/ortho'
import {applyPolar} from '../../engines/cad/polar'
import {applyGridSnap} from '../../engines/cad/grid'
import type {CadScaleCalibration} from '../../engines/cad/scale-manager'

type Segmento=CadLineEntity|CadDimensionEntity
type Props={
  appunti:(el:CadEntity[],taglia:boolean)=>void
  modo:'line'|'dimension'; width:number; height:number
  sorgenti:CadEntity[]; elementi:CadEntity[]; selezione:string|null
  livello:string; utilizzabile:(id:string)=>boolean
  scala:CadScaleCalibration|null; orto:boolean; polare:boolean; snap:boolean; griglia:number
  colore:string; spessore:number
  salva:(s:Segmento,inizio:boolean)=>void
  seleziona:(id:string)=>void
  pagina:(p:Point)=>string|undefined
}
type Gesto={aggancio?:SnapPoint;origine:Point;dito:number;giu:Point;secondo:boolean;oggetto?:Segmento;azione?:'sposta'|'incolla'|'scosta'}
type Vista={aggancio?:SnapPoint;start:Point;end:Point;verticale?:Point;orizzontale?:Point}
const distanza=(a:Point,b:Point)=>Math.hypot(b.x-a.x,b.y-a.y)
const segmento=(e:CadEntity):e is Segmento=>e.type==='dimension'||(e.type==='line' && e.metadata?.legacyStrumento!=='freccia')
const formato=(n:number)=>n.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:4,useGrouping:false})
function trasla(s:Segmento,dx:number,dy:number):Segmento{
  const cambia=(p:Point)=>({x:p.x+dx,y:p.y+dy})
  return {...s,start:cambia(s.start),end:cambia(s.end)}
}
function mostrato(s:Segmento){
  if(s.type==='line'||!s.offset)return s
  const k=s.offset/(distanza(s.start,s.end)||1)
  return trasla(s,(s.start.y-s.end.y)*k,(s.end.x-s.start.x)*k)
}
function interno(s:Segmento,p:Point,tol:number){
  const {start:a,end:b}=mostrato(s)
  const dx=b.x-a.x,dy=b.y-a.y
  const t=((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)
  return t>0 && t<1 && Math.min(distanza(a,p),distanza(b,p))>tol &&
    distanza({x:a.x+t*dx,y:a.y+t*dy},p)<tol
}

const nomiSnap = {
  endpoint:'Estremità', midpoint:'Punto medio', intersection:'Intersezione',
  center:'Centro', grid:'Griglia', perpendicular:'Perpendicolare',
}

function Segnale({punto,k,fisso,touch,destra,basso}:{
  punto:SnapPoint;k:number;fisso:boolean;touch:boolean;destra:boolean;basso:boolean
}){
  const nome=nomiSnap[punto.type]
  const w=nome.length*7+22
  const path=punto.type==='midpoint'?'M0 -10 L10 8 H-10 Z':
    punto.type==='intersection'?'M-8 -8 L8 8 M-8 8 L8 -8':
    punto.type==='center'?'M-9 0 A9 9 0 1 1 9 0 A9 9 0 1 1 -9 0':'M-8 -8 H8 V8 H-8 Z'
  const x=destra?-w-14:14,y=basso?18:touch?-72:-39
  return <g pointerEvents="none" data-snap-iniziale={punto.type} data-fisso={fisso}
    transform={`translate(${punto.x} ${punto.y}) scale(${k})`}>
    <path d={path} fill="none" stroke="white" strokeWidth={5}/>
    <path d={path} fill="none" stroke="#008047" strokeWidth={2.8}/>
    <circle r={2.8} fill="#008047" stroke="white"/>
    {!fisso && <g transform={`translate(${x} ${y})`}>
      <rect width={w} height={25} rx={6} fill="#00643e" stroke="white"/>
      <text x={w/2} y={17} textAnchor="middle" fill="white" fontSize={13} fontWeight={650}>{nome}</text>
    </g>}
  </g>
}

export default function TracciaRapida(p:Props){
  const svg=useRef<SVGSVGElement>(null)
  const input=useRef<HTMLInputElement>(null)
  const [puntatore,punta]=useState<Point|null>(null)
  const tocco=useRef(false)
  const gesto=useRef<Gesto|null>(null)
  const [vista,mostra]=useState<Vista|null>(null)
  const [riferimento,memorizza]=useState<Vista|null>(null)
  const [scelta,scegli]=useState<Gesto['azione']>()
  const [copia,copiaInMemoria]=useState<Segmento|null>(null)
  const [avviso,avvisa]=useState('')
  const [edit,modifica]=useState<{base:Segmento}|null>(null)
  const [valore,scrivi]=useState('')
  const [errato,errore]=useState(false)
  const modificata=useRef(false)
  const [pos,sposta]=useState({x:0,y:0})
  const scala=p.scala && p.scala.pixelDistance>0 && p.scala.realDistance>0 ?
    p.scala.realDistance/p.scala.pixelDistance/({m:1,cm:100,mm:1000}[p.scala.unit]||1) : 0
  const unita=scala?'m':'px'
  const visibile=(e:CadEntity)=>e.visible&&!e.locked&&e.selectable&&p.utilizzabile(e.layerId)
  const selezionato=p.elementi.find(e=>e.id===p.selezione && e.type===p.modo && visibile(e))
  const corrente=selezionato && segmento(selezionato)?selezionato:null
  const punti=useMemo<SnapPoint[]>(()=>{
    if(!p.snap)return []
    const entities=p.sorgenti.filter(e=>e.visible&&!e.locked&&e.selectable&&p.utilizzabile(e.layerId))
    return entities.flatMap(e=>e.type==='dimension'?
      [e.start,e.end].map(pt=>({...pt,entityId:e.id,priority:100,type:'endpoint' as const})):getEntitySnapPoints(e,{entities}))
  },[p.snap,p.sorgenti,p.utilizzabile])
  const rapporto=()=>p.width/(svg.current?.getBoundingClientRect().width||p.width)
  function punto(e:PointerEvent<SVGSVGElement>){
    const r=e.currentTarget.getBoundingClientRect()
    return {x:(e.clientX-r.left)*p.width/r.width,y:(e.clientY-r.top)*p.height/r.height}
  }
  function allinea(raw:Point,start?:Point,ignora?:string):Vista{
    const toll=8*rapporto()
    let x=raw.x,y=raw.y,verticale:Point|undefined,orizzontale:Point|undefined
    let vicino:typeof punti[number]|undefined, min=toll*1.35
    for(const pt of punti){
      if(ignora && pt.entityId===ignora)continue
      const d=distanza(pt,raw)
      if(d<min || (d===min && vicino && pt.priority>vicino.priority)){vicino=pt;min=d}
    }
    if(vicino){x=vicino.x;y=vicino.y}
    else{
      if(p.griglia)({x,y}=applyGridSnap(raw,p.griglia))
      if(start && p.orto)({x,y}=applyOrtho(start,{x,y}))
      else if(start && p.polare)({x,y}=applyPolar(start,{x,y}))
      if(p.snap && start){
        // Do not pull a short local stroke onto the axis of a distant wall.
        const raggio=Math.max(150*rapporto(),distanza(start,raw)*2)
        let mx=Infinity,my=Infinity
        const base={x,y}
        for(const pt of punti){
          if(ignora && pt.entityId===ignora)continue
          const dx=Math.abs(base.x-pt.x),dy=Math.abs(base.y-pt.y)
          const costoX=dx+dy*0.003,costoY=dy+dx*0.003
          if(dx<toll && dy>toll && dy<=raggio && costoX<mx){mx=costoX;verticale=pt}
          if(dy<toll && dx>toll && dx<=raggio && costoY<my){my=costoY;orizzontale=pt}
        }
        if(Math.abs(base.x-start.x)<toll){x=start.x;verticale=undefined}
        if(Math.abs(base.y-start.y)<toll){y=start.y;orizzontale=undefined}
        if(verticale)x=verticale.x
        if(orizzontale)y=orizzontale.y
        if(start && p.orto){
          if(base.x===start.x){x=start.x;verticale=undefined}
          if(base.y===start.y){y=start.y;orizzontale=undefined}
        }
      }
    }
    return {start:start??{x,y},end:{x,y},verticale,orizzontale,aggancio:vicino}
  }
  function inizio(raw:Point){
    const base=allinea(raw)
    // The selected segment still has a drag handle along its body.
    if(base.aggancio?.type==='midpoint' && base.aggancio.entityId===corrente?.id &&
      corrente && interno(corrente,raw,8*rapporto()))return {...base,aggancio:undefined}
    return base
  }
  function chiudi(){
    punta(null);modifica(null);memorizza(null);errore(false);avvisa('');gesto.current=null;mostra(null);scegli(undefined)
  }
  function apri(s:Segmento,x:number,y:number,nuovo:boolean){
    sposta({x,y});scrivi(formato(distanza(s.start,s.end)*(scala||1)))
    modificata.current=nuovo;modifica({base:s});errore(false);avvisa('')
  }
  useLayoutEffect(()=>{if(edit){input.current?.focus({preventScroll:true});input.current?.select()}},[edit])
  function misura(s:Segmento,n:number):Segmento{
    if(s.type!=='dimension')return s
    const unit=s.unit||'m'
    const v=n*(unit==='mm'?1000:unit==='cm'?100:1)
    return {...s,measuredValue:v,unit,metadata:{...s.metadata,title:formato(v)+' '+unit}}
  }
  function digita(testo:string){
    scrivi(testo)
    if(!edit || !corrente || edit.base.id!==corrente.id)return
    const n=Number(testo.trim().replace(',','.'))
    const s=edit.base
    const k=n/(scala||1)/distanza(s.start,s.end)
    if(!/^\s*\d*[.,]?\d*\s*$/.test(testo)||!Number.isFinite(k)||k<=0){
      errore(true);return
    }
    errore(false)
    const end={x:s.start.x+(s.end.x-s.start.x)*k,y:s.start.y+(s.end.y-s.start.y)*k}
    memorizza(null)
    p.salva(misura({...s,end},n),!modificata.current)
    modificata.current=true
  }
  function annulla(){
    if(edit && corrente?.id===edit.base.id)p.salva(edit.base,false)
    chiudi()
  }
  function copiaOra(){
    if(!corrente)return
    p.appunti([corrente],false);copiaInMemoria(structuredClone(corrente));chiudi();avvisa('Copiato · scegli Incolla e tocca la destinazione')
  }
  function prepara(tipo:Gesto['azione']){
    chiudi();scegli(tipo)
    avvisa(tipo==='scosta'?'Indica la distanza dalla linea di misura':'Tocca il nuovo punto iniziale')
  }
  useEffect(()=>{
    function tasti(e:KeyboardEvent){
      if(!svg.current?.getClientRects().length)return
      const target=e.target as HTMLElement
      if(target.closest?.('input,textarea,select,[contenteditable=true]') && !(target===input.current && e.key==='Escape'))return
      if(e.key==='Escape'&&(edit||gesto.current||scelta)){e.preventDefault();e.stopPropagation();annulla();return}
      if(!(e.ctrlKey||e.metaKey))return
      const key=e.key.toLowerCase()
      if(key==='c' && corrente){e.preventDefault();e.stopPropagation();copiaOra()}
      else if(key==='v' && copia){e.preventDefault();e.stopPropagation();prepara('incolla')}
      else if(key==='z'||key==='y')chiudi()
    }
    window.addEventListener('keydown',tasti,true)
    return ()=>window.removeEventListener('keydown',tasti,true)
  })
  function inizia(e:PointerEvent<SVGSVGElement>){
    if(!e.isPrimary){chiudi();return}
    if(e.button!==0)return
    if(errato){input.current?.focus();return}
    const raw=punto(e), tol=8*rapporto()
    modifica(null);memorizza(null);avvisa('')
    const precedente=gesto.current
    tocco.current=e.pointerType==='touch'
    punta(null)
    const base=inizio(raw)
    const hit=precedente||base.aggancio?undefined:p.elementi.slice().reverse().find(s=>s.type===p.modo&&segmento(s)&&visibile(s)&&interno(s,raw,tol))
    const oggetto=scelta==='incolla'?copia:scelta?corrente:hit&&segmento(hit)?hit:null
    if(!oggetto && !p.utilizzabile(p.livello)){avvisa('Scegli un livello visibile e sbloccato');return}
    if(!scala && p.modo==='dimension'&&!oggetto){avvisa('Prima imposta la scala con due punti noti');return}
    e.currentTarget.setPointerCapture(e.pointerId)
    const origine=precedente?.origine??base.end
    const aggancio=precedente?precedente.aggancio:base.aggancio
    gesto.current={aggancio,origine,giu:raw,dito:e.pointerId,secondo:!!precedente,oggetto:oggetto??undefined,azione:scelta}
    if(oggetto && scelta!=='incolla')p.seleziona(oggetto.id)
    mostra(calcola(gesto.current,raw).v)
  }
  function calcola(g:Gesto,raw:Point){
    const s=g.oggetto
    if(!s)return {v:allinea(raw,g.origine)}
    if(g.azione==='scosta'&&s.type==='dimension'){
      const offset=((raw.y-s.start.y)*(s.end.x-s.start.x)-(raw.x-s.start.x)*(s.end.y-s.start.y))/distanza(s.start,s.end)
      const next={...s,offset}
      return {v:mostrato(next),next}
    }
    const a=allinea(g.azione?raw:{x:s.start.x+raw.x-g.giu.x,y:s.start.y+raw.y-g.giu.y},undefined,g.azione==='incolla'?undefined:s.id)
    const next=trasla(s,a.end.x-s.start.x,a.end.y-s.start.y)
    return {v:{...a,...mostrato(next)},next}
  }
  function muovi(e:PointerEvent<SVGSVGElement>){
    const g=gesto.current
    if(!g && !scelta && e.pointerType!=='touch' && !e.buttons){
      const raw=punto(e)
      punta(p.snap && inizio(raw).aggancio ? raw : null)
      return
    }
    if(g && (g.dito===e.pointerId||g.dito===-1))mostra(calcola(g,punto(e)).v)
    else if(!g && scelta && (scelta==='incolla'?copia:corrente)){
      const raw=punto(e)
      mostra(calcola({origine:raw,giu:raw,dito:-1,secondo:false,azione:scelta,oggetto:(scelta==='incolla'?copia:corrente)!},raw).v)
    }
  }
  function fine(e:PointerEvent<SVGSVGElement>){
    const g=gesto.current
    if(!g||g.dito!==e.pointerId)return
    const raw=punto(e), click=distanza(raw,g.giu)<4*rapporto()
    if(!g.oggetto&&!g.secondo&&click){g.dito=-1;return}
    const {v,next}=calcola(g,raw)
    chiudi()
    if(g.oggetto && !g.azione && click){apri(g.oggetto,e.clientX,e.clientY,false);return}
    if(distanza(v.start,v.end)<0.001)return
    const layerId=next?.layerId??p.livello
    if(!p.utilizzabile(layerId)){avvisa('Livello non modificabile');return}
    let s:Segmento
    if(next){
      s=g.azione==='incolla'?{...next,id:crypto.randomUUID(),createdAt:new Date().toISOString()}:next
    }else{
      const {start,end}=v
      s=p.modo==='line'?createCadLine({start,end,layerId,stroke:{color:p.colore,width:p.spessore}}):
        misura(createCadDimension({start,end,offset:0,layerId,stroke:{color:'#2563eb',width:2,dashArray:[6,4]}}),distanza(start,end)*scala)
    }
    s={...s,metadata:{...s.metadata,workspacePageId:p.pagina(s.start)}}
    p.salva(s,true)
    if(!next){memorizza(v);apri(s,e.clientX,e.clientY,true)}
  }
  const k=rapporto(),a=vista?.start,b=vista?.end
  const guida=vista||riferimento
  const origine=gesto.current
  const riferimentoSnap=origine && !origine.oggetto ? origine.aggancio :
    puntatore && !scelta ? inizio(puntatore).aggancio : undefined
  const indicatore=p.snap && riferimentoSnap && punti.find(pt=>pt.x===riferimentoSnap.x &&
    pt.y===riferimentoSnap.y && pt.entityId===riferimentoSnap.entityId && pt.type===riferimentoSnap.type)
  const schermo=indicatore?svg.current?.getBoundingClientRect():null
  const fisso=!!(origine && vista && distanza(vista.start,vista.end)>14*k)
  const editing=edit && edit.base.id===corrente?.id
  const mobile=typeof window!=='undefined'&&window.innerWidth<760
  return <>
    <svg ref={svg} aria-label="Tracciamento rapido" width={p.width} height={p.height}
      style={{position:'absolute',inset:0,zIndex:55,cursor:'crosshair',touchAction:'none',overflow:'visible'}}
      onPointerLeave={()=>punta(null)} onPointerDown={inizia} onPointerMove={muovi} onPointerUp={fine} onPointerCancel={chiudi}>
      {guida && <g pointerEvents="none">
        {[guida.orizzontale,guida.verticale].map((q,i)=>q&&<g key={i} data-guida={i?'verticale':'orizzontale'}>
          <line x1={q.x} y1={q.y} x2={guida.end.x} y2={guida.end.y} stroke="#dd5807" strokeWidth={1.6*k} strokeDasharray={`${6*k} ${4*k}`}/>
          <circle cx={q.x} cy={q.y} r={4*k} fill="#dd5807"/></g>)}
      </g>}
      {vista && a && b && <g pointerEvents="none">
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#075ed5" strokeWidth={2*k}/>
        <circle cx={b.x} cy={b.y} r={5*k} stroke="#075ed5" strokeWidth={2*k} fill="white"/>
        <text x={(a.x+b.x)/2} y={(a.y+b.y)/2-12*k} fontSize={15*k} textAnchor="middle" fill="#064683" stroke="white" strokeWidth={4*k} paintOrder="stroke">{formato(distanza(a,b)*(scala||1))} {unita}</text>
      </g>}
      {indicatore && schermo && <Segnale punto={indicatore} k={k} fisso={fisso}
        touch={!!origine && tocco.current}
        destra={schermo.left+indicatore.x/k>Math.min(window.innerWidth,schermo.right)-148}
        basso={indicatore.y/k<80 || schermo.top+indicatore.y/k<84}/>}
    </svg>
    {typeof document!=='undefined' && (editing||corrente||copia||avviso) && createPortal(
      <div className="qr-misura" data-print-ui="true" style={editing&&!mobile?{
        left:Math.max(8,Math.min(window.innerWidth-404,pos.x+16)),top:Math.max(8,Math.min(window.innerHeight-90,pos.y+30))}:{}}
        onPointerDown={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
        {editing&&<>
          <input ref={input} inputMode="decimal" aria-label="Misura immediata" aria-invalid={errato}
            value={valore} onChange={e=>digita(e.target.value)}
            onKeyDown={e=>{if(e.key==='Enter'&&!errato){e.preventDefault();chiudi()}}}/>
          <b>{unita}</b>
          <button type="button" aria-label="Conferma misura" disabled={errato} onClick={chiudi}><Check/></button>
          <button type="button" aria-label="Ripristina misura" onClick={annulla}><Undo2/></button>
        </>}
        {corrente&&!scelta&&<>
          <button type="button" title="Copia" aria-label="Copia" onClick={copiaOra}><Copy/></button>
          <button type="button" title="Sposta dal punto iniziale" aria-label="Sposta segmento" onClick={()=>prepara('sposta')}><Move/></button>
          {corrente.type==='dimension'&&<button type="button" title="Scosta quota" aria-label="Scosta quota" onClick={()=>prepara('scosta')}><MoveVertical/></button>}
        </>}
        {copia&&!scelta&&<button type="button" title="Incolla" aria-label="Incolla" onClick={()=>prepara('incolla')}><ClipboardPaste/></button>}
        {scelta&&<button type="button" aria-label="Annulla operazione" onClick={chiudi}><X/></button>}
        {(errato||avviso)&&<span role="status">{errato?'Inserisci una misura positiva':avviso}</span>}
      </div>,document.body)}
  </>
}
