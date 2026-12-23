'use client'
import {useRef,useMemo,useState,type PointerEvent} from 'react'
import IndicatoreAngolo from './IndicatoreAngolo'
import {createPortal} from 'react-dom'
import {Check,X,RotateCcw} from 'lucide-react'
import {contorni,contiene,lati,semplice,scosta,type Contorno} from './perimetri'
import {createCadLine} from '../../engines/cad/entities'
import type {CadRectangleEntity as Rettangolo,CadEntity,CadLineEntity as Linea,CadPoint as Punto} from '../../engines/cad/entities'
import type {CadScaleCalibration} from '../../engines/cad/scale-manager'
import {distanza,lunghezza,modifica,parallela,specchia,type Comando,type Tratto} from './modificheLinee'

type Props={
  modo:Comando; width:number; height:number; elementi:CadEntity[]
  scala:CadScaleCalibration|null; snap:boolean; orto:boolean
  utilizzabile:(id:string)=>boolean
  applica:(originali:Linea[],risultati:(Linea|Rettangolo)[],copia:boolean)=>void
  chiudi:()=>void
}
type Cursore={p:Punto;k:number;tol:number}
export default function ModificaLinee({modo,width,height,elementi,scala,snap,orto,utilizzabile,applica,chiudi}:Props){
  const [ids,seleziona]=useState<string[]>([])
  const tracciaAsse=useRef<Punto|undefined>(undefined)
  const [asse,imposta]=useState<Punto[]>([])
  const [scelta,fissa]=useState<Cursore>()
  const [hover,passa]=useState<Cursore>()
  const [valore,scrivi]=useState(scala?'0,10':'20')
  const [multipla,raggruppa]=useState(false)
  const [avviso,avvisa]=useState('')
  const spec=modo==='Specchia', offset=modo==='Offset', copia=spec||offset
  const linee=useMemo(()=>elementi.filter((e):e is Linea=>e.type==='line' && e.visible && e.selectable &&
    !e.locked && utilizzabile(e.layerId) && e.metadata?.legacyStrumento!=='freccia' && lunghezza(e)>1e-6),[elementi,utilizzabile])
  const [anello,attiva]=useState<Contorno>()
  const [esterno,verso]=useState(true)
  const gesto=useRef<{origine:Punto;anello:Contorno;base:number;mosso:boolean}|undefined>(undefined)
  const campo=useRef<HTMLInputElement>(null)
  const chiusi=useMemo(()=>copia?contorni(linee,elementi.filter((e):e is Rettangolo=>e.type==='rectangle' &&
    e.visible && e.selectable && !e.locked && utilizzabile(e.layerId) && !e.transform.rotation)):[],[copia,linee,elementi,utilizzabile])
  const selezione=linee.filter(s=>ids.includes(s.id))
  const cursore=scelta??hover
  const k=cursore?.k??1
  const fattore=scala && scala.pixelDistance>0 && scala.realDistance>0?
    scala.realDistance/scala.pixelDistance/({m:1,cm:100,mm:1000}[scala.unit]||1):0
  const misura=Number(valore.trim().replace(',','.'))/(fattore||1)
  const valida=Number.isFinite(misura)&&misura>0
  const cerca=({p,tol}:Cursore)=>{
    let min=tol, vicino:Linea|undefined
    for(const s of linee){
      const d=distanza(s,p)
      if(d<min){min=d;vicino=s}
    }
    return vicino
  }
  function interno(c:Cursore){
    if(cerca({...c,tol:Math.min(c.tol,5*c.k)}))return
    return chiusi.find(s=>contiene(s.punti,c.p))
  }
  function riferimento({p,tol}:Cursore){
    let pt=p,min=tol
    if(snap)for(const {start:a,end:b} of anello?.rettangolo?[...linee,...lati(anello.punti)]:linee){
      for(const q of [a,b,{x:(a.x+b.x)/2,y:(a.y+b.y)/2}]){
        const d=Math.hypot(q.x-p.x,q.y-p.y)
        if(d<min){min=d;pt=q}
      }
    }
    if(!asse.length)return pt
    const a=asse[0],x=Math.abs(pt.x-a.x),y=Math.abs(pt.y-a.y)
    if(orto || (snap && Math.min(x,y)<tol))return x<y?{x:a.x,y:pt.y}:{x:pt.x,y:a.y}
    return pt
  }
  const target=!anello && cursore && (!copia || !ids.length)?cerca(cursore):undefined
  const fonti=anello?anello.fonti:copia?selezione:target?[target]:[]
  const asseFine=asse[1]??(hover && riferimento(hover))
  const asseLinea=asse[0]&&asseFine?{start:asse[0],end:asseFine}:null
  const gradiAsse=asseLinea && lunghezza(asseLinea)>1e-6?
    (Math.atan2(asseLinea.start.y-asseLinea.end.y,asseLinea.end.x-asseLinea.start.x)*180/Math.PI+180)%180:null
  let parti:Tratto[]=[], tratti:Tratto[]=[], errore=''
  const offsetPunti=useMemo(()=>offset && anello && valida?scosta(anello.punti,esterno?misura:-misura):null,[offset,anello,valida,misura,esterno])
  const destinazione=spec && anello && asseLinea && lunghezza(asseLinea)>1e-6
    ? lati(anello.punti).map(l=>specchia(l,asseLinea).start) : offsetPunti
  const evidenza=copia && !anello && !ids.length && hover?interno(hover):undefined
  if(anello){
    if(!chiusi.some(c=>anello.rettangolo?c.rettangolo===anello.rettangolo:c.fonti.length===anello.fonti.length &&
       c.fonti.every((l,i)=>anello.fonti[i]===l)))errore='Contorno cambiato. Riparti.'
    else if(offset && !valida)errore='Inserisci una distanza positiva'
    else if(!semplice(anello.punti))errore='Il perimetro si incrocia. Controlla i lati.'
    else if(offset && !destinazione)errore='I lati si toccano o si incrociano. Riduci la distanza.'
    else if(destinazione){
      parti=tratti=lati(destinazione)
      if(chiusi.some(c=>c.punti.length===destinazione.length && destinazione.every(q=>c.punti.some(t=>Math.hypot(q.x-t.x,q.y-t.y)<1e-6))))
        errore='Questo perimetro esiste già'
    }
  }else if(ids.length!==selezione.length)errore='Selezione cambiata. Riparti.'
  else if(spec && asseLinea && lunghezza(asseLinea)>1e-6){
    parti=selezione.map(s=>specchia(s,asseLinea))
    tratti=parti
  }else if(offset && selezione.length && cursore){
    const r=parallela(selezione[0],cursore.p,misura)
    if(r)tratti=parti=[r]
    else errore=valida?'Indica il lato della parallela':'Inserisci una distanza positiva'
  }else if(!copia && target && cursore){
    const r=modifica(target,linee,cursore.p,modo==='Estendi')
    if('errore' in r)errore=r.errore
    else {parti=r.parti;tratti=[r.segnale]}
  }
  if(parti.some(s=>[s.start,s.end].some(q=>!(q.x>=0&&q.x<=width&&q.y>=0&&q.y<=height))))errore='Risultato fuori dal foglio di lavoro'
  if(copia && parti.some((r,i)=>linee.some(s=>s.layerId===(anello?.rettangolo?.layerId??fonti[spec||anello?i:0]?.layerId) &&
      distanza(s,r.start)<1e-6 && distanza(s,r.end)<1e-6)))errore='Copia sovrapposta a una linea esistente'
  if(spec && !errore && asse.length===2 && !parti.length)errore='Scegli due punti distinti per l’asse'
  const pronto=!!parti.length && !errore && (spec?asse.length===2:!!anello || !!scelta)
  function reset(){
    attiva(undefined);gesto.current=undefined;raggruppa(false);seleziona([]);imposta([]);fissa(undefined);passa(undefined);avvisa('')
  }
  function conferma(){
    if(!pronto)return
    const ora=new Date().toISOString()
    if(anello?.rettangolo && destinazione){
      const r=anello.rettangolo
      if(parti.every(({start:a,end:b})=>Math.abs(a.x-b.x)<1e-7 || Math.abs(a.y-b.y)<1e-7)){
        const xs=destinazione.map(p=>p.x),ys=destinazione.map(p=>p.y)
        const x=Math.min(...xs),y=Math.min(...ys)
        applica([], [{...r,id:crypto.randomUUID(),createdAt:ora,updatedAt:ora,transform:{...r.transform,
          x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y}}],true)
      }else{
        applica([],parti.map(s=>createCadLine({...s,stroke:r.stroke,layerId:r.layerId,metadata:r.metadata})),true)
      }
      reset();return
    }
    const risultati=parti.map((s,i)=>{
      const base=fonti[spec||anello?i:0]
      return {...base,...s,updatedAt:ora,...(copia||i>0?{id:crypto.randomUUID(),createdAt:ora}:{})}
    })
    applica(fonti,risultati,copia)
    reset()
  }
  function leggi(e:PointerEvent<SVGSVGElement>):Cursore{
    const r=e.currentTarget.getBoundingClientRect(), k=width/r.width
    return {p:{x:(e.clientX-r.left)*k,y:(e.clientY-r.top)*height/r.height},k,tol:(e.pointerType==='touch'?15:10)*k}
  }
  function inizia(e:PointerEvent<SVGSVGElement>){
    e.stopPropagation()
    if(!e.isPrimary || e.button!==0)return
    if(spec && (ids.length||anello) && !asse.length && !multipla && !e.shiftKey && !e.ctrlKey){
      const inizio=leggi(e)
      tracciaAsse.current=inizio.p
      imposta([riferimento(inizio)]);passa(inizio)
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    if(!offset || ids.length)return
    const c=leggi(e)
    const forma=anello??interno(c)
    if(!forma)return
    e.currentTarget.setPointerCapture(e.pointerId)
    gesto.current={origine:c.p,anello:forma,base:anello && valida?(esterno?misura:-misura):0,mosso:false}
    attiva(forma);passa(c);avvisa('')
  }
  function muovi(e:PointerEvent<SVGSVGElement>){
    if(!e.isPrimary)return
    const c=leggi(e),g=gesto.current
    passa(c)
    if(!g)return
    const dx=c.p.x-g.origine.x,dy=c.p.y-g.origine.y
    if(!g.mosso && Math.hypot(dx,dy)<4*c.k)return
    g.mosso=true
    const centro=g.anello.punti.reduce((s,q,_,a)=>({x:s.x+q.x/a.length,y:s.y+q.y/a.length}),{x:0,y:0})
    const r=(p:Punto)=>Math.hypot(p.x-centro.x,p.y-centro.y)
    // Nelle forme a L il centro può cadere fuori dalla stanza.
    const pareti=lati(g.anello.punti)
    const distanzaBordo=(p:Punto)=>pareti.reduce((min,s)=>Math.min(min,distanza(s,p)),Infinity)*
      (contiene(g.anello.punti,p)?-1:1)
    const delta=contiene(g.anello.punti,centro)?r(c.p)-r(g.origine):distanzaBordo(c.p)-distanzaBordo(g.origine)
    const d=g.base+delta
    verso(d>=0)
    scrivi((Math.abs(d)*(fattore||1)).toFixed(fattore?3:1).replace('.',','))
  }
  function scegli(e:PointerEvent<SVGSVGElement>){
    if(!e.isPrimary || e.button!==0)return
    if(tracciaAsse.current){
      const fine=leggi(e)
      if(asse[0] && Math.hypot(fine.p.x-tracciaAsse.current.x,fine.p.y-tracciaAsse.current.y)>5*fine.k)
        imposta([asse[0],riferimento(fine)])
      tracciaAsse.current=undefined
      return
    }
    if(gesto.current){
      if(gesto.current.mosso)muovi(e)
      gesto.current=undefined
      if(e.pointerType==='mouse'){campo.current?.focus({preventScroll:true});campo.current?.select()}
      return
    }
    if(offset && anello)return
    const c=leggi(e), s=cerca(c)
    avvisa('');passa(c)
    if(spec && !ids.length && !anello){
      const stanza=interno(c)
      if(stanza){attiva(stanza);passa(undefined);return}
    }
    if(spec && (ids.length || anello)){
      if(!anello && !asse.length && (multipla || e.shiftKey || e.ctrlKey)){
        if(!s || (ids.includes(s.id) && ids.length===1))return
        seleziona(ids.includes(s.id)?ids.filter(i=>i!==s.id):[...ids,s.id]);return
      }
      const q=riferimento(c)
      imposta(asse.length===1 || (asse.length===2 && errore)?[asse[0],q]:[q]);return
    }
    if(offset && ids.length){fissa(c);return}
    if(!s){fissa(undefined);avvisa(copia?'Serve un contorno chiuso o una linea':'Tocca una linea modificabile');return}
    if(copia){seleziona([s.id]);passa(undefined)}
    else fissa(c)
  }
  const guida=multipla?'Tocca le linee, poi premi Asse':spec?(!anello && !ids.length?'Dentro per il perimetro, sul bordo per una linea':!asse.length?'Trascina l’asse o indica due punti':asse.length===1?'Indica la fine dell’asse':'Verifica la copia'):
    offset?(ids.length?'Tocca il lato desiderato':'Dentro per il perimetro, sul bordo per una linea'):
    modo==='Taglia'?'Tocca la parte da togliere':'Tocca l’estremità da allungare fino al primo bordo'
  const colore=modo==='Taglia'?'#dc293c':'#008557'
  function linea(s:Tratto,i:number,stroke:string,spessore:number){
    return <line key={i} x1={s.start.x} y1={s.start.y} x2={s.end.x} y2={s.end.y} stroke={stroke} strokeWidth={spessore*k} strokeLinecap="round"/>
  }
  return <>
    <svg aria-label="Modifica linee" width={width} height={height}
      style={{position:'absolute',inset:0,zIndex:55,cursor:'crosshair',touchAction:'none'}}
      onPointerMove={muovi} onPointerCancel={()=>{gesto.current=undefined;if(tracciaAsse.current)imposta([]);tracciaAsse.current=undefined}} onPointerLeave={()=>passa(undefined)}
      onPointerDown={inizia} onPointerUp={scegli} onClick={e=>e.stopPropagation()}>
      <g pointerEvents="none">
        {(anello||evidenza) && <polygon points={(anello||evidenza)!.punti.map(q=>q.x+','+q.y).join(' ')}
          stroke="#166fe3" strokeWidth={3*k} fill="#228aff" fillOpacity={0.12}/>}
        {!anello && !evidenza && (fonti.length?fonti:target?[target]:[]).map((s,i)=>linea(s,i,'#1674ec',5))}
        {asseLinea && <g strokeDasharray={6*k+' '+4*k}>{linea(asseLinea,0,'#e76a05',2)}</g>}
        {spec && !multipla && (ids.length>0 || anello) && [asse[0],asseFine].map((p,i)=>p && <circle key={i} cx={p.x} cy={p.y} r={5*k} stroke="white" fill="#ed7500"/>)}
        {asseLinea && gradiAsse!==null && <IndicatoreAngolo nome="Asse" p={asseLinea.end} gradi={gradiAsse} k={k} width={width}/>}
        <g data-prova={modo}>{tratti.map((s,i)=>linea(s,i,colore,6))}</g>
      </g>
    </svg>
    {createPortal(<div className="qp-modifica" role="group" aria-label={modo+' • comandi'}>
      <div role="status"><strong>{modo}{spec && anello?' · '+anello.punti.length+' lati':''}{gradiAsse!==null?' · Asse '+gradiAsse.toLocaleString('it-IT',{maximumFractionDigits:2})+'°':''}</strong> {errore||avviso||(offset && anello?'Trascina o scrivi la distanza · Originale invariato':pronto?'Verifica e applica':guida)}</div>
      {spec && !!ids.length && !asse.length && <button type="button" aria-pressed={multipla}
        onClick={()=>raggruppa(!multipla)}>{multipla?'Asse':'＋ Linee'} ({ids.length})</button>}
      {offset && anello && <span className="qp-verso">{['Esterno','Interno'].map((nome,i)=>
        <button type="button" key={nome} aria-pressed={esterno===(i===0)} onClick={()=>{verso(i===0);if(window.matchMedia("(pointer:fine)").matches)campo.current?.select()}}>{nome}</button>)}</span>}
      {offset && <label><input ref={campo} aria-label="Distanza offset" inputMode="decimal" value={valore} onFocus={e=>e.target.select()}
        onChange={e=>scrivi(e.target.value)} aria-invalid={!valida} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(pronto)conferma();else e.currentTarget.blur()}}}/>{fattore?'m':'px'}</label>}
      <button type="button" aria-label="Riparti" title="Riparti" onClick={reset}><RotateCcw size={17}/></button>
      <button type="button" disabled={!pronto} onClick={conferma}><Check size={18}/>{anello?"Crea copia":"Applica"}</button>
      <button type="button" aria-label="Fine modifica" title="Fine modifica" onClick={chiudi}><X size={19}/></button>
    </div>,document.body)}
  </>
}
