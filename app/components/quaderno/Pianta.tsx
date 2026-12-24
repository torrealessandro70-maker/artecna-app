'use client'
import { IconaApp } from '../../design/IconaApp'
import {useEffect,useMemo,useState,type PointerEvent} from 'react'
import {createPortal} from 'react-dom'
import {BrickWall,DoorOpen,PanelsTopLeft,Sofa,Bath,Zap,Move,RotateCw,Check,X,Undo2} from 'lucide-react'
import {createCadLine,type CadEntity,type CadPoint as P,type CadLineEntity as Linea} from '../../engines/cad/entities'
import type {CadScaleCalibration} from '../../engines/cad/scale-manager'
import {catalogo,gruppi,simbolo,centro,dist,colore,proietta,type Gruppo,type Seg} from './catalogoPianta'
import {avanza,incidi,muroDi,posizione,trovaMuro,vanoDi,type Muro,type Vano} from './vani'
import {paretiSnap,riferimento} from './snapStanza'
type Props={width:number;height:number;scala:CadScaleCalibration|null;livello:string;elementi:CadEntity[];snap:boolean;orto:boolean
  utilizzabile:(id:string)=>boolean;chiudi:()=>void;applica:(vecchie:Linea[],nuove:Linea[])=>void;annulla:()=>void}
const icons=[BrickWall,DoorOpen,PanelsTopLeft,Sofa,Bath,Zap]
const rad=Math.PI/180
const num=(v:string)=>/^\d+([.,]\d+)?$/.test(v.trim())?Number(v.replace(',','.')):NaN
const fmt=(x:number)=>x.toLocaleString('it-IT',{maximumFractionDigits:2})
const sp=(p:P,x:number,y:number)=>({x:p.x+x,y:p.y+y})
export default function Pianta({width,height,scala,livello,elementi,snap,orto,utilizzabile,chiudi,applica,annulla}:Props){
  const [g,gruppo]=useState<Gruppo>('Tramezzi'),[nome,scegli]=useState<string>('Tramezzo')
  const [lunghezza,misura]=useState('')
  const [base,largo]=useState('300'),[prof,alto]=useState('10'),[ang,ruota]=useState('0')
  const [mano,apri]=useState(1),[verso,gira]=useState(1),[aggancia,lega]=useState(true)
  const [a,inizio]=useState<P>(),[b,fine]=useState<P>(),[mouse,cursore]=useState<P>(),[tol,tolleranza]=useState(10)
  const [avviso,info]=useState(''),[mini,riduci]=useState(false),[altro,scambia]=useState(false)
  const [muovi,gestisci]=useState(false),[blocco,seleziona]=useState<Linea[]>([]),[copia,duplica]=useState(false)
  const [offset,distanza]=useState(''),[daB,riferisci]=useState(false)
  const [modifica,edita]=useState(false),[preso,prendi]=useState<Linea>()
  const [drag,trascina]=useState<(P&{presa?:P})>()
  const cm=scala&&scala.pixelDistance>0?scala.realDistance/scala.pixelDistance*({m:100,cm:1,mm:.1}[scala.unit]||1):0
  const muro=g==='Tramezzi',traccia=nome.startsWith('Tubo ')||nome==='Linea elettrica',due=!muovi&&(muro||traccia)
  const vano=!muovi&&(g==='Porte'||g==='Finestre'),legato=vano&&aggancia
  const tinta=colore(nome,g)
  const visibili=useMemo(()=>elementi.filter((l):l is Linea=>l.type==='line'&&l.visible&&!l.locked&&l.selectable&&utilizzabile(l.layerId)),[elementi,utilizzabile])
  const pareti=useMemo(()=>paretiSnap(elementi.filter(e=>!e.metadata?.pianta||e.metadata.pianta==='Tramezzi'||e.metadata.pianta==='Porte'||e.metadata.pianta==='Finestre'),utilizzabile,new Set(blocco.map(e=>e.id))),[elementi,utilizzabile,blocco])
  function reset(){distanza('');riferisci(false);edita(false);prendi(undefined);trascina(undefined);misura('');inizio(undefined);fine(undefined);cursore(undefined);seleziona([]);info('');duplica(false)}
  function cambia(cat:Gruppo,i=0){
    const [n,w,h]=catalogo[cat][i]
    reset();gestisci(false);gruppo(cat);scegli(n);largo(String(w));alto(String(h));ruota('0');apri(1);gira(1);riduci(false)
  }
  const grezzo=modifica&&!preso?undefined:b??mouse
  let supporto:Muro|undefined,apertura:Vano|undefined
  let spalle=[0,0]
  const attesa=modifica&&!preso
  const direttrice=a&&b?Math.atan2(b.y-a.y,b.x-a.x):0
  const q=due&&b&&a&&lunghezza&&cm>0&&num(lunghezza)>0?
    sp(a,num(lunghezza)/cm*Math.cos(direttrice),num(lunghezza)/cm*Math.sin(direttrice)):grezzo
  let w=num(base)/cm,h=num(prof)/cm,theta=Number(ang.replace(',','.'))*rad
  const sezioni:Linea[]=[],resti:Linea[]=[]
  let disegno:Seg[]=[],errore='',dettaglio='',pos=q
  const valido=Number.isFinite(w)&&w>0&&(traccia||Number.isFinite(h)&&h>0)&&Number.isFinite(theta)
  if(!(cm>0))errore='Calibra prima il foglio con K'
  else if(!muovi&&!utilizzabile(livello))errore='Scegli un livello visibile e sbloccato'
  else if(muovi){
    if(blocco.some(l=>!visibili.includes(l)))errore='Riseleziona il blocco'
    else if(a&&q){
      const offset=(p:P)=>sp(p,q.x-a.x,q.y-a.y)
      disegno=blocco.map(l=>({start:offset(l.start),end:offset(l.end)}))
      if(dist(a,q)<1e-6)errore='Scegli una nuova posizione'
    }
  }else if(!valido||(due&&b&&lunghezza!==''&&!(num(lunghezza)>0)))errore='Controlla le misure'
  else if(q&&(!due||a)){
    let c=q
    if(due&&a){
      theta=Math.atan2(q.y-a.y,q.x-a.x);w=dist(a,q)
      c=centro(a,q)
      if(w*cm<1)errore='Indica due punti distinti'
      dettaglio=fmt(w*cm)+' cm · '+fmt(theta/rad)+'°'
    }else if(legato){
      supporto=trovaMuro(visibili,q,tol,cm,preso&&muroDi(preso))
      if(!supporto)errore='Tocca un tramezzo o una linea'
      else{
        const {x,y,d,t:libero}=proietta(q,supporto)
        const t=offset===''?libero:daB?d-num(offset)/cm-w/2:num(offset)/cm+w/2
        theta=Math.atan2(y,x)
        if(supporto.sp)h=supporto.sp
        if(Number.isFinite(t)){
          c=posizione(supporto,t)
          pos=c
          spalle=[(t-w/2)*cm,(d-t-w/2)*cm].map(v=>Math.abs(v)<1e-6?0:v)
          dettaglio='A '+fmt(spalle[0])+' cm · B '+fmt(spalle[1])+' cm · muro '+fmt(d*cm)+' cm'
          apertura={t,w,h,mano,verso,nome}
          const risultato=incidi(visibili,supporto,apertura,preso?.metadata?.blocco as string|undefined)
          if(risultato.sezioni){
            sezioni.push(...risultato.sezioni)
            resti.push(...risultato.resti)
          }else errore=risultato.errore
        }else errore='Distanza non valida'
      }
    }
    if(!errore){disegno=simbolo(nome,c,w,h,theta,mano,verso)
      if(muro)disegno[2]={start:disegno[2].end,end:disegno[2].start}
    }
  }
  if(disegno.some(l=>[l.start,l.end].some(v=>!Number.isFinite(v.x+v.y)||v.x<0||v.y<0||v.x>width||v.y>height)))errore='Fuori foglio · cambia posizione'
  const pronto=!!b&&!errore&&!!disegno.length
  function conferma(){
    if(!pronto)return
    const id=crypto.randomUUID()
    const linee=disegno.map(({start,end},i)=>{
      if(muovi)return {...blocco[i],id:crypto.randomUUID(),start,end,updatedAt:new Date().toISOString(),metadata:{...blocco[i].metadata,blocco:id}}
      return createCadLine({start,end,layerId:sezioni[0]?.layerId??livello,
        stroke:{color:tinta,width:muro?1.8:traccia?2:1.35,...(traccia?{dashArray:[6,3]}:{})},
        metadata:{title:nome,pianta:g,blocco:id,...(apertura?{apertura,supporto}:{}),facciaMuro:muro&&i%2===0,coppia:muro?id:undefined,spessore:muro?h*cm:undefined}})
    })
    applica(muovi&&!copia?blocco:sezioni,[...resti.map(v=>({...v,id:crypto.randomUUID(),updatedAt:new Date().toISOString()})),...linee])
    reset();info(preso?nome+' spostato':muovi?(copia?'Blocco copiato':'Blocco spostato'):nome+' inserito')
  }
  function punto(e:PointerEvent<SVGSVGElement>){
    const rect=e.currentTarget.getBoundingClientRect(),t=(e.pointerType==='touch'?16:10)*width/rect.width
    tolleranza(t)
    const p={x:(e.clientX-rect.left)*width/rect.width,y:(e.clientY-rect.top)*height/rect.height}
    if(legato||muovi&&!a)return p
    if(traccia&&snap){
      const centri=new Map<string,P[]>()
      for(const l of visibili){
        if(!['Servizi','Impianti'].includes(String(l.metadata?.pianta))||l.stroke.dashArray?.length)continue
        const id=String(l.metadata?.blocco)
        if(!centri.has(id))centri.set(id,[])
        centri.get(id)!.push(l.start,l.end)
      }
      let hit:P|undefined,raggio=t*.65
      for(const ps of centri.values()){
        const xs=ps.map(v=>v.x),ys=ps.map(v=>v.y)
        const c={x:(Math.min(...xs)+Math.max(...xs))/2,y:(Math.min(...ys)+Math.max(...ys))/2}
        if(dist(c,p)<raggio){hit=c;raggio=dist(c,p)}
      }
      if(hit)return hit
    }
    const r=snap?riferimento(p,traccia?Math.min(t*.42,10/cm):t,pareti):undefined
    if(r)return r
    if(orto&&due&&a)return Math.abs(p.x-a.x)>Math.abs(p.y-a.y)?{x:p.x,y:a.y}:{x:a.x,y:p.y}
    return p
  }
  function posa(e:PointerEvent<SVGSVGElement>){
    e.stopPropagation()
    if(!e.isPrimary||e.button!==0)return
    const p=punto(e);info('');cursore(undefined)
    if(attesa){
      const linea=visibili.filter(l=>vanoDi(l)&&muroDi(l))
        .map(l=>({l,d:Math.min(proietta(p,l).scarto,dist(p,posizione(muroDi(l)!,vanoDi(l)!.t)))}))
        .sort((a,b)=>a.d-b.d)[0]
      if(!linea||linea.d>tol*1.6){info('Tocca lo stipite o il centro di un vano sul muro');return}
      const l=linea.l,v=vanoDi(l)!
      gruppo(l.metadata?.pianta as Gruppo);scegli(v.nome)
      largo(String(+((v.w*cm).toFixed(8))));alto(String(+((v.h*cm).toFixed(8))));apri(v.mano);gira(v.verso);lega(true)
      const presa=posizione(muroDi(l)!,v.t)
      prendi(l);fine(presa);trascina({...p,presa});e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if(legato){
      if(preso)distanza('')
      trascina(p);e.currentTarget.setPointerCapture(e.pointerId)
    }
    if(muovi&&!a){
      const f=visibili.filter(l=>(['Arredi','Servizi','Impianti'].includes(String(l.metadata?.pianta))||(!vanoDi(l)&&['Porte','Finestre'].includes(String(l.metadata?.pianta)))))
        .map(l=>({l,...proietta(p,l)})).sort((a,b)=>a.scarto-b.scarto)[0]
      if(!f||f.scarto>tol*1.6){info('Tocca il contorno del blocco');return}
      seleziona(visibili.filter(l=>l.metadata?.blocco===f.l.metadata?.blocco));inizio(f.punto);return
    }
    if(due&&!a){inizio(p);return}
    misura('');fine(p)
  }
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if((e.target as Element)?.closest?.('input,select,textarea,[contenteditable=true]'))return
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(a||b||modifica)reset();else chiudi()}
      if(e.key==='Enter'&&pronto&&(e.target as Element)?.tagName!=='BUTTON'){e.preventDefault();conferma()}
      if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase()))reset()
    }
    window.addEventListener('keydown',key,true);return ()=>window.removeEventListener('keydown',key,true)
  })
  function lato(dest:boolean){
    if(dest===daB)return
    if(supporto&&b&&!errore&&offset!=='')distanza(String(Number(spalle[+dest].toFixed(8))).replace('.',','))
    riferisci(dest)
  }
  const guida=attesa?'Tocca una porta o finestra sul muro':muovi?(a?'Indica la destinazione':'Tocca un arredo, sanitario o impianto'):due?(a?'Indica la fine':'Tocca la partenza e poi la fine'):legato?'Tocca il centro del vano sul muro':'Tocca il centro sul foglio'
  const miniatura=simbolo(nome,{x:20,y:vano?6:20},32,traccia?0:vano?6:muro?9:30,0)
  return <>
    <svg aria-label="Disegno in pianta" width={width} height={height} style={{position:'absolute',inset:0,zIndex:55,cursor:'crosshair',touchAction:'none'}}
      onPointerDown={posa} onPointerMove={e=>{
        if(!e.isPrimary)return
        if(drag&&legato&&b){
          const p=punto(e)
          if(dist(drag,p)>tol*.35){
            distanza('')
            fine(drag.presa?sp(drag.presa,p.x-drag.x,p.y-drag.y):p)
          }
        }else if(!b)cursore(punto(e))
      }} onPointerUp={()=>trascina(undefined)} onPointerCancel={()=>trascina(undefined)} onPointerLeave={()=>cursore(undefined)} onClick={e=>e.stopPropagation()}>
      <g pointerEvents="none">
        {sezioni.map(l=><line key={l.id} x1={l.start.x} y1={l.start.y} x2={l.end.x} y2={l.end.y} stroke="white" strokeWidth={l.stroke.width+1}/>)}
        {[...resti,...blocco,...disegno].map((l,i)=><line key={i} x1={l.start.x} y1={l.start.y} x2={l.end.x} y2={l.end.y}
          stroke={errore?'#c32941':i<resti.length?'#173654':i<resti.length+blocco.length?'#eb8b24':'#008878'} strokeWidth={2} vectorEffect="non-scaling-stroke"/>)}
        {supporto&&b&&[supporto.start,supporto.end].map((p,i)=>{
          const {x,y}=proietta(p,supporto!)
          const v=avanza(p,y,-x,20)
          const scelto=i===+daB
          const bordo=avanza(p,x,y,(i?-1:1)*spalle[i]/cm)
          const z=avanza(bordo,y,-x,20)
          return <g key={i} data-spigolo={i?'B':'A'}>
            {!errore&&<path d={'M'+p.x+' '+p.y+' L'+v.x+' '+v.y+' L'+z.x+' '+z.y+' L'+bordo.x+' '+bordo.y}
              fill="none" stroke={scelto?'#ad5106':'#396b91'} strokeWidth={1.4} strokeDasharray="4 2"/>}
            <circle cx={v.x} cy={v.y} r={11} fill={scelto?'#ad5106':'#18496b'} stroke="white" strokeWidth={1.6}/>
            <text x={v.x} y={v.y+4} fontWeight={700} fontSize={13} textAnchor="middle" fill="white">{i?'B':'A'}</text>
            {!errore&&spalle[i]/cm>72&&<text x={(v.x+z.x)/2} y={(v.y+z.y)/2+4} fill="#12385a" stroke="white" strokeWidth={4} paintOrder="stroke" fontWeight={700} fontSize={12} textAnchor="middle">{fmt(spalle[i])}</text>}
          </g>
        })}
        {[a,pos].map((v,i)=>v&&<circle key={i} cx={v.x} cy={v.y} r={4} stroke="white" strokeWidth={1.5} fill={errore?'#c32941':'#ef8021'}/>)}
      </g>
    </svg>
    {createPortal(<aside className="qp-casa" data-mini={mini} data-altro={altro} aria-label="Pianta e impianti">
      <header><strong>{modifica?'Sposta vano':muovi?'Sposta blocco':nome}</strong>
        <button type="button" aria-label="Cambia lato" onClick={()=>scambia(!altro)}><IconaApp nome="ArrowLeftRight" /></button>
        <button type="button" aria-label="Riduci o espandi" onClick={()=>riduci(!mini)}><IconaApp nome={mini?'Plus':'Minus'} /></button>
        <button type="button" aria-label="Chiudi pianta" onClick={chiudi}><X size={17}/></button>
      </header>
      {!mini&&<>
        <div className="categorie">{gruppi.map((cat,i)=>{const Icon=icons[i];return <button type="button" key={cat} aria-pressed={!muovi&&g===cat} onClick={()=>cambia(cat)}><Icon size={17}/>{cat}</button>})}</div>
        {!muovi&&!attesa&&<><div className="qp-modello"><svg viewBox="0 0 40 42" width="36" height="36" aria-hidden="true">
          {miniatura.map(({start,end},i)=><line key={i} x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke={tinta} strokeWidth="1.6"/>)}
        </svg><select disabled={!!preso} aria-label="Modello" value={nome} onChange={e=>cambia(g,e.target.selectedIndex)}>{catalogo[g].map(([n])=><option key={n}>{n}</option>)}</select></div>
        <section>
          {!due&&<label>Larghezza cm<input inputMode="decimal" value={base} onChange={e=>largo(e.target.value)}/></label>}
          {!traccia&&<label>{muro||vano?'Spessore':'Profondità'} cm<input inputMode="decimal" value={legato&&supporto?.sp?fmt(h*cm):prof} disabled={legato&&!!supporto?.sp} onChange={e=>alto(e.target.value)}/></label>}
          {!due&&!legato&&<><label>Angolo °<input type="number" value={ang} onChange={e=>ruota(e.target.value)}/></label>
          <button type="button" aria-label="Ruota di 90 gradi" onClick={()=>ruota(String((Number(ang)+90)%360))}><RotateCw size={17}/></button></>}
          {due&&a&&b&&<label>Lunghezza cm<input value={lunghezza} placeholder={fmt(w*cm)} inputMode="decimal" onChange={e=>misura(e.target.value)}
            onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/></label>}
        </section>
        {legato&&<section className="qp-quota-vano">
          <button type="button" aria-pressed={!daB} onClick={()=>lato(false)}>Da A</button>
          <button type="button" aria-pressed={daB} onClick={()=>lato(true)}>Da B</button>
          <label>Spigolo → stipite (cm)<input inputMode="decimal" aria-label="Distanza dallo spigolo" placeholder={supporto&&b?fmt(spalle[+daB]):'Auto'}
            value={offset} onChange={e=>{distanza(e.target.value);info('')}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/></label>
        </section>}
        {vano&&<section><button type="button" disabled={!!preso} aria-pressed={aggancia} onClick={()=>{lega(!aggancia);distanza('')}}>{aggancia?'Sul muro':'Libera'}</button>
          {nome!=='Finestra'&&nome!=='Doppia'&&nome!=='Portafinestra'&&<button type="button" onClick={()=>apri(-mano)}>Specchia</button>}
          {nome!=='Finestra'&&nome!=='Scorrevole'&&<button type="button" onClick={()=>gira(-verso)}>Inverti</button>}</section>}
        </>}
        <section>{vano?<button type="button" aria-pressed={modifica} onClick={()=>{reset();lega(true);edita(!modifica)}}><Move size={15}/>{modifica?'Esci da sposta':'Sposta vano'}</button>:
        <button type="button" aria-pressed={muovi} onClick={()=>{reset();gestisci(!muovi)}}><Move size={15}/> Sposta blocco</button>}
          {muovi&&<button type="button" aria-pressed={copia} onClick={()=>duplica(!copia)}>Copia</button>}
          <button type="button" aria-label="Annulla ultima operazione" onClick={()=>{reset();annulla()}}><Undo2 size={16}/> Annulla</button></section>
      </>}
      <output data-errore={!!errore}>{errore||avviso||(pronto?(preso?'Trascina o modifica la distanza':'Verifica e applica'):guida)}{dettaglio&&!errore&&<small>{dettaglio}</small>}</output>
      <section><button type="button" onClick={reset}>Riparti</button><button type="button" disabled={!pronto} onClick={conferma}><Check size={16}/> Applica</button></section>
    </aside>,document.body)}
  </>
}
