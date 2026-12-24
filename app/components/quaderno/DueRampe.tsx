'use client'
import { IconaApp } from '../../design/IconaApp'
import {assiScala,misuraScala,ripartisci} from './scalaTrePunti'
import {riferimento} from './snapStanza'
import {useState,type PointerEvent} from 'react'
import {createPortal} from 'react-dom'
import type {CadPoint as P,CadLineEntity as Linea} from '../../engines/cad/entities'
import type {Tratto} from './modificheLinee'
import {lati} from './perimetri'

type Props={snap:boolean;width:number;height:number;modello:Linea;pareti:Tratto[];scalaM:number;esci:()=>void;applica:(s:Linea[])=>void}
const num=(s:string)=>/^\d+([.,]\d+)?$/.test(s.trim())?Number(s.replace(',','.')):NaN
const fmt=(x:number)=>x.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2})
const dist=(a:P,b:P)=>Math.hypot(a.x-b.x,a.y-b.y)
function calcola(h:number,sviluppo:number,comune:boolean){
  if(!(h>0&&sviluppo>0&&Number.isFinite(h+sviluppo)))return
  // Il pianerottolo e il piano finale sostituiscono le ultime due pedate.
  return Array.from({length:99},(_,i)=>{
    const n=i+4,a=h*100/n,p=sviluppo*100/(n-2),r=2*a+p
    return {n,a,p,r}
  }).filter(c=>c.p>=(comune?30:25)-1e-7&&c.r>=62-1e-7&&c.r<=64+1e-7)
    .sort((a,b)=>Math.abs(a.r-63)-Math.abs(b.r-63))[0]
}
export default function DueRampe({snap,width,height,modello,pareti,scalaM,esci,applica}:Props){
  const [u,forma]=useState(false),[rotazione,inverti]=useState(1),[senso,direzione]=useState(1)
  const [quota,altera]=useState('2,80'),[lunghezza,modifica]=useState('4,50'),[comune,uso]=useState(false)
  const [scambio,scambia]=useState(false)
  const [tre,modo]=useState(false),[punti,fissa]=useState<P[]>([])
  const [mirino,mira]=useState<(P&{tipo?:string})>()
  const [accetto,accetta]=useState(false),[alto,sposta]=useState(false)
  const [k,zoom]=useState(1)
  const [A,B,C]=punti
  const w=dist(modello.start,modello.end),larghezza=w*scalaM
  const h=num(quota)
  const assi=A&&B?assiScala(A,B,larghezza,scalaM):undefined
  const m=tre&&C?misuraScala(A,B,C,larghezza,scalaM,u):undefined
  const stima=m?ripartisci(m,h,larghezza,u,comune):undefined
  const r=tre?stima:calcola(h,num(lunghezza),comune)
  const n1=stima?.n1??(r?(scambio?Math.floor:Math.ceil)(r.n/2):0),n2=r?r.n-n1:0
  const passo=r&&scalaM?r.p/100/scalaM:0,l1=(n1-1)*passo,l2=(n2-1)*passo
  const s=(l1+l2)*scalaM
  const giro=tre?m?.lato??1:rotazione,verso=tre?1:senso
  const origine=tre&&assi?assi.origine:modello.start
  const tx=tre&&assi?assi.ux:(modello.end.x-modello.start.x)/w
  const ty=tre&&assi?assi.uy:(modello.end.y-modello.start.y)/w
  const p=(x:number,y:number):P=>({x:origine.x+x*tx-y*ty*verso,y:origine.y+x*ty+y*tx*verso})
  const dx=giro*verso
  const x=dx>0?w:0
  const gap=u?(m?m.gap/scalaM:w*0.1):0
  function cambia(ps:P[]){
    fissa(ps);mira(undefined);accetta(false)
  }
  function punto(e:PointerEvent<SVGSVGElement>){
    const box=e.currentTarget.getBoundingClientRect(),z=width/box.width
    zoom(z)
    const q={x:(e.clientX-box.left)*z,y:(e.clientY-box.top)*height/box.height}
    return (snap&&riferimento(q,(e.pointerType==='touch'?12:9)*z,pareti))||q
  }
  function scegli(e:PointerEvent<SVGSVGElement>){
    e.stopPropagation()
    if(!tre||C||e.button!==0||!e.isPrimary||!scalaM)return
    const q=punto(e)
    if(A&&!B&&dist(A,q)<1e-6)return
    cambia([...punti,q])
  }
  const guida=!A?'A · Tocca il centro della partenza':!B?'B · Centro del bordo di ingresso al pianerottolo':
    u?'C · Torna indietro sulla rampa parallela':'C · Centro arrivo, dopo la svolta a 90°'
  const scarto=stima?Math.max(stima.db,stima.dc):0
  const daApprovare=scarto>1e-6
  const eccessivo=scarto>0.15+1e-7
  const lato=u?w+gap:0
  const pianerottolo=[p(0,l1),p(w,l1),p(w,l1+w),p(0,l1+w)]
  if(u){
    const a=dx>0?0:-lato,b=dx>0?w+lato:w
    pianerottolo.splice(0,4,p(a,l1),p(b,l1),p(b,l1+w),p(a,l1+w))
  }
  const r1:Tratto[]=[],r2:Tratto[]=[]
  for(let i=0;i<n1;i++)r1.push({start:p(0,i*passo),end:p(w,i*passo)})
  for(let i=0;i<n2;i++){
    const t=i*passo
    r2.push(u?{start:p(dx*lato,l1-t),end:p(dx*lato+w,l1-t)}:
      {start:p(x+dx*t,l1),end:p(x+dx*t,l1+w)})
  }
  const ripiano=lati(pianerottolo).filter((_,i)=>u?i!==0:i!==0&&i!==(dx>0?1:3))
  if(u&&gap>1e-7)ripiano.push({start:p(x,l1),end:p(x+gap*dx,l1)})
  const tratti=r&&!eccessivo&&scalaM?[...r1,...r2,...ripiano]:[]
  const nuove=tratti.filter(t=>!pareti.some(q=>dist(t.start,q.start)+dist(t.end,q.end)<1e-5||dist(t.start,q.end)+dist(t.end,q.start)<1e-5))
  const fuori=tratti.some(t=>[t.start,t.end].some(v=>v.x< -1e-6||v.y< -1e-6||v.x>width+1e-6||v.y>height+1e-6))
  const errore=!scalaM?'Calibra prima la scala':tre&&!C?'':tre&&!(h>0&&Number.isFinite(h))?'Inserisci il dislivello':
    tre&&(!m||m.l2<=0)?'Arrivo incompatibile. Cambia C.':
    eccessivo?'Scarto oltre 15 cm. Rivedi i punti o il dislivello.':
    !r?'Nessuna combinazione. Rivedi dislivello e sviluppo.':
    larghezza+1e-7<(comune?1.2:0.8)?'Larghezza insufficiente per il profilo scelto':
    fuori?(tre?'Fuori foglio. Rivedi i punti.':'Fuori foglio. Cambia svolta o verso.'):!nuove.length?'Scala già presente':''
  function conferma(){
    if(!r||errore||(daApprovare&&!accetto))return
    const ora=new Date().toISOString(),metadata={...modello.metadata}
    delete metadata.stanzaId
    metadata.rampa={forma:u?'U':'L',dislivelloM:h,sviluppoM:s,alzate:[n1,n2],pedataCm:r.p,alzataCm:r.a,larghezza,comune,giro,verso,corseM:[l1*scalaM,l2*scalaM],ripianoM:[(w+lato)*scalaM,larghezza]}
    applica(nuove.map(t=>({...modello,...t,metadata,id:crypto.randomUUID(),createdAt:ora,updatedAt:ora})))
  }
  return <>
    <svg aria-label="Anteprima due rampe" width={width} height={height} style={{position:'absolute',inset:0,zIndex:55,touchAction:'none',cursor:tre&&!C?'crosshair':'default'}}
      onPointerDown={scegli} onClick={e=>e.stopPropagation()}
      onPointerMove={e=>{if(tre&&!C&&e.isPrimary)mira(punto(e))}} onPointerLeave={()=>mira(undefined)}>
      {r&&!eccessivo&&!!scalaM&&<>
        <polygon data-ripiano="" points={pianerottolo.map(q=>q.x+','+q.y).join(' ')} fill="#ffb344" fillOpacity=".42"/>
        {[r1,r2,ripiano].map((gruppo,i)=><g key={i} data-rampa={i+1}>
          {gruppo.map((t,j)=><line key={j} x1={t.start.x} y1={t.start.y} x2={t.end.x} y2={t.end.y}
            stroke={errore?'#bd2942':['#067b61','#1264ca','#b25905'][i]} vectorEffect="non-scaling-stroke" strokeWidth="2.5"/>)}
        </g>)}
        {[p(w/2,l1/2),u?p(dx*lato+w/2,l1-l2/2):p(x+dx*l2/2,l1+w/2)].map((v,i)=>
          <g key={i} transform={`translate(${v.x} ${v.y})`}><circle r={10} fill={i?'#1060ac':'#007156'}/><text textAnchor="middle" y={4} fill="white" fontSize={12}>{i+1}</text></g>)}
      </>}
      {tre&&<g pointerEvents="none">
        {assi&&!C&&<polygon points={[-1,1,1,-1].map((segno,i)=>{
          const q=assi.pos(segno*larghezza/2,assi.len+(i>=2?larghezza:0))
          return q.x+','+q.y
        }).join(' ')} fill="#ffb344" fillOpacity=".24" stroke="#b65c06" strokeWidth={k}/>}
        {assi&&!C&&<g stroke="#c57416" strokeWidth={1.6*k} strokeDasharray={5*k+' '+4*k}>
          {[-1,1].map(segno=>{
            const da=assi.pos(segno*(u?larghezza:larghezza/2),assi.len+(u?0:larghezza/2))
            const fine=assi.pos(segno*(u?larghezza:larghezza/2+6),assi.len+(u?-6:larghezza/2))
            return <line key={segno} x1={da.x} y1={da.y} x2={fine.x} y2={fine.y}/>
          })}
        </g>}
        {A&&<polyline points={[...punti,...(mirino?[mirino]:[])].slice(0,2).map(q=>q.x+','+q.y).join(' ')}
          stroke="#008166" fill="none" strokeWidth={1.5*k} strokeDasharray={4*k+' '+4*k}/>}
        {punti.map((q,i)=><g key={i} transform={'translate('+q.x+' '+q.y+') scale('+k+')'}>
          <circle r={5} fill="#f28824" stroke="white" strokeWidth={2}/>
          <circle cx={-16} cy={-12} r={10} fill="#143d62"/>
          <text x={-16} y={-8} fill="white" fontWeight={700} fontSize={12} textAnchor="middle">{'ABC'[i]}</text>
        </g>)}
        {stima&&daApprovare&&!eccessivo&&[stima.b,stima.c].map((q,i)=><g key={i}>
          <line x1={punti[i+1].x} y1={punti[i+1].y} x2={q.x} y2={q.y} stroke="#b53f0c" strokeWidth={2*k}/>
          <circle cx={q.x} cy={q.y} r={4*k} fill="#00785c" stroke="white" strokeWidth={k}/>
        </g>)}
        {mirino&&<g transform={'translate('+mirino.x+' '+mirino.y+') scale('+k+')'}>
          <circle r={7} fill="white" stroke={mirino.tipo?'#00865b':'#185d99'} strokeWidth={2.5}/>
          <text y={-13} textAnchor="middle" fill="#164562" stroke="white" strokeWidth={4} paintOrder="stroke" fontWeight={700} fontSize={13}>{mirino.tipo||'ABC'[punti.length]}</text>
        </g>}
      </g>}
    </svg>
    {createPortal(<div className="qp-stanza qp-ab qp-rampe" data-punti={tre} data-altro={alto} data-attiva="true" role="group" aria-label="Scala con pianerottolo">
      <section><button type="button" aria-pressed={!u} onClick={()=>{forma(false);accetta(false)}}>Scala a L</button>
        <button type="button" aria-pressed={u} onClick={()=>{forma(true);accetta(false)}}>Scala a U</button>
        <button type="button" aria-pressed={tre} onClick={()=>{modo(!tre);cambia([]);sposta(false)}}>{tre?'Manuale':'3 punti'}</button>
        {tre?<button type="button" aria-label="Sposta pannello" onClick={()=>sposta(!alto)}><IconaApp nome="MoveVertical" /></button>:<>
        <button type="button" aria-label={giro>0?'Svolta a sinistra':'Svolta a destra'} onClick={()=>inverti(-giro)}>Svolta <IconaApp nome={giro>0?'ArrowLeft':'ArrowRight'} /></button>
        <button type="button" onClick={()=>direzione(-verso)}>Inverti</button></>}
        <button type="button" aria-label="Indietro" onClick={esci}><IconaApp nome="X" /></button></section>
      <section className="qp-quota">
        <label>Dislivello <input inputMode="decimal" value={quota} onChange={e=>{altera(e.target.value);accetta(false)}}/> m</label>
        {tre?<><button type="button" disabled={!A} onClick={()=>cambia(punti.slice(0,-1))}>{C?'Cambia C':'Indietro'}</button>
        <button type="button" onClick={()=>cambia([])}>Riparti</button></>:<label>Sviluppo <input inputMode="decimal" value={lunghezza} onChange={e=>modifica(e.target.value)}/> m</label>}
      </section>
      {tre?<small>{C?'Corse misurate · '+fmt(m?.len??0)+' m / '+(m&&m.l2>0?fmt(m.l2)+' m':'—'):guida}</small>:<small>Sviluppo = somma delle due corse in pianta, escluso il ripiano.</small>}
      <output aria-live="polite">
        {tre&&!C&&<span>{assi?'Rampa 1 · '+fmt(assi.len)+' m · ':''}Larghezza {fmt(larghezza)} m · {snap?'Snap attivo':'Snap spento'}</span>}
        {r&&!eccessivo&&!!scalaM&&<>
          <b>{r.n} alzate da {fmt(r.a)} cm · {r.n-2} pedate da {fmt(r.p)} cm</b>
          <br/>① {n1} alzate · {n1-1} pedate · {fmt(l1*scalaM)} m
          <br/>② {n2} alzate · {n2-1} pedate · {fmt(l2*scalaM)} m
          <br/>Ripiano {fmt((w+lato)*scalaM)} × {fmt(larghezza)} m · quota +{fmt(n1*h/r.n)} m
          <small>2A + P = {fmt(r.r)} cm · Stima geometrica da verificare</small>
        </>}
        {stima&&daApprovare&&<strong style={{display:'block'}}>Scarto B {fmt(stima.db*100)} cm · C {fmt(stima.dc*100)} cm</strong>}
        {errore&&<strong>{errore}</strong>}
      </output>
      <section className="qp-quota"><select aria-label="Uso scala doppia" value={comune?'comune':'privata'} onChange={e=>{uso(e.target.value==='comune');accetta(false)}}>
        <option value="privata">Privata interna</option><option value="comune">Comune / pubblica</option></select>
        {tre?(daApprovare&&!errore&&<button type="button" aria-pressed={accetto} onClick={()=>accetta(!accetto)}>{accetto?<><IconaApp nome="Check" /> Accettati</>:'Accetta scarti'}</button>):<button type="button" disabled={n1===n2} onClick={()=>scambia(!scambio)}>Scambia</button>}
        <button type="button" disabled={!r||!!errore||(daApprovare&&!accetto)} onClick={conferma}>Applica</button></section>
    </div>,document.body)}
  </>
}
