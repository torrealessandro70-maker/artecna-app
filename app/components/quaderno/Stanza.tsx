'use client'
import {useMemo,useEffect,useRef,useState,type PointerEvent} from 'react'
import {paretiSnap,riferimento,type Riferimento} from './snapStanza'
import DueRampe from './DueRampe'
import GradiniAB from './GradiniAB'
import IndicatoreAngolo from './IndicatoreAngolo'
import {createPortal} from 'react-dom'
import {Move,Copy,ClipboardPaste,RotateCcw,Check,X} from 'lucide-react'
import {createCadLine,type CadEntity,type CadPoint as P,type CadLineEntity as Linea,type CadRectangleEntity as Rett} from '../../engines/cad/entities'
import type {CadScaleCalibration} from '../../engines/cad/scale-manager'
import {distanza} from './modificheLinee'
import {contorni,contiene,semplice,lati,type Contorno} from './perimetri'

type Forma=Linea|Rett
type Modo='Serie'|'Sposta'|'Incolla'|'Ruota'
type Props={
  snap:boolean;width:number;height:number;scala:CadScaleCalibration|null;elementi:CadEntity[]
  utilizzabile:(id:string)=>boolean;inizio?:Contorno
  appunti:(el:CadEntity[],taglia:boolean)=>void;chiudi:()=>void;applica:(originali:Forma[],nuove:Forma[],copia:boolean)=>void
}
const originali=(c:Contorno):Forma[]=>c.rettangolo?[c.rettangolo]:c.fonti
const numero=(s:string)=>/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(s.trim())?Number(s.replace(',','.')):NaN
const formato=(n:number)=>String(+n.toFixed(5)).replace('.',',')
const rad=Math.PI/180
const dist=(a:P,b:P)=>Math.hypot(a.x-b.x,a.y-b.y)
function centro(p:P[]){
  const x=p.map(q=>q.x),y=p.map(q=>q.y)
  return {x:(Math.min(...x)+Math.max(...x))/2,y:(Math.min(...y)+Math.max(...y))/2}
}
export function stanzaIn(p:P,elementi:CadEntity[],utilizzabile:Props['utilizzabile']){
  const utili=elementi.filter(e=>e.visible && !e.locked && e.selectable && utilizzabile(e.layerId))
  return contorni(utili.filter((e):e is Linea=>e.type==='line' && e.metadata?.legacyStrumento!=='freccia' && dist(e.start,e.end)>1e-6),
    utili.filter((e):e is Rett=>e.type==='rectangle' && !e.transform.rotation))
    .find(c=>contiene(c.punti,p)&&semplice(c.punti))
}
function lineaIn(p:P,tol:number,elementi:CadEntity[],utilizzabile:Props['utilizzabile']):Contorno|undefined{
  let linea:Linea|undefined
  for(const l of elementi){
    if(l.type!=='line'||l.metadata?.legacyStrumento==='freccia'||!l.visible||l.locked||!l.selectable||!utilizzabile(l.layerId)||dist(l.start,l.end)<1e-6)continue
    const d=distanza(l,p)
    if(d<tol){tol=d;linea=l}
  }
  if(linea)return {punti:[linea.start,linea.end],fonti:[linea]}
}
function trasforma(c:Contorno,p:P[],copia:boolean):Forma[]{
  const ora=new Date().toISOString()
  const date=copia?()=>({id:crypto.randomUUID(),createdAt:ora,updatedAt:ora}):()=>({updatedAt:ora})
  if(c.punti.length===2){
    const l=c.fonti[0]
    const metadata={...l.metadata}
    if(copia)delete metadata.stanzaId
    return [{...l,...date(),metadata,start:p[0],end:p[1]}]
  }
  const bordi=lati(p),r=c.rettangolo
  if(r){
    if(bordi.every(({start:a,end:b})=>Math.abs(a.x-b.x)<1e-7||Math.abs(a.y-b.y)<1e-7)){
      const xs=p.map(q=>q.x),ys=p.map(q=>q.y),x=Math.min(...xs),y=Math.min(...ys)
      return [{...r,...date(),transform:{...r.transform,x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y}}]
    }
    return bordi.map(s=>createCadLine({...s,stroke:r.stroke,layerId:r.layerId,metadata:r.metadata}))
  }
  const stanzaId=crypto.randomUUID()
  return bordi.map(({start,end},i)=>{
    const l=c.fonti[i]
    return {...l,...date(),metadata:{...l.metadata,stanzaId},...(dist(l.start,c.punti[i])<dist(l.end,c.punti[i])?{start,end}:{start:end,end:start})}
  })
}
export default function Stanza({appunti,snap,width,height,scala,elementi,utilizzabile,inizio,chiudi,applica}:Props){
  const [traPunti,automatico]=useState<boolean|'doppia'>(false)
  const Scala=traPunti==='doppia'?DueRampe:GradiniAB
  const [attiva,seleziona]=useState(inizio)
  const [memoria,copia]=useState<Contorno>()
  const [modo,cambia]=useState<Modo>('Sposta')
  const [misura,scrivi]=useState('0'),[angolo,orienta]=useState('0'),[rotazione,ruota]=useState('0')
  const [vettore,impostaVettore]=useState<P>()
  const [perno,fissa]=useState<P>()
  const [scegliPerno,scegli]=useState(false)
  const [base,prendi]=useState<P>()
  const [baseCopia,salvaBase]=useState<P>()
  const [scegliBase,chiediBase]=useState(false)
  const [numeroCopie,conta]=useState('2')
  const [asse,definisci]=useState<P[]|null>(null)
  const [cursore,punta]=useState<P>()
  const [bersaglio,indica]=useState<Riferimento>()
  const [agganciato,aggancia]=useState<Riferimento>()
  const [k,rapporto]=useState(1)
  const [msg,avvisa]=useState('')
  const drag=useRef<{p:P;id:number;gradi:number;preso:boolean;ancora?:P}|null>(null)
  const incolla=modo==='Incolla',gira=modo==='Ruota'
  const serie=modo==='Serie',duplica=incolla||serie
  const inAsse=asse!==null && asse.length<2
  const quantita=serie?Number(numeroCopie):1
  const numeroValido=Number.isInteger(quantita)&&quantita>=1&&quantita<=100
  const c=incolla?memoria:attiva
  const singola=c?.punti.length===2
  const pareti=useMemo(()=>paretiSnap(elementi,utilizzabile,new Set()),[elementi,utilizzabile])
  const altre=useMemo(()=>!c?[]:paretiSnap(elementi,utilizzabile,new Set(originali(c).map(l=>l.id))),[c,elementi,utilizzabile])
  const origine=c?centro(c.punti):{x:0,y:0}
  const presa=base??origine
  const fulcro=perno??origine
  const scalaM=scala && scala.pixelDistance>0 && scala.realDistance>0?
    scala.realDistance/scala.pixelDistance/({m:1,cm:100,mm:1000}[scala.unit]||1):0
  const d=numero(misura)/(scalaM||1),a=numero(angolo)*rad,t=numero(rotazione)*rad
  const unita=asse?.length===2?{x:(asse[1].x-asse[0].x)/dist(asse[0],asse[1]),y:(asse[1].y-asse[0].y)/dist(asse[0],asse[1])}:{x:Math.cos(a),y:-Math.sin(a)}
  const dx=vettore?.x??d*unita.x,dy=vettore?.y??d*unita.y
  const validi=[d,a,t].every(Number.isFinite)&&d>=0
  const dest=c && validi?c.punti.map(p=>{
    if(!gira)return {x:p.x+dx,y:p.y+dy}
    const x=p.x-fulcro.x,y=p.y-fulcro.y
    return {x:fulcro.x+dx+x*Math.cos(t)+y*Math.sin(t),y:fulcro.y+dy-x*Math.sin(t)+y*Math.cos(t)}
  }):[]
  const modificata=!!c && dest.some((p,i)=>dist(p,c.punti[i])>1e-6)
  const posizioni=serie && numeroValido && c && validi?Array.from({length:quantita},(_,i)=>
    c.punti.map(p=>({x:p.x+(i+1)*dx,y:p.y+(i+1)*dy}))):[dest]
  let errore=''
  if(c && originali(c).some(l=>!utilizzabile(l.layerId)||(!incolla&&!elementi.includes(l))))errore='Selezione cambiata o livello bloccato. Riseleziona.'
  else if(!numeroValido)errore='Inserisci da 1 a 100 copie'
  else if(!validi)errore='Controlla distanza e gradi'
  else if(posizioni.some(ps=>ps.some(p=>p.x< -1e-7||p.y< -1e-7||p.x>width+1e-7||p.y>height+1e-7)))errore='Fuori dal foglio. Riduci la distanza o cambia direzione.'
  else if(c && modificata && dest.length){
    const esclusi=new Set<CadEntity>(duplica?[]:originali(c))
    const altri=elementi.filter(e=>!esclusi.has(e) && e.visible && utilizzabile(e.layerId))
    const uguale=singola?altri.some(l=>l.type==='line' && posizioni.some(([a,b])=>
      (dist(l.start,a)<1e-5 && dist(l.end,b)<1e-5)||(dist(l.start,b)<1e-5 && dist(l.end,a)<1e-5))):contorni(altri.filter((e):e is Linea=>e.type==='line'),altri.filter((e):e is Rett=>e.type==='rectangle'))
      .some(b=>b.punti.length===dest.length && posizioni.some(ps=>ps.every(q=>b.punti.some(p=>dist(q,p)<1e-5))))
    if(uguale)errore=singola?'Linea già presente. Cambia posizione o passo.':'Perimetro già presente. Scegli un’altra posizione.'
  }
  const ok=!!c && !inAsse && !errore && !scegliPerno && !scegliBase && modificata
  function azzera(){
    conta('2');definisci(null);punta(undefined);prendi(undefined);chiediBase(false);indica(undefined);aggancia(undefined)
    drag.current=null;impostaVettore(undefined);scrivi('0');orienta('0');ruota('0');fissa(undefined);scegli(false);avvisa('')
  }
  function prepara(m:Modo){
    const conserva=!gira && m!=='Ruota' && (asse?.length===2||m==='Serie')
    azzera();cambia(m)
    if(conserva){definisci(asse?.length===2?asse:null);orienta(angolo);scrivi(misura);prendi(base)}
    if(m==='Incolla')prendi(baseCopia)
  }
  function gradini(){
    if(!c||!singola)return
    const [a,b]=c.punti
    // Normale al gradino, prima verso il basso o verso destra.
    let x=a.y-b.y,y=b.x-a.x
    if(y<0 || (y===0 && x<0)){x=-x;y=-y}
    azzera();cambia('Serie');conta('9');scrivi(scalaM?'0,30':'24')
    orienta(formato((Math.atan2(-y,x)/rad+360)%360))
    definisci([a,{x:a.x+x,y:a.y+y}])
  }
  function inverti(){
    if(asse?.length===2)definisci([asse[1],asse[0]])
    orienta(formato(((numero(angolo)||0)+180)%360))
    impostaVettore(undefined);aggancia(undefined)
  }
  function memorizza(){
    if(incolla||!attiva||originali(attiva).some(l=>!elementi.includes(l)))return
    appunti(originali(attiva),false);salvaBase(base);copia(structuredClone(attiva));avvisa('Copiata. Premi Incolla e indica la posizione.')
  }
  function conferma(){
    if(!ok||!c)return
    applica(originali(c),posizioni.flatMap(ps=>trasforma(c,ps,duplica)),duplica)
    seleziona(undefined);azzera();cambia('Sposta');avvisa(serie?'Serie creata · Tocca una copia per spostarla':incolla?'Copia inserita':'Modifica applicata')
  }
  useEffect(()=>{
    function tasti(e:KeyboardEvent){
      if((e.target as Element)?.closest?.('input,textarea,[contenteditable=true],select'))return
      if(traPunti){
        if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();automatico(false)}
        if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){automatico(false);azzera();cambia('Sposta');seleziona(undefined)}
        return
      }
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();chiudi();return}
      if(!e.ctrlKey&&!e.metaKey)return
      const k=e.key.toLowerCase()
      if(k==='x'&&attiva&&!incolla){
        e.preventDefault();e.stopImmediatePropagation()
        appunti(originali(attiva),true);copia(undefined);return
      }
      if(k==='c'&&attiva&&!incolla){e.preventDefault();e.stopImmediatePropagation();memorizza()}
      if(k==='v'&&memoria){e.preventDefault();e.stopImmediatePropagation();prepara('Incolla')}
      if(k==='z'||k==='y'){azzera();cambia('Sposta');seleziona(undefined)}
    }
    window.addEventListener('keydown',tasti,true)
    return ()=>window.removeEventListener('keydown',tasti,true)
  })
  function punto(e:PointerEvent<SVGSVGElement>){
    const r=e.currentTarget.getBoundingClientRect()
    return {x:(e.clientX-r.left)*width/r.width,y:(e.clientY-r.top)*height/r.height}
  }
  function sposta(x:number,y:number){
    impostaVettore({x,y})
    scrivi(formato(Math.hypot(x,y)*(scalaM||1)));orienta(formato((Math.atan2(-y,x)/rad+360)%360))
  }
  function tolleranza(e:PointerEvent<SVGSVGElement>){
    const scala=width/e.currentTarget.getBoundingClientRect().width
    rapporto(scala)
    return (e.pointerType==='touch'?18:11)*scala
  }
  function obiettivo(p:P,tol:number){
    return snap && c?riferimento(p,tol,duplica?pareti:altre):undefined
  }
  function sorgente(p:P,tol:number){
    return snap && c?riferimento(p,tol,altre,lati(c.punti)):undefined
  }
  function direttrice(){
    definisci(inAsse?null:[]);chiediBase(false);indica(undefined);aggancia(undefined)
    punta(undefined);impostaVettore(undefined);avvisa('')
  }
  function posiziona(p:P,b:P,tol:number){
    const q=obiettivo(p,tol)
    indica(undefined);aggancia(q)
    sposta((q??p).x-b.x,(q??p).y-b.y)
  }
  function inizia(e:PointerEvent<SVGSVGElement>){
    e.stopPropagation()
    if(!e.isPrimary || e.button!==0)return
    const p=punto(e)
    avvisa('')
    const tol=tolleranza(e)
    if(c && !gira){
      if(inAsse && asse){
        const q=(snap && riferimento(p,tol,pareti))||p
        if(asse.length && dist(asse[0],q)<1e-6){avvisa('Indica un secondo punto diverso');return}
        if(asse.length)orienta(formato((Math.atan2(asse[0].y-q.y,q.x-asse[0].x)/rad+360)%360))
        definisci([...asse,q]);punta(undefined);indica(undefined);return
      }
      if((asse?.length===2 || serie) && !scegliBase){
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current={p,id:e.pointerId,gradi:0,preso:false}
        return
      }
      if(singola && !scegliBase && !base && !incolla){
        const prossima=lineaIn(p,tol,elementi,utilizzabile)
        if(prossima && prossima.fonti[0]!==c.fonti[0]){
          seleziona(prossima);azzera()
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current={p,id:e.pointerId,gradi:0,preso:false}
          return
        }
      }
      const vertice=sorgente(p,tol)
      if(scegliBase || (!base && vertice)){
        const q=vertice??p
        if(asse?.length===2 || serie){
          chiediBase(false);indica(undefined);aggancia(undefined);prendi(q);return
        }
        azzera();prendi(q)
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current={p,id:e.pointerId,gradi:0,preso:false,ancora:q}
        return
      }
      if(base){
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current={p,id:e.pointerId,gradi:0,preso:false,ancora:base}
        posiziona(p,base,tol)
        return
      }
    }
    if(scegliPerno && c){
      const tol=12*width/e.currentTarget.getBoundingClientRect().width
      fissa(c.punti.find(q=>dist(q,p)<tol)??p);scegli(false);return
    }
    if(!incolla && !gira && (!c || !contiene(c.punti,p) && !contiene(dest,p))){
      const scelta=lineaIn(p,tol,elementi,utilizzabile)??stanzaIn(p,elementi,utilizzabile)
      seleziona(scelta);azzera()
      if(!scelta){avvisa('Tocca una linea o dentro una stanza');return}
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current={p,id:e.pointerId,gradi:numero(rotazione)||0,preso:false}
    if(incolla)posiziona(p,origine,tol)
  }
  function muovi(e:PointerEvent<SVGSVGElement>){
    const g=drag.current
    if(!c||!e.isPrimary)return
    const p=punto(e),tol=tolleranza(e)
    if(!g){
      if(inAsse){
        const pt=snap?riferimento(p,tol,pareti):undefined
        indica(pt);punta(pt??p)
      }else if(!gira && (!asse || scegliBase))indica(!scegliBase && base?obiettivo(p,tol):sorgente(p,tol))
      return
    }
    if(g.id!==e.pointerId)return
    if(!g.preso && dist(g.p,p)<3*width/e.currentTarget.getBoundingClientRect().width)return
    g.preso=true
    if(asse?.length===2){
      const proiezione=(p.x-g.p.x)*unita.x+(p.y-g.p.y)*unita.y
      scrivi(formato(Math.max(0,proiezione)*(scalaM||1)));impostaVettore(undefined)
      return
    }
    if(gira){
      const ang=(q:P)=>Math.atan2(fulcro.y-q.y,q.x-fulcro.x)/rad
      const delta=ang(p)-ang(g.p)
      ruota(formato(g.gradi+((delta+540)%360-180)))
    }else{
      if(g.ancora||incolla)posiziona(p,g.ancora??origine,tol)
      else sposta(p.x-g.p.x,p.y-g.p.y)
    }
  }
  if(traPunti && c && singola && elementi.includes(c.fonti[0]) && utilizzabile(c.fonti[0].layerId))
    return <Scala modello={c.fonti[0]} {...{width,height,scalaM,pareti,snap}}
      esci={()=>automatico(false)} applica={nuove=>{
        applica([],nuove,true);automatico(false);azzera();seleziona(undefined);cambia('Sposta')
        avvisa('Scala creata · Tocca una linea per modificarla')
      }}/>
  const poligono=(ps:P[])=>ps.map(p=>p.x+','+p.y).join(' ')
  const colore=errore?'#d02342':'#00865b'
  const mirino=bersaglio??agganciato
  const simbolo=mirino?.tipo==='Punto medio'?'M0 -10 L10 8 H-10 Z':mirino?.tipo==='Intersezione'?'M-8 -8 L8 8 M-8 8 L8 -8':'M-9 -9 H9 V9 H-9 Z'
  const fineAsse=asse?.[1]??cursore
  const direzione=asse?.[0]&&fineAsse?Math.atan2(fineAsse.y-asse[0].y,fineAsse.x-asse[0].x)*180/Math.PI:0
  const guida=inAsse?(asse?.length?'Indica il secondo punto nel verso desiderato':'Indica il primo punto della direttrice'):!c?'Tocca una linea o dentro una stanza':scegliPerno?'Tocca un vertice o un punto':gira?'Trascina attorno al perno o inserisci i gradi':
    scegliBase?'Scegli spigolo, punto medio o intersezione':
    serie && singola?(modificata&&numeroValido?`1 + ${quantita} = ${quantita+1} linee · Sviluppo ${formato(numero(misura)*quantita)} ${scalaM?'m':'px'}`:'Indica passo e copie, poi premi Applica'):
    serie?'Trascina o digita il passo · Copie oltre l’originale':
    asse?'Trascina lungo l’asse o digita la distanza':
    base?(agganciato?agganciato.tipo+' · Applica per confermare':snap?'Indica il punto di arrivo':'Indica la destinazione · Snap disattivato'):
    singola&&!incolla?'Scegli Gradini, Serie lineare o Direttrice':
    incolla?'Tocca dove posare il centro o indica lo spostamento':'Trascina o digita · 0° → 90° ↑'
  return <>
    <svg aria-label="Trasforma stanza" width={width} height={height} style={{position:'absolute',inset:0,zIndex:55,cursor:gira?'crosshair':'move',touchAction:'none'}}
      onPointerLeave={()=>indica(undefined)} onPointerDown={inizia} onPointerMove={muovi} onPointerUp={e=>{muovi(e);drag.current=null}}
      onPointerCancel={()=>{drag.current=null}} onClick={e=>e.stopPropagation()}>
      <g pointerEvents="none">
        {c && <polyline strokeLinecap="round" points={poligono(singola?c.punti:[...c.punti,c.punti[0]])} fill="#1675df" fillOpacity={.11} stroke="#1264ca" strokeWidth={3} vectorEffect="non-scaling-stroke"/>}
        {asse?.[0] && <circle cx={asse[0].x} cy={asse[0].y} r={5*k} fill="#e6760b"/>}
        {asse?.[0] && fineAsse && <line data-asse="" x1={asse[0].x} y1={asse[0].y} x2={fineAsse.x} y2={fineAsse.y} stroke="#dc7107" strokeWidth={3*k} strokeDasharray={6*k+' '+3*k}/>}
        {asse?.[0] && fineAsse && <path transform={`translate(${fineAsse.x} ${fineAsse.y}) rotate(${direzione}) scale(${k})`} d="M1 0 L-12 -6 L-12 6 Z" fill="#dc7107"/>}
        {serie && modificata && posizioni.slice(1).map((ps,i)=><polygon key={i} data-copia={i+2} points={poligono(ps)} fill={colore} fillOpacity={.1} stroke={colore} strokeWidth={3*k}/>)}
        {modificata && <polygon data-destinazione="" points={poligono(dest)} fill={colore} fillOpacity={.12} stroke={colore} strokeWidth={4} vectorEffect="non-scaling-stroke"/>}
        {c && gira && <g transform={`translate(${fulcro.x} ${fulcro.y})`}><circle r={7} fill="#f58920" stroke="white" strokeWidth={2}/><path d="M-12 0H12 M0 -12V12" stroke="#923800" strokeWidth={1.5}/></g>}
        {c && !gira && modificata && <line x1={presa.x} y1={presa.y} x2={presa.x+dx*posizioni.length} y2={presa.y+dy*posizioni.length} stroke="#116496" strokeDasharray="5 4" strokeWidth={2}/>}
        {c && gira && <IndicatoreAngolo nome="Ruota" gradi={numero(rotazione)} p={fulcro} k={k} width={width}/>}
        {c && !gira && !base && c.punti.map((q,i)=><circle key={i} cx={q.x} cy={q.y} r={(scegliBase?6:4)*k} fill="white" stroke="#1264ca" strokeWidth={2*k}/>)}
        {c && !gira && snap && !base && lati(c.punti).slice(0,c.punti.length===2?1:c.punti.length).map(({start:a,end:b},i)=><path key={i} d="M0 -5 L5 4 H-5 Z" transform={`translate(${(a.x+b.x)/2} ${(a.y+b.y)/2}) scale(${k})`} fill="white" stroke="#1264ca" strokeWidth={1.6}/>)}
        {base && <circle data-presa="" cx={base.x} cy={base.y} r={7*k} fill="#ef7700" stroke="white" strokeWidth={2*k}/>}
        {!gira && snap && mirino && <g data-aggancio={mirino.tipo} transform={`translate(${mirino.x} ${mirino.y}) scale(${k})`}>
          <path d={simbolo} stroke="white" strokeWidth={5} fill="none"/>
          <path d={simbolo} stroke="#00794c" strokeWidth={3} fill="none"/>
          <circle r={3} fill="#00794c"/>
          <text y={-16} textAnchor="middle" stroke="white" strokeWidth={4} paintOrder="stroke" fill="#00663b" fontSize={14} fontWeight={700}>{mirino.tipo}</text>
        </g>}
      </g>
    </svg>
    {createPortal(<div className="qp-stanza" data-attiva={!!c} role="group" aria-label="Azioni stanza">
      <div role="status"><b>{singola?'Linea':c?c.punti.length+' lati':'Seleziona'}</b> {errore||msg||guida}</div>
      <section>
        {attiva && <><button type="button" aria-pressed={modo==='Sposta'} onClick={()=>prepara('Sposta')}><Move/>Sposta</button>
        <button type="button" disabled={incolla} onClick={memorizza}><Copy/>Copia</button></>}
        {memoria && <button type="button" aria-pressed={incolla} onClick={()=>prepara('Incolla')}><ClipboardPaste/>Incolla</button>}
        {attiva && <button type="button" aria-pressed={gira} onClick={()=>prepara('Ruota')}><RotateCcw/>Ruota</button>}
        <button type="button" aria-label="Fine stanza" onClick={chiudi}><X/></button>
      </section>
      {c && !gira && <section className="qp-direttrice">
        {singola && !serie && !incolla && <button className="qp-gradini" type="button" onClick={gradini}>Gradini</button>}
        {singola && serie && <button className="qp-gradini" type="button" onClick={()=>automatico('doppia')}>Scala L / U</button>}
        {singola && serie && <button className="qp-gradini" type="button" onClick={()=>automatico(true)}>Da punto a punto</button>}
        <button type="button" aria-pressed={inAsse} onClick={direttrice}>{inAsse?'Annulla asse':'Direttrice'}</button>
        {asse?.length===2 && <button type="button" onClick={()=>{definisci(null);avvisa('')}}>Libera asse</button>}
        {(asse?.length===2 || serie) && !inAsse && <button type="button" onClick={inverti}>Inverti</button>}
        {attiva && <button type="button" aria-pressed={serie} onClick={()=>prepara(serie?'Sposta':'Serie')}>Serie lineare</button>}
        {serie && <label>Copie <input aria-label="Copie" inputMode="numeric" value={numeroCopie} onFocus={e=>e.target.select()} onChange={e=>conta(e.target.value)}/></label>}
      </section>}
      {c && <section onKeyDown={e=>{if(e.key==='Enter' && e.target instanceof HTMLInputElement){e.preventDefault();conferma()}}}>
        {gira?<><button type="button" aria-pressed={scegliPerno} onClick={()=>scegli(!scegliPerno)}>Perno</button>
          <label>Rotazione <input aria-label="Rotazione" value={rotazione} onFocus={e=>e.target.select()} onChange={e=>ruota(e.target.value)}/>°</label>
          <button type="button" aria-label="Ruota di 90 gradi" onClick={()=>ruota(formato((numero(rotazione)||0)+90))}>+90°</button></>:
          <><button type="button" aria-pressed={scegliBase} disabled={inAsse} onClick={()=>{const prossimo=!scegliBase;if(!asse&&!serie)azzera();chiediBase(prossimo)}}>Presa</button><label>{serie?'Passo':'Distanza'} <input aria-label={serie?'Passo':'Distanza'} inputMode="decimal" value={misura} onFocus={e=>e.target.select()} onChange={e=>{aggancia(undefined);indica(undefined);impostaVettore(undefined);scrivi(e.target.value)}}/>{scalaM?'m':'px'}</label>
          <label>Direzione <input aria-label="Direzione" readOnly={!!asse} value={angolo} onFocus={e=>e.target.select()} onChange={e=>{aggancia(undefined);indica(undefined);impostaVettore(undefined);orienta(e.target.value)}}/>°</label></>}
        <button type="button" disabled={!ok} onClick={conferma}><Check/>Applica</button>
      </section>}
    </div>,document.body)}
  </>
}
