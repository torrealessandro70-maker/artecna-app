'use client'
import {useState,type PointerEvent} from 'react'
import {createPortal} from 'react-dom'
import {calcoloRampa} from './calcoloRampa'
import {Check,X} from 'lucide-react'
import {riferimento,type Riferimento} from './snapStanza'
import type {Tratto} from './modificheLinee'
import type {CadPoint as P,CadLineEntity as Linea} from '../../engines/cad/entities'

type Props={
  width:number;height:number;modello:Linea;pareti:Tratto[];snap:boolean;scalaM:number
  esci:()=>void;applica:(linee:Linea[])=>void
}
const dist=(a:P,b:P)=>Math.hypot(a.x-b.x,a.y-b.y)
const mostra=(n:number)=>n.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:3})
function coincide(s:Tratto,t:Tratto){
  return (dist(s.start,t.start)<1e-6&&dist(s.end,t.end)<1e-6)||
    (dist(s.start,t.end)<1e-6&&dist(s.end,t.start)<1e-6)
}
function suddividi(l:Linea,a:P,b:P,n:number){
  const len=dist(a,b),larghezza=dist(l.start,l.end)
  if(len<1e-6||larghezza<1e-6||n<1)return []
  const u={x:l.end.x-l.start.x,y:l.end.y-l.start.y}
  const t=((a.x-l.start.x)*u.x+(a.y-l.start.y)*u.y)/(larghezza*larghezza)
  // Conserva il punto di presa sulla prima linea. Altrove A indica il centro.
  const quota=t>=0&&t<=1&&dist(a,{x:l.start.x+t*u.x,y:l.start.y+t*u.y})<1e-5?t:0.5
  const segno=((b.y-a.y)*u.x-(b.x-a.x)*u.y)<0?-1:1
  const x=(b.y-a.y)*larghezza*segno/len,y=(a.x-b.x)*larghezza*segno/len
  return Array.from({length:n+1},(_,i)=>{
    const q=i===n?b:{x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n}
    return {start:{x:q.x-x*quota,y:q.y-y*quota},end:{x:q.x+x*(1-quota),y:q.y+y*(1-quota)}}
  })
}
export default function GradiniAB({width,height,modello,pareti,snap,scalaM,esci,applica}:Props){
  const [punti,imposta]=useState<P[]>([])
  const [cursore,indica]=useState<Riferimento|P>()
  const [valore,scrivi]=useState('10')
  const [auto,automatico]=useState(false)
  const [quota,dislivello]=useState('')
  const [comune,uso]=useState(false)
  const [linee,contaLinee]=useState(false)
  const [k,zoom]=useState(1)
  const [avviso,avvisa]=useState('')
  const [a,b]=punti
  const fine=b??cursore
  const sviluppo=a&&fine?dist(a,fine)*(scalaM||1):0
  const h=/^(?:[0-9]+(?:[.,][0-9]*)?|[.,][0-9]+)$/.test(quota.trim())?Number(quota.replace(',','.')):NaN
  const r=auto && scalaM>0?calcoloRampa(h*100,sviluppo*100,comune):undefined
  const n=auto?r?.pedate??0:Number(valore)-(linee?1:0)
  const valido=auto?!!r?.ammesso:/^\d+$/.test(valore)&&Number.isInteger(n)&&n>=1&&n<=100
  const cm=(v:number)=>v.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:2})
  const problema=auto?(!scalaM?'Calibra prima la scala del foglio':!(h>0&&Number.isFinite(h))?'Inserisci il dislivello in metri':
    !b?'':!r?'Nessuna proposta entro 100 pedate':!r.ammesso?'Rivedi lo sviluppo in pianta':''):''
  const da=r?Math.ceil(r.da*10-1e-7)/1000:0
  const fino=r?Math.floor(r.fino*10+1e-7)/1000:0
  const intervallo=da<fino?mostra(da)+'–'+mostra(fino):da===fino?mostra(da):'circa '+mostra((r!.da+r!.fino)/200)
  const disegno=a&&fine&&valido?suddividi(modello,a,fine,n):[]
  const nuove=disegno.filter(s=>!pareti.some(t=>coincide(s,t)))
  const fuori=disegno.some(s=>[s.start,s.end].some(q=>q.x< -1e-6||q.y< -1e-6||q.x>width+1e-6||q.y>height+1e-6))
  const errore=problema || (!auto&&!valido?(linee?'Inserisci da 2 a 101 linee':'Inserisci da 1 a 100 pedate'):
    fuori?'Fuori dal foglio. Cambia i punti.':b&&!nuove.length?'Tutte le linee sono già presenti':'')
  const pronto=!!b&&!errore&&nuove.length>0
  function conferma(){
    if(!pronto)return
    const ora=new Date().toISOString(),metadata={...modello.metadata}
    delete metadata.stanzaId
    if(r)Object.assign(metadata,{rampa:{dislivelloM:h,sviluppoM:sviluppo,alzate:r.alzate,pedate:r.pedate,alzataCm:r.a,pedataCm:r.p,comune}})
    applica(nuove.map(s=>({...modello,...s,metadata,id:crypto.randomUUID(),createdAt:ora,updatedAt:ora})))
  }
  function punto(e:PointerEvent<SVGSVGElement>){
    const r=e.currentTarget.getBoundingClientRect(),scala=width/r.width
    zoom(scala)
    const p={x:(e.clientX-r.left)*scala,y:(e.clientY-r.top)*height/r.height}
    return (snap && riferimento(p,(e.pointerType==='touch'?18:11)*scala,pareti))||p
  }
  function scegli(e:PointerEvent<SVGSVGElement>){
    e.stopPropagation()
    if(!e.isPrimary||e.button!==0||b)return
    const q=punto(e)
    if(a&&dist(a,q)<1e-6){avvisa('Scegli un arrivo diverso da A');return}
    avvisa('');indica(undefined);imposta([...punti,q])
  }
  return <>
    <svg aria-label="Gradini tra due punti" width={width} height={height}
      style={{position:'absolute',inset:0,zIndex:55,cursor:'crosshair',touchAction:'none'}}
      onPointerDown={scegli} onPointerMove={e=>{if(!b&&e.isPrimary)indica(punto(e))}}
      onPointerLeave={()=>indica(undefined)} onClick={e=>e.stopPropagation()}>
      <g pointerEvents="none">
        {disegno.map(({start,end},i)=><line key={i} data-gradino={i} x1={start.x} y1={start.y} x2={end.x} y2={end.y}
          stroke={fuori?'#bf263e':'#00815e'} strokeWidth={2.5*k} strokeLinecap="round"/>)}
        {a&&fine&&<line x1={a.x} y1={a.y} x2={fine.x} y2={fine.y} stroke="#dd6b0a" strokeWidth={2*k} strokeDasharray={5*k+' '+4*k}/>}
        {punti.map((q,i)=><g key={i} transform={`translate(${q.x} ${q.y}) scale(${k})`}>
          <circle r={5} fill="#f28517" stroke="white" strokeWidth={1.5}/>
          <circle cx={-19} r={11} fill="#123d69"/><text x={-19} y={4} fontWeight={700} fontSize={13} textAnchor="middle" fill="white">{i?'B':'A'}</text>
        </g>)}
        {cursore&&'tipo' in cursore&&<g transform={`translate(${cursore.x} ${cursore.y}) scale(${k})`}>
          <circle r={8} stroke="#00815e" strokeWidth={3} fill="white"/><text y={-15} fontWeight={700} fontSize={14} textAnchor="middle" fill="#006342" stroke="white" strokeWidth={4} paintOrder="stroke">{cursore.tipo}</text>
        </g>}
      </g>
    </svg>
    {createPortal(<div className="qp-stanza qp-ab" data-attiva="true" role="group" aria-label="Gradini da punto a punto">
      <div role="status"><b>Gradini</b> {avviso||(!a?'1 · Tocca la partenza A':!b?'2 · Tocca l’arrivo B':errore||(auto?'Verifica la proposta':'3 · Scegli il conteggio o Dislivello'))}</div>
      <section>
        <button type="button" aria-pressed={!auto&&!linee} onClick={()=>{automatico(false);contaLinee(false)}}>Pedate</button>
        <button type="button" aria-pressed={!auto&&linee} onClick={()=>{automatico(false);contaLinee(true)}}>Linee totali</button>
        <button type="button" aria-pressed={auto} onClick={()=>automatico(true)}>Dislivello</button>
        {!auto && <label>N. <input aria-label={linee?'Numero linee':'Numero gradini'} inputMode="numeric" value={valore} onFocus={e=>e.target.select()}
          onChange={e=>scrivi(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();conferma()}}}/></label>}
        <button type="button" aria-label="Torna a Gradini" onClick={esci}><X/></button>
      </section>
      {auto && <section className="qp-quota">
        <label>Dislivello <input inputMode="decimal" aria-label="Dislivello in metri" placeholder="2,80" value={quota}
          onChange={e=>dislivello(e.target.value)} onFocus={e=>e.target.select()}/> m</label>
        <select aria-label="Uso della scala" value={comune?'comune':'privata'} onChange={e=>uso(e.target.value==='comune')}>
          <option value="privata">Privata interna</option><option value="comune">Comune / pubblica</option>
        </select>
      </section>}
      {auto?<output aria-live="polite">
        {sviluppo>0 && scalaM>0 && <>A–B in pianta {mostra(sviluppo)} m<br/></>}
        {r?.ammesso?<><b>{r.alzate} alzate da {cm(r.a)} cm</b><br/>
          <b>{r.pedate} pedate da {cm(r.p)} cm</b><br/>
          2A + P = {cm(r.rapporto)} cm · Arrivo sul piano</>:
          r?<><strong>Nessuna combinazione per A–B.</strong><br/>Con {r.alzate} alzate prova uno sviluppo di {intervallo} m.</>:
          !scalaM?'Serve una scala calibrata':!b?'Scegli i due punti sul foglio':problema}
        <small>Stima geometrica · DM 236/89 § 8.1.10<br/>Solo 2A + P tra 62 e 64 cm e pedata ≥ {comune?30:25} cm</small>
      </output>:<output>{sviluppo>0&&valido?
        <>A–B {mostra(sviluppo)} {scalaM?'m':'px'} · {n} pedate · {n+1} linee<br/><b>Passo {mostra(sviluppo*(scalaM?100:1)/n)} {scalaM?'cm':'px'}</b></>:
        'Il passo si calcola tra A e B.'}</output>}
      <section>
        <button type="button" onClick={()=>{imposta([]);indica(undefined);avvisa('')}}>Riparti</button>
        <button type="button" disabled={!a} onClick={()=>{imposta([a]);indica(undefined);avvisa('')}}>Cambia B</button>
        <button type="button" disabled={!pronto} onClick={conferma}><Check/>Applica</button>
      </section>
    </div>,document.body)}
  </>
}
