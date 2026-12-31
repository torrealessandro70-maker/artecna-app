import {descrizioneSKP} from './texture-skp.js'
import {archivio,ambito,apriVersione,pacchetto} from './archivio.js'
import {salvaConNome} from './salva-con-nome.js'
import {sincronizza} from './sync-sopralluogo.js'
import {elencoIniziale,finestraDisegni,leggiVoce,suggerisciNome} from './disegni.js'
import {unit,setUnit,parseLength,formatLength,lengthText} from '../units.js'
import {q,qa,esc,save,toast,modal,dirty} from '../ui.js'
import {viste,fasi,inVista,vistaFasi,coloriFasi,assegnaFase,nuoviElementi,puntoTratto,disegnaTratto} from './fasi.js'
import {demolisciTratto,dividiMuro,intersezioneTaglio} from './tratto-demolizione.js'
import {id,dist,along,projectWall,makeWall,makeRoom,fromRoom,openingCenter} from './geometry.js'
import {porte,tipoPorta,scorre} from './porte.js'
import {finestre,vasistas,anteFinestra} from './finestre.js'
import {targetAt,wallTarget} from './agganci.js'
import {capture,prepare,translated,deltaTo} from './trasferisci.js'
import {camera,fit,overlays,snap,lineCursor,alignLine,distance3,boxKeys,clamp,fmt,clean,vertices,linePick,wallPoint} from './view.js'
import {trasformabile,contienePunto,vanoSotto} from './trasforma-muro.js'
import {pannelloMuri} from './pannello-muri.js'
import {proprietaMateriale,descriviFinitura} from './proprieta-materiale.js'
import {pannelliFinitura,unisciPannelli} from './pannello-finitura.js'
import {destinazione,controlloMuro,finituraLato,rivestiMuro,facceMuro} from './destinazione-muro.js'
import {dividiFaccia,impostaDivisione} from './dividi-faccia.js'
import {suFaccia,orientaLinea,guidaFaccia} from './linea-faccia.js'
import {toWallButton,openingControls,tools,markup,properties,layers,extent,side,paletteMenu,action,hiddenList,guideCommands,wallSides,wallControls,orthoButton,measureControls,surfaceControls,info} from './panel.js'
import {misuraFaccia} from './misura-faccia.js'
import {puntoQuotato,creaQuota,aggiornaQuote,quoteVisibili,invertiAttacchi} from './quote-collegate.js'
import {formatoMisura,disegnaMisura,trovaMisura} from './testo-misura.js'
import {pianoMisura,posizioneMisura} from './posizione-misura.js'
import {pianoFaccia} from './faccia.js'
import {render,wallHeight,doorSwing} from './render.js'
import {disegnaRotazione} from './guida-rotazione.js'
import {pageImage} from './base-pdf.js'
import {sameScene,closedLine,replaceContour,canStyle,withDisplay,canTransparency,transparencyItems,withTransparency} from './project.js'
import {joinedContour,selectedContour} from './contorno.js'
import {strokeContour,draftContact,flatFace} from './ciclo-linee.js'
import {wallAxis,resizeWall,screenAxis} from './wall-pull.js'
import {wallSnap} from './wall-snap.js'
import {wallAxisPoints,joinWallAxes} from './wall-side.js'
import {prepareParallel} from './parallel.js'
import {setupToolbar} from './toolbar.js'
import {preparaBarre} from './barre.js'
import {preferences,savePreferences,gridValue} from './scatto.js'
import {activeStorey,levelChange,syncStoreys} from './livelli.js'
import {measuredGuide,guideEnds,along3} from './riferimenti.js'
import {pickGuide,guideTarget} from './guide-snap.js'
import {guideReading,guideTravel,adjustedMarks} from './guide-edit.js'
import {pullingPlane,parallelPlanes,solidSnap} from './solid-snap.js'
import {leggiStanze} from '../import-stanza.js'
import {boolean,offset,follow,asMesh,push,convexParts,extrudePlane} from './kernel.js'
import {finishes,copy,copyCoatings,meta,cleanup,check,classic,visible as allVisible,center,transform,fresh,group,symbol,replacePart,surface,path,rectify,circle,arc,number} from './project.js'

const point=p=>({x:p.x,y:p.y})
const vertex=p=>({...point(p),z:p.z??0})
const sideKey='artecna.quaderno3d.latoMuro.v1'
const xrayKey='artecna.quaderno3d.raggiX.v1'
function preferredXray(){
  try{return globalThis.localStorage?.getItem(xrayKey)==='true'}
  catch{return false}
}
function preferredSide(){
  try{
    const side=globalThis.localStorage?.getItem(sideKey)
    if(Object.hasOwn(wallSides,side))return side
  }catch{ /* Preferenze locali non disponibili. */ }
  return 'center'
}
const multiKey=e=>e.shiftKey||e.ctrlKey||e.metaKey
const dec=x=>/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(x.trim())?Number(x.trim().replace(',','.')):NaN
const withUnit=label=>label+' ('+unit()+')'
const dimensions=(...lengths)=>lengths.map(formatLength).join(' × ')
const splitValues=text=>text.trim().split(/\s*[x×;*]\s*/i)
const actEl=a=>q('#studio [data-act="'+a+'"]')
const drawing=k=>['wall','room','line','free','rect','rotated','circle','poly','arc','solid','measure','tape','dim','guide','angle','axes'].includes(k)
const open=i=>i&&['window','door','void'].includes(i.kind)
const body=i=>i&&['solid','floor','mesh','face'].includes(i.kind)
const owner=(s,key)=>s.items.find(i=>i.id===key||i.openings?.some(o=>o.id===key))
const find=(s,key)=>{const i=owner(s,key);return i?.id===key?i:i?.openings?.find(o=>o.id===key)}
const fail=msg=>{throw Error(msg)}
const protect=fn=>(...args)=>{try{return fn(...args)}catch(e){toast(e.message);return false}}
function askForm(title,html,fn,ok='Applica'){
 const node=modal(title,html+'<p class="error" id="workError" role="alert"></p>',ok,()=>{
   try{return fn()}catch(e){q('#workError').textContent=e.message;return false}
 })
 node.querySelector('input')?.select()
 return node
}
const val=(k,min=-200,max=200)=>{
 const e=q('#'+k),scalar=e.dataset.scalar,n=scalar?dec(e.value):parseLength(e.value)
 const show=scalar?String:lengthText
 if(!e.value.trim()||!number(n,min,max))fail('Inserisci un valore compreso fra '+show(min)+' e '+show(max)+'.')
 return n
}
const field=(k,title,n,scalar=false)=>'<label>'+(scalar?title:withUnit(title))+
 '<input autocomplete="off" id="'+k+'" '+(scalar?'data-scalar="1" ':'')+'value="'+(scalar?String(n).replace('.',','):formatLength(n))+'"></label>'
const nameBox=(t,n,fn)=>askForm(t,'<label>Nome<input id="cadNewName" maxlength="70" value="'+esc(n)+'"></label>',()=>{
 const value=q('#cadNewName').value.trim()
 if(!value)fail('Inserisci un nome.')
 return fn(value)
})
function updateRoom(s,r){
 const before=classic(s)
 const floor=s.items.find(i=>i.kind==='floor')
 const x=Math.min(...floor.points.map(p=>p.x)),y=Math.min(...floor.points.map(p=>p.y))
 const next=fromRoom(r),reversedIds=new Set()
 transform(next.items,{x,y})
 for(const i of next.items){
   const old=i.kind==='floor'?floor:s.items.find(w=>w.kind==='wall'&&
     ((i.a.x===i.b.x&&w.a.x===w.b.x&&(i.a.x<x)===(w.a.x<x))||
      (i.a.y===i.b.y&&w.a.y===w.b.y&&(i.a.y<y)===(w.a.y<y))))
   if(!old)continue
   i.id=old.id
   if(old.kind==='floor')i.h=old.h
   if(old.color===i.color||before&&(i.kind==='floor'?before.pavimento===r.pavimento:before.colore===r.colore)){
     i.color=old.color
     if(old.material)i.material=old.material
     if(old.finish)i.finish={...old.finish}
   }
   if(old.strata&&i.kind==='floor')i.strata=copy(old.strata)
   if(old.label)i.label=old.label
   if(old.phase)i.phase=old.phase
   if(old.display)i.display={...old.display}
   if(i.kind==='wall'){
     // La stanza classica rigenera i vani e misura dal filo interno del muro.
     const reversed=(i.b.x-i.a.x)*(old.b.x-old.a.x)+(i.b.y-i.a.y)*(old.b.y-old.a.y)<0
     if(reversed)reversedIds.add(old.id)
     if(old.strata)i.strata=reversed?copy(old.strata).reverse():copy(old.strata)
     if(old.coatings)i.coatings=copyCoatings(old.coatings,reversed,dist(old.a,old.b))
     for(const o of i.openings){
       const prev=old.openings.find(p=>p.kind===o.kind&&
         Math.abs((reversed?dist(old.a,old.b)-p.at:p.at)-old.t/2-(o.at-i.t/2))<1e-6)
       if(prev){
         o.id=prev.id
         if(reversed)reversedIds.add(prev.id)
       }
       if(prev?.display)o.display={...prev.display}
       if(prev?.swing)o.swing=reversed?-prev.swing:prev.swing
       else if(prev?.kind==='window'&&reversed)o.swing=-1
       if(prev&&!vasistas(prev)&&(prev.hinge==='end')!==reversed)o.hinge='end'
       if(prev?.glazing)o.glazing=prev.glazing
       if(prev)for(const k of ['windowType','doorType','depth','panels','frameFinish','frameColor','paneTone'])
         if(k in prev)o[k]=prev[k]
     }
   }
 }
 if(s.meta){
   next.meta=copy(s.meta)
   if(reversedIds.size)invertiAttacchi(next.meta.marks,reversedIds)
 }
 if(s.underlay)next.underlay=s.underlay
 return next
}
export function studio({initial,preview,choose,validRoom}){
 const root=q('#studio')
 root.innerHTML=markup()
 const canvas=q('#cadCanvas'),ctx=canvas.getContext('2d'),input=q('#cadValue')
 const defaults={h:2.8,t:.15,solidHeight:.3,sides:6,distance:0,door:{w:.9,h:2.1,sill:0},window:{w:1.4,h:1.3,sill:.9}}
 const v={plan:false,az:.59,el:.55,dx:0,dy:0,unit:90,center:{x:0,y:0,z:0}}
 const opts={grid:true,...preferences(),xray:preferredXray(),ortho:false,cut:true,sun:null,section:null,multi:false,material:'mattone',color:null}
 function xrayButton(){
   const button=actEl('xray')
   button.setAttribute('aria-pressed',String(opts.xray))
   button.querySelector('b').textContent=opts.xray?'ON':'OFF'
 }
 xrayButton()
 const gridStep=e=>opts.gridSnap&&!e.altKey?opts.step:0
 let lastPointer=null
 let scene=fromRoom(initial),saved=scene,history=[],future=[],demo=true,keys=[],hover=null,face=null
 let servizi={},remoto=null,presente=false,gestore=null,cambio=false,disegnoId=null
 let nomeJSON=''
 const versioni=archivio({
   leggi:()=>scene,
   ripristina:next=>replace(remoto?{...next,name:scene.name}:next,{modified:true}),
   comeNuovo:next=>gestore.nuovo('importa',next)
 })
 function indicatore(label,errore){
   const b=actEl('save'),stato=q('#cadState')
   const testo=errore|| (label==='Salvato'?'Salvato nel sopralluogo':label==='Invio…'?'Salvataggio nel sopralluogo…':'Salva nel sopralluogo')
   b.dataset.sync=errore?'errore':label==='Salvato'?'ok':'attesa'
   b.title=testo
   b.setAttribute('aria-label',label==='Salva'?testo:testo+' · Salva nel sopralluogo')
   q('span',b).textContent=label
   stato.textContent=errore?'Non salvato':label==='Salvato'?'Nel sopralluogo':'Sopralluogo'
   stato.title=testo
   if(errore)toast(errore)
   if(label==='Salvato'&&scene===saved&&draft.length<2)dirty.delete('cad')
   else if(errore||label==='Invio…')dirty.add('cad')
 }
 async function inviaModello(){
   if(!remoto)return true
   const invio=remoto.salva()
   await versioni.invia()
   return invio
 }
 async function collegaModello(c){
   if(!c.multi)throw Error('Aggiorna il sopralluogo.')
   const {utente,nota}=c
   const disegni=elencoIniziale(c.modello)
   const cerca=id=>disegni.find(d=>d.id===id)
   async function scrivi(id,s){
     const precedente=cerca(id)
     const json=pacchetto(s)
     const rev=await richiesta({azione:'salva3d',utente,nota,disegno:id,base:precedente?.revisione,json})
     if(!rev)throw Error('Salvataggio non confermato. Riprova.')
     const voce={id,nome:s.name.trim(),versione:1,revisione:rev,json,aggiornato:new Date().toISOString()}
     if(precedente)disegni[disegni.indexOf(precedente)]=voce
     else disegni.push(voce)
   }
   async function carica(id,modello,plan=false){
     if(modello.underlay)await pageImage(modello.underlay.source)
     cambio=true
     try{
       if(replace(modello,{plan})===false)throw Error('Modello non valido.')
       disegnoId=id
       presente=!!cerca(id)
       saved=scene
       dirty.delete('cad')
       // Ogni coda conserva l'identità del proprio disegno anche dopo un cambio.
       remoto=sincronizza({
         iniziale:scene,
         invia:s=>scrivi(id,s),
         stato:(label,errore)=>indicatore(label==='Salvato'&&!presente?'Salva':label,errore),
         conferma:s=>{saved=s;presente=true}
       })
       indicatore(presente?'Salvato':'Salva')
       return await versioni.collega({...c,modello:undefined,disegno:id})
     }finally{cambio=false}
   }
   async function primaDelCambio(){
     if(cambio||draft.length>1)throw Error('Termina il tracciamento prima di cambiare disegno.')
     const corrente=scene
     if(!await inviaModello()||corrente!==scene||remoto.pendente())
       throw Error('Il disegno aperto ha modifiche non salvate. Controlla il salvataggio prima di cambiare.')
   }
   gestore=finestraDisegni({
     lista:()=>disegni,attivo:()=>presente?disegnoId:null,leggi:()=>scene,
     importa:()=>q('#cadFile').click(),
     apri:async id=>{
       await primaDelCambio()
       await carica(id,await leggiVoce(cerca(id),c,richiesta))
     },
     crea:async(modello,plan)=>{
       await primaDelCambio()
       const id=disegni.length?crypto.randomUUID():'originale'
       await scrivi(id,modello)
       await carica(id,modello,plan)
       toast('Nuovo disegno salvato nel sopralluogo.')
     }
   })
   const pulsante=document.createElement('button')
   pulsante.id='disegni3D';pulsante.className='soft';pulsante.textContent='Disegni 3D'
   pulsante.onclick=gestore.mostra
   q('#help').before(pulsante)
   q('span',actEl('save')).setAttribute('aria-live','polite')
   let locale
   if(!disegni.length)locale=await carica('originale',{name:'Rilievo 3D',items:[]},true)
   else if(disegni.length===1){
     const voce=disegni[0]
     locale=await carica(voce.id,await leggiVoce(voce,c,richiesta))
   }else{
     // La scelta non scarica in anticipo il disegno più recente. Se l'utente
     // chiude l'elenco, parte da un foglio vuoto con un'identità indipendente.
     await carica(crypto.randomUUID(),{name:suggerisciNome('Nuovo disegno',disegni),items:[]},true)
   }
   window.addEventListener('online',()=>{if(remoto.pendente())void inviaModello()})
   document.addEventListener('visibilitychange',()=>{if(document.hidden&&remoto.pendente())void inviaModello()})
   if(!presente&&locale){
     const iniziale=scene,inizio=disegnoId
     const el=modal('Bozza su questo dispositivo','<p>Il sopralluogo non ha ancora un disegno 3D. Vuoi usare <strong>'+esc(locale.nome)+'</strong> del '+esc(new Date(locale.data).toLocaleString('it-IT'))+'? Trovi le altre versioni in Organizza → Archivio 3D.</p>','Apri e salva nel sopralluogo',async()=>{
       try{
         const azione=q('#modalAction',el)
         const modello=apriVersione(locale,ambito({...c,disegno:inizio}))
         if(modello.underlay)await pageImage(modello.underlay.source)
         if(!el.open||!azione?.isConnected||scene!==iniziale||disegnoId!==inizio)return false
         replace(modello,{modified:true})
         void inviaModello()
       }catch(e){toast(e.message);return false}
     })
     return true
   }
   if(disegni.length!==1){gestore.mostra();return true}
   if(locale&&locale.json!==cerca(disegnoId).json)toast('Altre versioni su questo dispositivo in Organizza → Archivio 3D.')
   return false
 }
 function richiesta(dati){
   const id=crypto.randomUUID()
   return new Promise((ok,no)=>{
     const pulisci=()=>{clearTimeout(timer);window.removeEventListener('message',risposta)}
     const timer=setTimeout(()=>{pulisci();no(Error(dati.azione==='salva3d'?'Salvataggio 3D non confermato. Controlla la rete e riprova.':'Risposta non ricevuta. Verifica gli appunti prima di riprovare.'))},60000)
     function risposta(e){
       if(e.origin!==location.origin||e.source!==window.parent||e.data?.tipo!=='quaderno3d:esito'||e.data.id!==id)return
       pulisci()
       if(e.data.errore)no(Error(e.data.errore))
       else ok(e.data.valore)
     }
     window.addEventListener('message',risposta)
     window.parent.postMessage({...dati,id,tipo:'quaderno3d:richiesta'},location.origin)
   })
 }
 let tool='select',draft=[],cursor=null,ruler=null,drag=null,ghost=null,reading='',pick=()=>null
 let lock=null,cam,frame=0,lastSize='',gesture=null,tab='info',sceneKey={},axes=null,edit=null,placeable=null,corner=null,faceRect=null,pathPreview=null
 let clipboard=null,batch=null,moving=null,marker=null,reference=null
 let wallSide=preferredSide(),chain=[],parallel=null,lastDistance=.1
 let openingSelection=[],remainingWalls=[]
 let guideMode='across',selectedGuide=null,guideOp=null,guideClip=null,lastTape=null
 let pendingSurface=null,selectedSurface=null,pointedSurface=null,surfacePointer=null
 let seriesStep=.6,seriesCount=4
 const styleBox=q('#cadStyle'),scope=q('#styleScope'),opacityInput=q('#styleTransparency')
 let stylePreview=null,transparencyPanel=false
 const levels=q('#transparencyLevels')
 let levelPanel=null,phasePanel=null,phaseView='compare',phaseMode='existing',partial=null
 function visible(s,includeHidden=false,building=false){
   const state=allVisible(s,includeHidden,building)
   return includeHidden?state:quoteVisibili(vistaFasi(state,phaseView))
 }
 // Le selezioni importate possono contenere migliaia di elementi.
 // Mantieni l'ordine dei clic anche quando usi un indice per le ricerche.
 function indiceElementi(s,vani){
   const index=new Map()
   for(const i of s.items){
     index.set(i.id,i)
     if(vani&&i.openings)for(const o of i.openings)index.set(o.id,i)
   }
   return index
 }
 function levelIDs(){
   const index=keys.length>8?indiceElementi(scene,true):null
   return [...new Set(keys.map(k=>(index?index.get(k):owner(scene,k))?.id).filter(Boolean))]
 }
 function levelButtons(){
   for(const b of qa('[data-act=levels],[data-act=levelPDF]',root)){
     b.setAttribute('aria-controls','cadLevels')
     b.setAttribute('aria-expanded',String(!!levelPanel?.open))
   }
 }
 const fingers=new Map()
 const sourcePoint=p=>tool==='line'?vertex(p):tool==='tape'?vertex(v.plan?point(p):p):
   ['dim','measure','angle'].includes(tool)?puntoQuotato(p,visible(scene)):
   tool==='wall'&&p.raised?{...point(p),raised:p.raised}:point(p)
 const tracing=()=>tool==='line'&&draft.length>1
 const placing=()=>tool==='paste'||tool==='grip'||!!moving||!!parallel||!!guideOp
 const current=()=>keys.at(-1), active=()=>find(scene,current())
 const groupOf=key=>scene.meta?.groups.find(g=>g.ids.includes(key))
 const editableLine=i=>i.kind==='path'&&(groupOf(i.id)?.id??null)===edit
 function selectedItems(s=scene){
   const index=keys.length>8?indiceElementi(s,false):null
   return keys.map(k=>index?index.get(k):s.items.find(i=>i.id===k)).filter(Boolean)
 }
 const clickedSides=new Map()
 let wallChoice={}
 function selectedSides(items=selectedItems()){
   return destinazione(scene,items.filter(i=>i.kind==='wall'),clickedSides,wallChoice)
 }
 function changeSides({scope,manual,band}){
   wallChoice={scope,manual,band}
   sync()
 }
 const drawScene=()=>coloriFasi(visible(stylePreview||(ghost?aggiornaQuote(ghost):scene)),phaseView)
 const drawingName=()=>{
   if(!scene.meta?.storeys)return scene.name
   const level=activeStorey(scene)
   return scene.name+' · '+level.name+' · '+lengthText(level.z)
 }
 let hoverFace=null,hoverPoint=null
 const getHit=(p,e)=>{
   const surface=pick(p.x,p.y)
   if(tool==='pull'||tool==='surface')return surface
   // Una traccia rimasta sul bordo non deve intercettare il clic sul
   // corpo in pianta. Alt consente di riprendere la linea sottostante.
   if(tool==='select'&&v.plan&&!e?.altKey){
     const item=find(scene,surface)
     if(item&&(item.kind==='wall'||item.kind==='mesh'||item.kind==='solid'&&item.h>0))return surface
   }
   return linePick(cam,drawScene(),p)||surface
 }
 const wallMeasure=()=>tool==='pull'&&keys.length===1&&active()?.kind==='wall'&&typeof face==='string'?wallAxis(active(),face):null
 const scalarInput=()=>tool==='rotate'||tool==='scale'
 const measureType=()=>tool==='rotate'?'Gradi (°)':tool==='scale'?'Fattore':withUnit(
   lock?'Asse '+lock:tool==='move'?(open(active())?'Δ':'ΔX × Y × Z'):
   tool==='room'||tool==='rect'?'L × P':tool==='pull'?(active()?.kind==='face'?'Spessore':active()?.kind==='mesh'||face>=2?'Spinta':active()?.kind==='solid'?'Altezza':'Misura'):
   ['circle','poly'].includes(tool)?'Raggio':draft.length?'Lunghezza':active()?.kind==='wall'?'Asse':open(active())?'Centro':'Misura')
 function paint(){
   frame=0
   if(root.hidden)return
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h)return
   const ratio=Math.min(2,window.devicePixelRatio||1,3000/Math.max(w,h))
   if(lastSize!==w+'x'+h){
     lastSize=w+'x'+h;canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
     ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);fit(v,visible(scene),w,h)
   }
   cam=camera(w,h,v)
   ctx.clearRect(0,0,w,h)
   const state=drawScene(),preview=parallel&&ghost?[ghost.items.at(-1).id]:batch&&ghost?batch.ids:openingSelection.length?openingSelection:keys
   const selected=preview.at(-1),selection=new Set(preview)
   const target=ghost&&drag?.snap
   pick=render(ctx,state,cam,{...opts,onTexture:draw,pickVoids:['select','move','erase','door','window'].includes(tool),compare:phaseView==='compare',selected,hover:target?.id??marker?.id??hover,selection,face:tool==='pull'||typeof face!=='string'?face:null,hoverFace})
   const sel=find(state,selected)
   const visibleH=sel?.kind==='wall'?wallHeight(sel,state,cam,opts):sel?.h
   const pointed=tool==='pull'&&hoverFace&&find(scene,hover)
   const measure=pointed?.kind==='wall'?wallAxis(pointed,hoverFace):wallMeasure()
   const direction=measure&&screenAxis(cam,measure)
   const guide=direction?{...direction,origin:hoverPoint,snap:target?.point}:target?{snap:target.point,loop:target.loop,grip:drag.grip}:marker?{snap:marker}:null
   if(direction&&drag?.k==='pull'){
     const size=wallAxis(sel,drag.fi).size
     const pixels=(size-measure.size)*direction.pixels
     guide.origin={x:drag.p.x+pixels*direction.x,y:drag.p.y+pixels*direction.y}
     input.placeholder=formatLength(size)
   }
   const value=reading||(measure?measure.label+' '+lengthText(measure.size):'')
   const wallPreview=tool==='wall'&&cursor&&draft.length&&dist(draft[0],cursor)>.001?
     {...wallAxisPoints(draft[0],cursor,defaults.t,wallSide),t:defaults.t,start:chain.length>=2?chain[0].from:null}:null
   const selectedMark=ghost&&guideOp?guideOp.preview:selectedGuide?.id??selectedSurface?.id
   const rotating=tool==='rotate'&&keys.length&&selectedItems().length>0
   overlays(ctx,cam,{draft,cursor,tool,ruler,lock,selection,selected:preview.length===1?selected:null,dims:!preview.length,scene:state,reading:rotating&&!drag?.issue?'':value,guide,visibleH,dragging:!!drag&&!!ghost,sides:defaults.sides,axes,faceRect,pathPreview,wallPreview,selectedMark,guideMode,guideOp,showAxis:!rotating})
   if(partial&&active()?.id===partial.id){
     if(partial.facade)guidaFaccia(ctx,cam,active(),partial)
     else disegnaTratto(ctx,cam,active(),partial)
   }
   if(rotating){
     const d=drag?.k==='rotate'?drag:null
     const degrees=input.value.trim()?dec(input.value):0
     disegnaRotazione(ctx,cam,{origin:d?.pivot??center(selectedItems()),start:d?.world,axes,
       angle:d?.angle??(Number.isFinite(degrees)?degrees%360*Math.PI/180:0)})
   }
   if(pendingSurface&&surfacePointer){
     const {plane,anchor}=pendingSurface
     const at=posizioneMisura(cam,surfacePointer,plane,anchor)
     disegnaMisura(ctx,cam,{...pendingSurface,points:[at]},true)
   }
   if(drag?.box&&drag.end){
     const {p,end}=drag,inside=end.x>=p.x
     ctx.save();ctx.fillStyle=inside?'#126cca33':'#07945838'
     ctx.fillRect(p.x,p.y,end.x-p.x,end.y-p.y)
     ctx.setLineDash(inside?[]:[6,4]);ctx.strokeStyle=inside?'#125cae':'#057366';ctx.lineWidth=1.6
     ctx.strokeRect(p.x,p.y,end.x-p.x,end.y-p.y);ctx.restore()
   }
   actEl('reset').textContent=Math.round(100*v.unit/v.fit)+'%'
 }
 function draw(){if(!frame)frame=requestAnimationFrame(paint)}
 function reframe(){lastSize='';draw()}
 function cancel(){
   partial=null
   pendingSurface=selectedSurface=pointedSurface=surfacePointer=null
   openingSelection=[]
   selectedGuide=null;guideOp=null;lastTape=null
   parallel=null
   closeStyles()
   chain=[];lastPointer=null
   batch=null;moving=null;marker=null;reference=null
   hoverFace=null;hoverPoint=null
   lock=null;draft=[];ruler=null;cursor=null;hover=null;drag=null;ghost=null;reading='';input.value='';corner=null;faceRect=null;pathPreview=null;placeable=null
 }
 function tips(){
   const i=active(),start=!!draft.length,axis=wallMeasure()
   q('#cadTip').textContent=corner?'Tocca l’angolo opposto sulla stessa superficie.':start?({
    room:'Tocca l’angolo opposto o scrivi le misure interne, es. 4m × 3m.',
    wall:'Indica il punto successivo o digita la lunghezza. Orto ON/OFF (F8) · Esc termina.',
    solid:'Continua il profilo. Chiudi sul punto di partenza o con Invio.',
    line:lock?'Premi di nuovo '+lock+' per liberare l’asse. Esc conserva la linea.':'Orto ON/OFF (F8) · Maiusc vincola il tratto. Esc conserva la linea.',
    measure:'Indica il secondo punto o scrivi la distanza e premi Invio.',
    tape:lock==='Z'?'Indica l’altezza o punta in basso per scendere. Perpendicolare crea una guida orizzontale alla quota.':'Punta nella direzione voluta o scegli X, Y o Z (↑) e digita una distanza.'
   })[tool]||tools[tool][3]:tools[tool][3]
   q('#cadActive').textContent=tools[tool][1]+(lock?' · '+lock:'')
   q('#cadComplete').hidden=!start&&!corner
   q('#cadComplete').textContent=tool==='solid'?'Chiudi':corner?'Annulla':'Termina'
   if(axis)q('#cadTip').textContent='Trascina o digita la misura finale. La faccia opposta resta ferma.'+(opts.snap?' Rilascia su «A filo».':'')
   else if(tool==='pull'&&opts.snap)q('#cadTip').textContent='Trascina fino alla quota o punta una faccia distante. Rilascia su «A filo». Alt sospende gli agganci.'
   if(tool==='select'&&opts.multi)q('#cadTip').textContent='Aggiungi oggetti o riquadri. → interi, ← anche parziali.'
   if(moving)q('#cadTip').textContent='Indica la destinazione. Esc annulla lo spostamento.'
   const controls=q('#cadAxis')
   const axisButtons=()=>['X','Y','Z'].map(k=>'<button data-axis="'+k+'" title="Blocca asse '+k+(k==='Z'?' · Altezza (↑)':'')+'" aria-label="Blocca asse '+k+'" aria-pressed="'+(k===lock)+'">'+k+'</button>').join('')
   const stop=action('cancelOp','X','Annulla posizionamento','Annulla')
   if(tool==='surface'||selectedSurface){
     controls.innerHTML=surfaceControls(!!selectedSurface,!!pendingSurface)
     showSurface()
     if(selectedSurface)q('#cadTip').textContent='Testo della misura. Spostalo, copialo o eliminalo.'
     if(pendingSurface)q('#cadTip').textContent='Tocca dove vuoi posare il testo. Esc annulla.'
   }else if(guideOp){
     const title=guideOp.step?'Passo '+lengthText(guideOp.step):guideOp.mode==='move'?'Sposta guida':'Copia guida'
     controls.innerHTML='<b>'+title+'</b>'+axisButtons()+stop
     q('#cadTip').textContent=guideOp.step?(guideOp.count?'Indica il lato dove creare le copie.':'Trascina per ripetere la guida a passo costante. Rilascia per confermare.'):guideOp.fixed?'Indica il lato a '+lengthText(guideOp.fixed)+'.':'Indica la destinazione oppure punta il lato e digita la distanza. Alt sospende gli agganci.'
   }else if(selectedGuide){
     controls.innerHTML=axisButtons()+guideCommands()
     q('#cadTip').textContent='Trascina per spostare. Z cambia quota. Copia e Serie creano parallele.'
   }else if(tool==='tape'||tool==='measure'){
     controls.innerHTML=(tool==='tape'?axisButtons():'')+measureControls(tool,guideMode,!!ruler)
     if(tool==='measure'&&ruler)q('#cadTip').textContent='Crea una quota o una guida, oppure indica il primo punto di una nuova misura.'
   }else if(tool==='paste'||tool==='grip')controls.innerHTML='<b>'+(tool==='grip'?'Presa':'Incolla')+'</b>'+stop
   else if(parallel)controls.innerHTML='<b>Offset · '+lengthText(lastDistance)+'</b>'+stop
   else if(tool==='wall')controls.innerHTML=wallControls(wallSide)
   else if(tool==='line'||tool==='move'&&!open(i)){
     controls.innerHTML=axisButtons()+(moving?stop:'')
     if(tool==='line')controls.insertAdjacentHTML('beforeend',orthoButton)
     if(tool==='line'&&draft.length>=3)controls.insertAdjacentHTML('beforeend',action('closeLine','Square','Chiudi faccia','Chiudi faccia'))
   }else if(openingSelection.length&&['door','window'].includes(tool)){
     controls.innerHTML='<b>'+openingSelection.length+' sel.</b>'+toWallButton
     q('#cadTip').textContent='Tocca una delle pareti selezionate per trasformarle insieme e inserire il vano solo qui.'
   }else if(tool==='select'&&(opts.multi||keys.length||clipboard||remainingWalls.length)){
     const selected=selectedItems(),copyable=keys.length&&keys.length===selected.length
     controls.innerHTML=(opts.multi||keys.length?'<b>'+keys.length+' sel.</b>':'')+
       (selected.some(trasformabile)?toWallButton:'')+
       (selected.some(i=>i.kind!=='path')?action('editMaterial','SwatchBook','Proprietà materiale','Materiale'):'')+
       (keys.length===1&&i?.kind==='wall'?action('divideFace','Slice','Dividi faccia','Dividi faccia'):'')+
       (keys.length===1&&open(i)?openingControls(i):'')+
       (remainingWalls.length?action('remainingWalls','BoxSelect','Seleziona le forme da verificare','Da verificare · '+remainingWalls.length):'')+
       (copyable?action('copyQuick','Copy','Copia selezione','Copia'):'')+
       (clipboard?action('pasteQuick','Clipboard','Incolla selezione','Incolla'):'')
   }else controls.innerHTML=''
   for(const button of qa('[data-act=ortho]',root)){
     const caption=opts.ortho?'Orto ON':'Orto OFF'
     button.querySelector('span').textContent=caption
     button.title=caption+' · '+(opts.ortho?'Disattiva':'Attiva')+' il vincolo agli assi (F8)'
     button.setAttribute('aria-label',button.title)
     button.setAttribute('aria-pressed',String(opts.ortho))
     button.setAttribute('aria-keyshortcuts','F8')
   }
   q('.cadStatus .cadInput',root).hidden=tool==='surface'||!!selectedSurface
   q('#cadLabel').textContent=guideOp?withUnit(guideOp.step?'Passo':'Distanza'):axis?withUnit(axis.label):measureType()
   if(partial){
     if(partial.facade){
       q('#cadActive').textContent='Dividi faccia'
       q('#cadTip').textContent=partial.start?'Indica il secondo punto. Poi puoi correggere le misure.':'Traccia la linea sulla parete con due punti o trascina. Maiusc vincola la direzione.'
       controls.innerHTML=action('bandDirection','Slice','Direzione della linea',partial.horizontal?'Orizzontale':'Libera')+
         action('bandFront','SquareDashed','Apri prospetto','Prospetto')+stop
       q('#cadLabel').textContent=withUnit('Quota')
       input.placeholder=formatLength(1.2)
       return
     }
     q('#cadTip').textContent=(partial.step===1?'Primo':'Secondo')+' punto sul muro o distanza da A con Invio.'
     if(partial.split){
       q('#cadActive').textContent='Dividi muro'
       q('#cadTip').textContent=partial.start?'Indica il secondo punto oltre l’asse del muro.':'Traccia una linea attraverso il muro, tocca il punto di taglio o scrivi la distanza da A.'
       controls.innerHTML='<b>Dividi muro</b>'+stop
     }else controls.innerHTML=''
     q('#cadLabel').textContent=withUnit('Da A')
     input.placeholder='0 – '+formatLength(partial.length)
     return
   }
   input.placeholder=axis?formatLength(axis.size):({room:dimensions(4,3),rect:dimensions(4,3),scale:'1,25',rotate:'45',
     move:open(i)?formatLength(.2):dimensions(1,.5,0),pull:'es. '+formatLength(.25)})[tool]||'es. '+formatLength(3.5)
 }
 function setMenu(k){
   qa('#studio [data-menu]').forEach(b=>b.classList.toggle('active',b.dataset.menu===k))
   qa('[data-ribbon]').forEach(b=>{b.hidden=!b.dataset.staccata&&b.dataset.ribbon!==k})
   q('.ribbonScroll').scrollLeft=0
 }
 function showTab(k,scroll=false){
   tab=k
   if(scroll){root.classList.remove('noSide','wide')}
   if(scroll&&window.innerWidth<=800)q('#cadPanel').scrollIntoView({block:'start'})
   sync()
 }
 function sync(){
   stylePreview=null
   pointedSurface=surfacePointer=null
   if(selectedGuide&&!scene.meta?.marks.includes(selectedGuide)){selectedGuide=null;lastTape=null}
   hoverFace=null;hoverPoint=null
   const state=visible(scene)
   if(selectedSurface&&!state.meta?.marks.includes(selectedSurface))selectedSurface=null
   if(pendingSurface&&pendingSurface.level!==activeStorey(scene).id)pendingSurface=null
   const index=keys.length>8?indiceElementi(state,true):null
   keys=keys.filter(k=>index?index.has(k):find(state,k))
   if(partial&&(keys.length!==1||current()!==partial.id||(partial.facade?v.plan:!v.plan)))partial=null
   if(edit&&!scene.meta?.groups.some(g=>g.id===edit))edit=null
   if(!cambio)remoto?.modifica(scene)
   const pendente=scene!==saved||!!remoto?.pendente()
   if(!pendente&&draft.length<2)dirty.delete('cad');else dirty.add('cad')
   q('#cadName').textContent=scene.name
   if(!remoto)q('#cadState').textContent=scene!==saved?'Modificato':demo?'Esempio':'Locale'
   if(!cambio)versioni.modifica(scene,pendente)
   const base=scene.underlay
   const pdfBtn=actEl('pdf')
   pdfBtn.title=base?'Gestisci pianta PDF':'Importa pianta PDF'
   pdfBtn.setAttribute('aria-label',pdfBtn.title)
   pdfBtn.setAttribute('aria-pressed',String(!!state.underlay&&!base.hidden))
   actEl('undo').disabled=!history.length&&!draft.length
   actEl('redo').disabled=!future.length
   for(const k of ['snap','gridSnap','grid','cut','plan','iso','multi','wide','shadow','section'])
     qa('#studio [data-act="'+k+'"]').forEach(b=>b.setAttribute('aria-pressed',String(k==='plan'?v.plan:k==='iso'?!v.plan:k==='wide'?root.classList.contains('wide'):k==='shadow'?opts.sun!==null:k==='section'?opts.section!==null:opts[k])))
   actEl('cut').disabled=v.plan
   qa('#studio [data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===tool)))
   qa('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)))
   canvas.style.cursor=partial?'crosshair':guideOp?'move':tool==='select'?'default':['orbit','pan'].includes(tool)?'grab':tool==='move'?'move':tool==='pull'&&body(active())?'ns-resize':'crosshair'
   q('#cadInfo').hidden=tab!=='info'
   const more=q('#cadMore');more.hidden=tab==='info'
   const editGroup=scene.meta?.groups.find(g=>g.id===edit)
   const exitEdit=editGroup?'<div class="cadOptions">'+action('endEdit','Check','Fine modifica','Fine modifica')+(editGroup.component?action('updatePart','Copy','Aggiorna istanze','Aggiorna istanze'):'')+'</div>':''
   if(!more.hidden){
     const currentFloor=scene.meta?.storeys&&new Set(activeStorey(scene).ids)
     const data=currentFloor?{...scene,meta:{...scene.meta,marks:state.meta.marks,groups:scene.meta.groups.filter(g=>currentFloor.has(g.ids[0]))}}:scene
     more.innerHTML=exitEdit+side(tab,data,keys,opts)
   }
   const selected=selectedItems()
   const surfaces=selected.filter(i=>i.kind!=='path')
   for(const id of clickedSides.keys())if(!keys.includes(id))clickedSides.delete(id)
   const sides=selectedSides(surfaces)
   const g=groupOf(current())
   q('#cadProps').innerHTML=exitEdit+(keys.length>1||(g&&g.id!==edit)?'<h2>'+esc(g&&g.ids.length===keys.length?g.name:'Selezione')+'</h2><p>'+keys.length+' elementi selezionati</p><div class="cadOptions">'+(g?action('editGroup','Pencil','Modifica gruppo','Modifica gruppo'):action('group','Group','Crea gruppo','Raggruppa'))+action('duplicate','Copy','Duplica','Duplica')+action('remove','Trash2','Rimuovi','Elimina')+'</div>':properties(active(),defaults,state,tool,sides))
   if(selectedGuide)q('#cadProps').innerHTML='<h2>Guida</h2><p>Trascina la linea tratteggiata oppure scegli un comando. Serie crea più copie alla stessa distanza.</p><div class="cadOptions">'+guideCommands()+'</div>'
   if(tool==='surface'||selectedSurface){
     const measurement=pendingSurface||selectedSurface
     const values=measurement?'<p class="cadSurfaceValues">'+esc(formatoMisura(measurement))+'</p>':''
     const help=selectedSurface?(selectedSurface.source?'Misura collegata alla faccia. I valori seguono le modifiche della geometria.':'Misura fissa. Misura di nuovo la faccia per collegarla al disegno.'):pendingSurface?'Tocca un punto per posare il testo collegato alla faccia.':tools.surface[3]
     q('#cadProps').innerHTML='<h2>Area e perimetro</h2>'+values+'<p>'+help+'</p><p>Sulle pareti, l’area netta esclude i vani e il vuoto per pieno li comprende. Il perimetro segue il bordo esterno.</p>'
   }
   if(surfaces.length&&!selectedGuide&&!selectedSurface&&tool!=='surface'){
     const sample=surfaces[0].kind==='wall'?finituraLato(surfaces[0],sides):surfaces[0]
     const summary=descrizioneSKP(surfaces,scene.meta?.skp)||(surfaces.length===1?descriviFinitura(sample):'Formato, colore e posa della selezione')
     const box='<div class="cadFinish">'+action('editMaterial','SwatchBook','Proprietà materiale','Proprietà materiale')+
       '<small><i style="background:'+sample.color+'"></i>'+esc(summary)+'</small></div>'
     const fields=q('#cadProps .cadFields')
     if(fields)fields.insertAdjacentHTML('beforebegin',box)
     else q('#cadProps').insertAdjacentHTML('afterbegin',box)
     if(tab==='colors')q('#cadMore h3').insertAdjacentHTML('afterend',box)
     if(sides.wall)controlloMuro(q('#cadProps .cadFinish'),sides,changeSides)
     if(sides.wall&&keys.length===1){
       const key=facceMuro(sides,sides.wall.id)[0]
       const label=sides.wall.coatings?.[key]?.band?'Modifica divisione':'Dividi faccia'
       q('#cadProps .cadFinish').insertAdjacentHTML('beforeend',action('divideFace','Slice',label,label))
     }
   }
   if(tab==='colors')controlloMuro(q('#cadMore .cadFinish'),sides,changeSides)
   if(keys.length)q('#cadProps').insertAdjacentHTML('beforeend','<div class="cadOptions">'+
     (selected.length?action('phases','Hammer','Fasi di lavoro',selected.length===1?'Fase · '+fasi[selected[0].phase||'existing']:'Fasi'):'')+
     (selected.some(trasformabile)?toWallButton:'')+
     (selected.length>1&&selected.length===keys.length&&selected.every(editableLine)?action('makeFace','Square','Crea faccia dalle linee selezionate','Crea faccia'):'')+
     (keys.some(key=>canTransparency(find(scene,key)))?action('transparency','Transparency','Trasparenza','Trasparenza'):'')+
     (selected.some(canStyle)?action('styles','Box','Stile solidi','Stile solidi'):'')+
     (selected.length?action('hide','EyeOff','Nascondi selezione','Nascondi'):'')+'</div>')
   if(!styleBox.hidden)refreshStyles()
   else styleButtons()
   if(base)q('#cadProps').insertAdjacentHTML('beforeend',
     '<div class="cadBase"><span>Pianta PDF · pag. '+base.source.page+' · '+lengthText(base.metres)+'</span><div class="cadOptions">'+
     action('togglePDF',base.hidden?'EyeOff':'Eye',base.hidden?'Mostra pianta PDF':'Nascondi pianta PDF',base.hidden?'Mostra':'Nascondi')+
     action('pdf','PencilRuler','Gestisci scala e opacità','Calibra')+action('removePDF','Trash2','Rimuovi pianta PDF')+
     action('levelPDF','Layers','Assegna il PDF a un piano e a una categoria','Assegna PDF a Livelli')+'</div></div>')
   const offset=q('.cadRows')?.scrollTop||0
   q('#cadList').innerHTML=hiddenList(scene)+layers(state,new Set(keys))
   q('.cadRows').scrollTop=offset
   const level=scene.meta?.storeys&&activeStorey(scene)
   const floorButton=level?action('levels','Layers','Livelli · Piano attivo',esc(level.name)+' · '+lengthText(level.z)):''
   const phaseLabel=[phaseView==='compare'?'':viste[phaseView],phaseMode==='new'?'Disegna nuovo':''].filter(Boolean).join(' · ')
   const indicator=phaseLabel?action('phases','Hammer','Fasi di lavoro',phaseLabel):''
   q('#cadScenes').innerHTML=indicator+floorButton+(scene.meta?.scenes||[]).map((s,i)=>'<button data-org="scene" data-key="'+s.id+'" title="'+esc(s.name)+'">'+(i+1)+'</button>').join('')
   if(levelPanel?.open)levelPanel.refresh(scene,levelIDs(),sceneKey)
   levelButtons()
   refreshPhases()
   tips();draw()
 }
 function styleButtons(){
   for(const b of qa('[data-act=transparency],[data-act=styles]',root)){
     b.setAttribute('aria-controls','cadStyle')
     b.setAttribute('aria-expanded',String(!styleBox.hidden&&(b.dataset.act==='transparency')===transparencyPanel))
   }
 }
 function closeStyles(){
   if(styleBox.hidden)return
   styleBox.hidden=true;stylePreview=null;styleButtons();draw()
 }
 const styleKind=i=>canStyle(i)?'solid':i.kind
 function styleItems(){
   if(!transparencyPanel)return (scope.value==='all'?scene.items:selectedItems()).filter(canStyle)
   if(scope.value==='selected')return keys.map(key=>find(scene,key)).filter(canTransparency)
   const items=transparencyItems(scene)
   return scope.value==='all'?items:items.filter(i=>styleKind(i)===scope.value)
 }
 function showLevel(value,mixed=false){
   opacityInput.value=String(value)
   q('#styleAmount').textContent=mixed?'Mista':value+'%'
   opacityInput.setAttribute('aria-valuetext',mixed?'Valori diversi':value+'%')
   for(const b of qa('button',levels))b.setAttribute('aria-pressed',String(!mixed&&Number(b.dataset.transparency)===value))
 }
 function refreshStyles(){
   const all=transparencyPanel?transparencyItems(scene):scene.items.filter(canStyle)
   if(!all.length)return closeStyles()
   const ids=new Set(keys),selected=all.filter(i=>ids.has(i.id))
   const options=[]
   function option(key,label,n){if(n)options.push(new Option(label+' ('+n+')',key))}
   option('selected','Selezione',selected.length)
   option('all',transparencyPanel?'Tutti gli elementi':'Tutti i solidi',all.length)
   if(transparencyPanel){
     const names={wall:'Muri',floor:'Pavimenti',door:'Porte',window:'Finestre',solid:'Solidi e facce'}
     for(const [kind,name] of Object.entries(names))option(kind,name,all.filter(i=>styleKind(i)===kind).length)
   }
   const prior=scope.value
   scope.replaceChildren(...options)
   if(options.some(o=>o.value===prior))scope.value=prior
   styleButtons()
   const items=styleItems(),mode=i=>i.display?.mode||'materials',alpha=i=>i.display?.opacity??100
   for(const b of qa('[data-mode]',styleBox))b.setAttribute('aria-pressed',String(items.every(i=>mode(i)===b.dataset.mode)))
   const level=alpha(items[0])
   showLevel(100-level,items.some(i=>alpha(i)!==level))
 }
 function applyStyle(mode,opacity,preview=false){
   const ids=new Set(styleItems().map(i=>i.id))
   const next=transparencyPanel?withTransparency(scene,ids,100-opacity):withDisplay(scene,ids,mode,opacity)
   if(preview){stylePreview=next;draw()}
   else commit(next)
 }
 function adjustTransparency(live){
   const value=Number(opacityInput.value)
   showLevel(value)
   applyStyle(styleItems().every(i=>i.display?.mode==='xray')?'xray':'transparent',100-value,live)
 }
 scope.onchange=()=>{stylePreview=null;refreshStyles();draw()}
 opacityInput.oninput=()=>adjustTransparency(true)
 opacityInput.onchange=()=>adjustTransparency(false)
 function visibility(hide,id=null){
   const selected=new Set(keys)
   if(hide&&!selectedItems().length)return toast('Seleziona un elemento. Per nascondere porte e finestre scegli il muro.')
   const s=copy(scene)
   let count=0
   for(const i of s.items){
     if(hide&&selected.has(i.id)){i.hidden=true;count++}
     else if(!hide&&i.hidden&&(!id||id===i.id)){delete i.hidden;count++}
   }
   if(!count)return toast('Nessun elemento nascosto manualmente.')
   closeStyles()
   const empty=!visible(scene).items.length
   if(commit(s,hide?[]:keys)){
     if(empty&&!hide)reframe()
     if(hide)toast('Nascosti nel disegno. Restano nel computo.')
     else if(id&&!find(visible(s),id))toast('L’elemento appartiene anche a un tag nascosto.')
   }
 }
 function select(key,multiple=false,faceIndex=null,paintFace=null,paintBand=null){
   if(!multiple)clickedSides.clear()
   if(tool!=='paint')wallChoice={}
   if(paintBand)wallChoice.band=paintBand
   if(paintFace&&find(scene,key)?.kind==='wall')clickedSides.set(key,paintFace)
   selectedSurface=null
   remainingWalls=[]
   selectedGuide=null;lastTape=null
   if(tool==='pull'&&(key!==current()||faceIndex!==face))input.value=''
   const parent=owner(scene,key)
   if(parent&&groupOf(parent.id)?.id!==edit&&groupOf(parent.id))key=parent.id
   const g=groupOf(key),picked=!key?[]:g&&g.id!==edit?g.ids:[key]
   if(!multiple)keys=[]
   if(picked.length&&picked.every(k=>keys.includes(k)))keys=keys.filter(k=>!picked.includes(k))
   else keys=[...new Set([...keys,...picked])]
   face=keys.length===1?faceIndex:null
   if(tab!=='colors'&&tab!=='list')tab='info'
   sync()
 }
 function boxSelect(d,p){
   if(!d.additive)clickedSides.clear()
   wallChoice={}
   selectedSurface=null
   remainingWalls=[]
   selectedGuide=null;lastTape=null
   const hit=boxKeys(visible(scene),cam,d.p,p,opts)
   const result=new Set(d.additive?keys:[])
   for(const id of hit){
     const g=groupOf(id)
     for(const k of g&&g.id!==edit?g.ids:[id])result.add(k)
   }
   keys=[...result];face=null;sync()
 }
 function copySelection(origin){
   const items=requireItems()
   clipboard=capture(scene,items,sceneKey,origin)
   guideClip=null
   if(!origin){
     done()
     toast(items.length===1?'Elemento copiato. Usa Incolla o Ctrl+V.':items.length+' elementi copiati. Usa Incolla o Ctrl+V.')
   }
 }
 function beginPaste(){
   if(!clipboard)fail('Seleziona un elemento e premi Copia prima di incollare.')
   const next=prepare(scene,clipboard,sceneKey,edit)
   chooseTool('paste');batch=next
 }
 function gripAt(p,e){
   const state=visible(scene)
   const hit=targetAt(p,cam,state,{...opts,only:keys})
   if(hit&&(opts.snap&&!e.altKey||hit.hint==='Faccia'))return hit
   if(!hit)return null
   return {...cam.ground(p,hit.z),z:hit.z,id:hit.id,hint:'Presa'}
 }
 function destination(origin,p,e,pasting){
   const use=opts.snap&&!e.altKey
   const target=use?withGuides(p,targetAt(p,cam,visible(scene),{...opts,exclude:pasting?[]:keys})):null
   const alongAxis=!pasting&&(lock||opts.ortho||e.shiftKey)
   const walls=(pasting?clipboard.items:selectedItems()).some(i=>i.kind==='wall')
   if(walls&&lock==='Z'&&!pasting)fail('I muri restano sul piano di base. Sblocca Z.')
   let dest=target
   if(alongAxis){
     dest=lineCursor(p,cam,origin,{snap:use,ortho:true,gridSnap:!!gridStep(e),step:opts.step},axes,lock,target)
   }else if(!target){
     const pos=cam.ground(p,origin.z),step=gridStep(e)
     const round=(n,b)=>b+gridValue(n-b,step)
     dest={x:round(pos.x,origin.x),y:round(pos.y,origin.y),z:origin.z}
   }
   const delta=deltaTo(origin,dest,cam.plan,walls)
   marker={x:origin.x+delta.x,y:origin.y+delta.y,z:origin.z+delta.z,id:target?.id}
   const hint=dest.hint?dest.hint+' · ':''
   reading=hint+(walls?'Base · ':'')+'X '+formatLength(delta.x)+'  Y '+formatLength(delta.y)+(cam.plan||walls?'':'  Z '+formatLength(delta.z))+' '+unit()
   return pasting?translated(batch,delta):transformed(delta)
 }
 function updatePlacement(p,e,apply=false){
   marker=null;ghost=null;reading=''
   try{
     if(guideOp){
       const {distance,hit}=guideTravel(p,cam,visible(scene),guideOp,opts.snap&&!e.altKey,{...opts,gridSnap:!!gridStep(e)})
       return placeGuide(distance,apply,hit)
     }
     if(parallel){
       const view=[cam.w,cam.h,cam.az,cam.el,cam.unit,v.dx,v.dy,v.center.x,v.center.y,v.center.z].join()
       if(view!==parallel.view){
         parallel.place=prepareParallel(parallel.source,cam)
         parallel.view=view
       }
       const {item,hint}=parallel.place(p,lastDistance)
       reading=hint+' · '+lengthText(lastDistance)
       if(apply){
         if(add([item],item.id))done()
       }else{
         const next={...scene,items:[...scene.items,item]},issue=check(next)
         if(issue)fail(issue)
         ghost=next
       }
       return
     }
     if(tool==='grip'){
       marker=gripAt(p,e)
       if(!marker){if(apply)toast('Indica un punto sull’elemento selezionato.');return}
       reading='Presa · '+marker.hint
       if(apply){copySelection(marker);beginPaste()}
       return
     }
     const next=destination(batch?.origin||moving,p,e,!!batch)
     if(apply){
       if(commit(next,batch?.ids||keys))done()
     }else{
       const issue=check(next)
       if(issue)fail(issue)
       ghost=next
     }
   }catch(error){reading=error.message;if(apply)toast(reading)}
   finally{draw()}
 }
 function commit(next,key=keys,preserve=false){
   if(!preserve)next=nuoviElementi(scene,next,phaseMode)
   next=syncStoreys(next)
   const issue=check(next)
   if(issue){toast(issue);draw();return false}
   const before=next
   next=aggiornaQuote(next)
   if(next!==before){
     const problem=check(next)
     if(problem){toast(problem);draw();return false}
     if(before.meta.marks.length>next.meta.marks.length)
       toast('Rimosse le misure rimaste senza riferimento. Ctrl+Z ripristina anche gli elementi.')
   }
   if(!sameScene(scene,next)){
     const old=new Set(scene.items.map(i=>i.id))
     if(next.items.some(i=>!old.has(i.id)&&!inVista(i,phaseView)))phaseView='compare'
     partial=null
     history.push(scene);if(history.length>60)history.shift()
     scene=next;future=[]
   }
   remainingWalls=[]
   keys=Array.isArray(key)?key:key?[key]:[]
   input.value='';sync()
   return true
 }
 function change(key,fn){
   const s=copy(scene),i=find(s,key)
   if(!i)return false
   fn(i,s);return commit(s,key)
 }
 function replace(next,{modified=false,plan=false}={}){
   const msg=check(next);if(msg){toast(msg);return false}
   const refreshed=aggiornaQuote(next)
   if(refreshed!==next){
     const problem=check(refreshed)
     if(problem){toast(problem);return false}
     if(refreshed.meta.marks.length!==next.meta.marks.length)toast('Alcune misure erano prive di riferimento. Verifica le quote del disegno.')
     next=refreshed
     modified=true
   }
   clickedSides.clear();wallChoice={}
   cancel();history=[];future=[];keys=[];remainingWalls=[];face=null;edit=null;demo=false;axes=null;tab='info'
   phaseMode='existing';phaseView='compare'
   nomeJSON=''
   sceneKey={};scene=next;if(!remoto)saved=modified?null:scene;v.plan=plan;v.az=.59;v.el=.55;opts.cut=true;opts.section=null;opts.multi=false
   tool=plan?'room':'select';setMenu('Disegna');reframe();sync()
 }
 function chooseTool(k){
   if(tracing()&&!finish())return
   if(k==='paint'&&tool!=='paint'&&tab!=='colors')wallChoice={}
   if(k==='move'&&selectedSurface)return moveSurface()
   if(k==='move'&&selectedGuide)return startGuide('move',selectedGuide)
   const savedSelection=openingSelection.length?openingSelection:
     keys.length>1&&selectedItems().some(trasformabile)?keys.slice():[]
   cancel()
   remainingWalls=[]
   if(['door','window'].includes(k))openingSelection=savedSelection
   if(k==='select'&&savedSelection.length)keys=savedSelection
   if(!['pull','move','select','rotate','scale','paint','grip'].includes(k)){keys=[];face=null}
   tool=k
   if(['pull','orbit','opening','relief'].includes(k)&&v.plan){v.plan=false;reframe()}
   if(k==='pull'||k==='opening'||k==='relief'){opts.cut=false;opts.section=null}
   if(k==='pull'&&!body(active())&&active()?.kind!=='wall')keys=[]
   if(['door','window'].includes(k)&&!v.plan){v.plan=true;reframe()}
   if(k==='paint'){tab='colors';root.classList.remove('noSide','wide')}
   else if(k!=='select')tab='info'
   if(k!=='select')opts.multi=false
   sync()
   if(['tape','measure','dim','guide'].includes(k)&&window.innerWidth<=800&&window.innerHeight<=740)
     q('#studio .cadStatus').scrollIntoView({block:'nearest'})
 }
 function remove(ids){
   const s=copy(scene),removed=new Set(ids)
   s.items=s.items.filter(i=>!removed.has(i.id))
   for(const i of s.items)if(i.openings)i.openings=i.openings.filter(o=>!removed.has(o.id))
   commit(cleanup(s),null)
 }
 function prop(el){
   const key=el.dataset.prop
   if(['doorType','frameColor','frameFinish','paneTone'].includes(key)){
     const set=o=>{
       if(key==='doorType'){
         if(!el.value||porte.has(el.value))tipoPorta(o,el.value)
       }else if(key==='frameColor')o.frameColor=el.value
       else if(key==='paneTone'){
         if(el.value==='frosted')o.paneTone=el.value
         else delete o.paneTone
       }else if(el.value){
         o.frameFinish=el.value;o.frameColor=finishes[el.value][1]
       }else{delete o.frameFinish;delete o.frameColor}
     }
     if(open(active())){if(!change(current(),set))sync()}
     else if(!active()&&['door','window'].includes(tool)){set(defaults[tool]);sync()}
     return
   }
   if(el.dataset.prop==='windowType'){
     const key=el.value,model=finestre.get(key)
     if(key&&!model)return sync()
     const setModel=o=>{
       if(model){
         o.windowType=key
         o.depth=model.d
         if(vasistas(o))delete o.hinge
       }else{
         delete o.windowType
         delete o.depth;delete o.frameFinish;delete o.frameColor;delete o.paneTone
       }
     }
     if(active()?.kind==='window'){
       if(!change(current(),setModel))sync()
     }else if(!active()&&tool==='window'){
       setModel(defaults.window)
       sync()
     }
     return
   }
   if(el.dataset.prop==='glazing'){
     if(!['solid','clear','frosted'].includes(el.value))return sync()
     const setLeaf=door=>{
       if(el.value==='solid')delete door.glazing
       else door.glazing=el.value
     }
     if(active()?.kind==='door'){
       if(!change(current(),setLeaf))sync()
     }else if(!active()&&tool==='door'){
       setLeaf(defaults.door)
       sync()
     }
     return
   }
   const k=el.dataset.prop,n=k==='sides'?dec(el.value):parseLength(el.value)
   if(!el.value.trim()||!number(n,['z','distance'].includes(k)?-100:k==='sill'?0:.001,400)){toast(k==='sides'?'Indica il numero di lati.':'Controlla la misura. Puoi usare m, cm o mm.');sync();return}
   if(active()){
     if(wallMeasure()?.key===k){
       try{if(!change(current(),i=>resizeWall(i,face,n)))sync()}
       catch(error){toast(error.message);sync()}
       return
     }
     if(!change(current(),i=>{
       if(k==='length')i.b=point(along(i,n))
       else if(k==='sizeX'||k==='sizeY'){
         const axis=k==='sizeX'?'x':'y',anchor=Math.min(...i.points.map(p=>p[axis])),scale=n/extent(i,axis)
         for(const p of i.points)p[axis]=clean(anchor+(p[axis]-anchor)*scale)
       }else i[k]=n
     }))sync()
     return
   }
   if(['L','P','H','S'].includes(k)){
     const r=classic(scene)
     if(!r)return
     r[k]=n
     try{
       if(!validRoom(r))throw Error('La nuova misura non è compatibile con la stanza o con i suoi vani.')
       if(commit(updateRoom(scene,r),null))reframe()
     }catch(e){toast(e.message);sync()}
     return
   }
   const d=['door','window'].includes(tool)?defaults[tool]:defaults
   const range={h:[.1,20],t:[.04,.8],w:[.1,20],sill:[0,20],depth:[.001,20],solidHeight:[.02,20],sides:[3,60],distance:[-100,100]}[k]
   if(!range||!number(n,...range)||(k==='sides'&&!Number.isInteger(n))){toast('Misura fuori intervallo.');sync();return}
   d[k]=n;el.value=k==='sides'?String(n):formatLength(n);draw()
 }
 function add(items,key=null,base=scene){
   const s={...base,items:[...base.items,...items]}
   if(edit){
     s.meta=copy(scene.meta)
     s.meta.groups.find(g=>g.id===edit).ids.push(...items.map(i=>i.id))
   }
   return commit(s,key)
 }
 function addWall(a,p){
   const closing=chain.length>=2&&dist(chain[0].from,p)<1e-6
   const axis=wallAxisPoints(a,p,defaults.t,wallSide)
   const wall=makeWall(axis.a,axis.b,defaults.h,defaults.t)
   // Il riferimento resta sul bordo tracciato. Il raccordo riguarda solo
   // la catena corrente e fa parte dello stesso passo di Annulla.
   const state=chain.length?copy(scene):scene
   const last=chain.length&&find(state,chain.at(-1).id)
   if(last)joinWallAxes(last,wall,a)
   if(closing){
     const first=find(state,chain[0].id)
     if(first)joinWallAxes(wall,first,p)
   }
   if(!add([wall],null,state))return false
   if(closing){chain=[];draft=[]}
   else{chain.push({id:wall.id,from:a});draft=[p]}
   return true
 }
 function done(){
   cancel();tool='select';face=null;sync()
 }
 function mergeFace(match){
   const saved=match.ids.length||match.created?.some(c=>c.source)?commit(replaceContour(scene,match),match.face.id):
     add([...match.rest.map(r=>r.item),...match.created.map(c=>c.item)],match.face.id)
   if(!saved)return false
   done()
   toast('Faccia creata · '+info(match.face))
   return true
 }
 function finish(close=false){
   if(['solid','line','free'].includes(tool)&&draft.length>1){
     let pts=draft.map(sourcePoint)
     let i
     if(close&&tool==='line'){
       try{i=closedLine(pts)}
       catch(e){
         if(pts.length>=512){toast('Termina la linea prima di aggiungere altri punti.');return false}
         i=path([...pts,pts[0]])
         toast(e.message+' Contorno conservato come linea.')
       }
     }else{
       if(close&&pts.length>60)pts=Array.from({length:60},(_,j)=>pts[Math.floor(j*pts.length/60)])
       i=tool==='solid'||close?surface(pts,tool==='solid'?defaults.solidHeight:0):path(pts)
     }
     if(!add([i],i.id))return false
     if(close&&tool==='line'&&i.kind!=='path')toast('Faccia creata · '+info(i))
   }
   done();return true
 }
 function pointAt(raw,click=false){
   const p=sourcePoint(raw),a=draft.at(-1)
   reference=null
   if(!a){draft=[p];keys=[];ruler=null;cursor=null;sync();return}
   const length=tool==='line'||tool==='tape'?distance3:dist
   if(['line','solid','free'].includes(tool)&&draft.length>=3&&length(draft[0],p)*cam.unit<10&&
      (tool!=='line'||length(draft[0],p)<1e-6))return finish(true)
   if(length(a,p)<.005)return
   if(tool==='line'){
     const items=visible(scene).items,points=[...draft,p]
     const lines=items.filter(editableLine),faces=items.filter(i=>flatFace(i)&&(groupOf(i.id)?.id??null)===edit)
     const gap=click?Math.min(.05,6/cam.unit):0
     const match=strokeContour(lines,points,faces,gap)||(!faces.length&&joinedContour(lines,points))
     if(match)return mergeFace(match)
   }
   if(tool==='room'){
     if(Math.min(Math.abs(a.x-p.x),Math.abs(a.y-p.y))<.2)return toast('Ogni lato della stanza deve misurare almeno 20 cm.')
     const wasEmpty=visible(scene).items.length===0
     if(!add(makeRoom(a,p,defaults.h,defaults.t)))return
     done();if(wasEmpty)reframe();return
   }else if(tool==='wall'){
     if(!addWall(a,p))return
   }else if(['solid','line','free'].includes(tool)){
     if(draft.length>=(tool==='solid'?60:512))return toast('Chiudi la traccia prima di aggiungere altri vertici.')
     draft.push(p)
   }else if(tool==='measure'){ruler=[a,p];draft=[]}
   else if(tool==='tape')return finishTape(a,p)
   else if(tool==='axes'){axes={x:a.x,y:a.y,angle:Math.atan2(p.y-a.y,p.x-a.x)};done();return}
   else if(['angle','arc','rotated'].includes(tool)&&draft.length===1)draft.push(p)
   else if(['dim','guide','angle'].includes(tool)){
     const s=copy(scene)
     meta(s).marks.push(tool==='guide'?{id:id(),type:tool,points:[...draft,p],offset:defaults.distance}:creaQuota(tool,[...draft,p]))
     if(commit(s,null))draft=[]
   }else{
     let i
     if(tool==='arc')i=path(arc(draft[0],a,p))
     if(tool==='circle'||tool==='poly')i=surface(circle(a,p,tool==='poly'?defaults.sides:48))
     if(tool==='rect')i=surface(rectify(a,p))
     if(tool==='rotated')i=surface(rectify(draft[0],a,p))
     if(i&&add([i],i.id))done()
     return
   }
   cursor=null;input.value='';sync()
 }

 function transformed(spec){
   const s=copy(scene),items=selectedItems(s)
   if(!items.length)fail('Scegli un elemento oppure un gruppo.')
   transform(items,spec)
   const selected=new Set(keys)
   for(const g of s.meta?.groups||[])if(g.ids.every(k=>selected.has(k))){
     g.angle+=spec.angle||0;g.scale*=spec.scale||1
   }
   return s
 }
 function extrusion(i,fi,d){
   if(i.kind==='wall')return resizeWall(i,fi,d)
   if(i.kind==='solid'&&(!i.h||fi===1||fi==null)){
     i.h=d;return
   }
   if(!body(i)||fi==null&&i.kind!=='face')fail('Seleziona la faccia da spingere.')
   const next=i.kind==='face'?extrudePlane(i,d):push(i,fi,d)
   for(const k of Object.keys(i))delete i[k]
   Object.assign(i,next)
 }
 function precise(){
   if(partial?.facade){
     const z=parseLength(input.value)
     if(!number(z,.001,active().h-.001))return toast('Scrivi una quota compresa tra la base e la sommità del muro.')
     return editDivision(partial.side,[{x:0,z},{x:partial.length,z}])
   }
   if(partial)return acceptPoint(parseLength(input.value))
   const values=splitValues(input.value)
   const measurements=values.map(t=>scalarInput()?dec(t):parseLength(t))
   if(values.length>3||measurements.some(n=>!Number.isFinite(n)))return toast(scalarInput()?'Usa un numero senza unità.':'Scrivi la misura, per esempio 25cm, 250mm o 0,25m.')
   const [x,y,z]=measurements
   const a=draft.at(-1),i=active()
   if(selectedGuide&&lock&&!guideOp)startGuide('move',selectedGuide)
   if(guideOp){
     if(guideOp.axis&&!guideOp.step&&values.length===1&&number(Math.abs(x),.00001,300)){
       guideOp.fixed=null
       return placeGuide(x<0?x:x*(guideOp.sign||1),true)
     }
     if(values.length!==1||!number(x,.00001,300))return toast('Scrivi una distanza positiva.')
     if(guideOp.step){
       seriesStep=guideOp.step=x;input.value='';reading='';ghost=null;tips();draw();return
     }
     if(!guideOp.sign){guideOp.fixed=x;input.value='';tips();toast('Ora indica il lato della guida.');return}
     return placeGuide(x*guideOp.sign,true)
   }
   if(lastTape||tool==='measure'&&ruler&&!a){
     if(values.length!==1||x<=0)return toast('Scrivi una lunghezza positiva.')
     const [from,to]=lastTape||ruler
     if(lastTape)return finishTape(from,along3(from,to,x),selectedGuide)
     const end=point(along({a:from,b:to},x))
     ruler=[from,end];input.value='';sync();return
   }
   if(parallel){
     if(values.length!==1||!number(x,.00001,200))return toast('Scrivi una sola distanza positiva.')
     lastDistance=x;input.value='';reading='';ghost=null;tips();draw();return
   }
   if(tool==='paste'||tool==='grip')return toast('Indica il punto sul disegno.')
   if(moving){moving=null;marker=null;ghost=null;reading='';tips();draw()}
   if(tool==='room'||tool==='rect'){
     if(!(x>0&&y>0)||values.length!==2)return toast('Scrivi larghezza × profondità, per esempio 4,20m × 350cm.')
     const start=a||{x:0,y:0}
     if(!a)draft=[start]
     pointAt({x:start.x+(cursor&&cursor.x<start.x?-x:x),y:start.y+(cursor&&cursor.y<start.y?-y:y)})
     return
   }
   if(a){
     if(tool==='tape'&&lock&&values.length===1&&x<0){
       const d=axisVector(x)
       return pointAt({x:a.x+d.x,y:a.y+d.y,z:a.z+(d.z||0)})
     }
     if(x<=0||values.length>1)return toast('Indica la lunghezza positiva del segmento.')
     if(tool==='rotated'&&draft.length===2){
       const u=(a.x-draft[0].x)/dist(a,draft[0]),w=(a.y-draft[0].y)/dist(a,draft[0])
       pointAt({x:a.x-w*x,y:a.y+u*x});return
     }
     if(tool==='line'||tool==='tape'){
       const d=cursor?distance3(a,cursor):0
       const dir=lock||d<1e-6?axisVector(1):{x:(cursor.x-a.x)/d,y:(cursor.y-a.y)/d,z:((cursor.z??0)-a.z)/d}
       const sign=lock&&cursor&&(cursor.x-a.x)*dir.x+(cursor.y-a.y)*dir.y+((cursor.z??0)-a.z)*(dir.z||0)<-1e-6?-1:1
       pointAt({x:a.x+x*sign*dir.x,y:a.y+x*sign*dir.y,z:a.z+x*sign*(dir.z||0)});return
     }
     const direction=axisVector(1)
     const end=cursor&&dist(a,cursor)>.001?cursor:{x:a.x+direction.x,y:a.y+direction.y}
     pointAt(along({a,b:end},x));return
   }
   if(!i)return toast('Scegli un elemento oppure indica il primo punto sul disegno.')
   if(tool==='move'){
     if(open(i)&&values.length>1)return toast('Indica lo spostamento lungo il muro.')
     if(open(i))change(i.id,o=>{o.at=clean(o.at+x)})
     else commit(transformed(lock&&values.length===1?axisVector(x):{x,y:y||0,z:z||0}))
   }else if(values.length!==1)toast('Inserisci un solo valore.')
   else if(tool==='scale'||tool==='rotate'){
     if(tool==='scale'&&!number(x,.001,100))fail('Fattore di scala compreso fra 0,001 e 100.')
     commit(transformed(tool==='rotate'?{angle:x*Math.PI/180}:{scale:x}))
   }else if(tool==='pull'){
     if(keys.length!==1||groupOf(i.id)&&groupOf(i.id).id!==edit)fail('Apri il gruppo con la matita, poi scegli la faccia.')
     if(drag?.k==='pull'){drag=null;ghost=null;reading='';tips();draw()}
     if(change(i.id,o=>extrusion(o,face,x))&&i.kind!=='wall')face=null
   }else if(keys.length===1&&x>0&&!['mesh','path','face'].includes(i.kind))change(i.id,o=>{
     if(o.kind==='wall')o.b=along(o,x)
     else if(open(o))o.at=x
     else o.h=x
   })
   else toast('Seleziona il comando con cui vuoi applicare la misura.')
 }
 function convertWalls(ids,request=null){
   if(request){
     request.targetId=ids[0]
     if(openingSelection.includes(request.targetId))ids=openingSelection
   }
   return pannelloMuri({scene,keys:ids,request,defaults,side:wallSide,field,val,askForm,apply:({next,selection,report})=>{
     if(!commit(next,selection,true))return false
     remainingWalls=report?.remaining||[]
     if(ids.length>1)opts.cut=false
     done()
     const created=report?.created??(request?0:selection.length)
     const msg=created===1?'1 muro creato':created+' muri creati'
     toast([created?msg:'',request?(request.kind==='door'?'Porta inserita':'Finestra inserita'):'',
       remainingWalls.length?remainingWalls.length+' da verificare':''].filter(Boolean).join(' · '))
     return true
   }})
 }
 function fitOpening(key,kind,model={}){
   const w=owner(scene,key),o=find(scene,key)
   if(w?.kind!=='wall'||!open(o))return toast('Seleziona un vano sul muro.')
   const next=copy(scene),target=find(next,w.id)
   const door=kind==='door',extend=door&&o.sill>0
   const updated={...model,id:key,kind,at:o.at,w:o.w,h:extend?o.h+o.sill:o.h,sill:door?0:o.sill}
   target.openings[target.openings.findIndex(n=>n.id===key)]=updated
   const insert=()=>{
     if(!commit(next,key))return false
     tab='info';done()
     toast(kind==='void'?'Foro vuoto. Le misure del vano sono invariate.':(door?'Porta':'Finestra')+' adattata al vano · '+formatLength(updated.w)+' × '+lengthText(updated.h))
     return true
   }
   if(extend)return modal('Porta fino a terra','<p>Il vano inizia a '+lengthText(o.sill)+' da terra. Estendendolo fino al pavimento, la porta sarà alta '+lengthText(updated.h)+'. Il bordo superiore resta fermo.</p>','Estendi e inserisci',insert)
   insert()
 }
 function place(p,key,e){
   if(find(scene,key)?.kind==='void')return fitOpening(key,tool,defaults[tool])
   const pos=cam.ground(p)
   let w=owner(scene,key)
   if(w?.kind!=='wall'){
     // Un asse tracciato sopra un muro esistente non deve duplicarlo.
     const clicked=w,native=owner(scene,pick(p.x,p.y))
     let best=14
     if(native?.kind==='wall'){w=native;best=0}
     for(const wall of visible(scene).items.filter(i=>i.kind==='wall')){
       const a=projectWall(wall,pos),delta=dist(p,cam.project(a.x,a.y))
       if(delta<best){best=delta;w=wall}
     }
     if(best>0&&!(w?.kind==='wall'&&contienePunto(w,pos))){
       // Se la traccia è rimasta sopra un solido, apri prima la parete
       // di spessore reale. Una base larga scartata lascia spazio alla linea.
       const targets=[...new Set([native,clicked].filter(trasformabile))]
       for(const [index,target] of targets.entries()){
         const fallback=index+1<targets.length||w?.kind==='wall'
         const proposed=convertWalls([target.id],{kind:tool,pos,step:gridStep(e),fallback})
         if(proposed)return proposed
       }
     }
   }
   if(w?.kind!=='wall')return toast('Tocca il tratto di muro su cui inserire l’apertura.')
   if(vanoSotto(w,defaults[tool])||openingSelection.includes(w.id))
     return convertWalls([w.id],{kind:tool,pos,step:gridStep(e),architrave:w})
   const o={id:id(),kind:tool,...defaults[tool]}
   o.at=openingCenter(w,gridValue(projectWall(w,pos).at,gridStep(e)),o.w)
   const next=copy(scene)
   find(next,w.id).openings.push(o)
   if(commit(next,o.id))done()
 }
 function reliefAt(p,key,previewOnly,step){
   const item=find(scene,corner?.key||key)
   if(!body(item))fail('Scegli una faccia di un solido. Per una parete usa Foro muro.')
   if(groupOf(item.id)&&groupOf(item.id).id!==edit)fail('Apri prima il gruppo con la matita in Struttura.')
   const index=corner?.index??pick.face(p.x,p.y)
   const plane=pianoFaccia(item,index,cam),raw=plane.local(p)
   const round=n=>gridValue(n,step)
   const b={x:round(raw.x),y:round(raw.y)}
   if(!corner){corner={index,key:item.id,a:b};faceRect=[plane.world(b)];tips();draw();return}
   const {a}=corner
   const w=clean(Math.abs(a.x-b.x)),h=clean(Math.abs(a.y-b.y))
   faceRect=rectify(a,b).map(plane.world)
   reading=formatLength(w)+' × '+lengthText(h)
   draw()
   if(previewOnly)return
   if(!w||!h)fail('Indica due angoli opposti.')
   askForm('Disegna sulla faccia',
    '<label>Operazione<select id="reliefMode"><option value="cut">Scavo</option><option value="add">Rilievo</option></select></label>'+
    '<label>Profilo<select id="reliefForm"><option>Rettangolo</option><option>Cerchio inscritto</option></select></label>'+
    '<div class="measure">'+field('reliefW','Larghezza',w)+field('reliefH','Altezza',h)+field('reliefD','Profondità',.1)+'</div>',()=>{
     const end={x:a.x+Math.sign(b.x-a.x)*val('reliefW',.001),y:a.y+Math.sign(b.y-a.y)*val('reliefH',.001)}
     const d=val('reliefD',.001)*(q('#reliefMode').value==='cut'?-1:1)
     const result=plane.estrudi(a,end,d,q('#reliefForm').selectedIndex===1)
     const s={...scene,items:scene.items.map(i=>i===item?result:i)}
     const error=check(s);if(error)fail(error)
     commit(s,result.id);done()
   },'Applica').addEventListener('close',()=>{corner=null;faceRect=null;reading='';sync()},{once:true})
 }
 function openingAt(p,k,e,previewOnly=false){
   if(tool==='relief')return reliefAt(p,k,previewOnly,gridStep(e))
   const w=owner(scene,corner?.key||k)
   if(w?.kind!=='wall')fail('Scegli la superficie di una parete.')
   const at=wallPoint(cam,w,p,gridStep(e))
   if(!corner){corner={...at,key:w.id};tips();return}
   const x0=Math.min(corner.at,at.at),x1=Math.max(corner.at,at.at)
   const z0=Math.min(corner.z,at.z),z1=Math.max(corner.z,at.z)
   faceRect=[at.pos(x0,z0),at.pos(x1,z0),at.pos(x1,z1),at.pos(x0,z1)]
   reading=formatLength(x1-x0)+' × '+lengthText(z1-z0)
   draw()
   if(previewOnly)return
   if(x1-x0<.1||z1-z0<.1)fail('Disegna una luce più ampia sulla parete.')
   const form=askForm('Apri il vano','<label>Tipo<select id="holeType"><option value="void">Foro vuoto</option><option value="door">Porta</option><option value="window">Finestra</option></select></label><div class="measure">'+field('holeW','Larghezza',clean(x1-x0))+field('holeH','Altezza',clean(z1-z0))+field('holeS','Quota da terra',clean(z0))+field('holeX','Centro da inizio',clean((x0+x1)/2))+'</div><p>Puoi inserire o togliere l’infisso in seguito dalle proprietà del vano.</p>',()=>{
     const kind=q('#holeType').value
     const o={id:id(),kind,w:val('holeW',.1),h:val('holeH',.1),sill:kind==='door'?0:val('holeS',0),at:val('holeX',0)}
     const next=copy(scene)
     find(next,w.id).openings.push(o)
     const issue=check(next);if(issue)fail(issue)
     commit(next,o.id);done()
   },'Apri nel muro')
   const sill=q('#holeS')
   let quota=sill.value
   q('#holeType').onchange=e=>{
     if(!sill.disabled)quota=sill.value
     sill.disabled=e.target.value==='door'
     sill.value=sill.disabled?'0':quota
   }
   form.addEventListener('close',()=>{corner=null;faceRect=null;reading='';sync()},{once:true})
 }
 function insertAt(p){
   if(!placeable)return
   const s=copy(scene),items=fresh(placeable.items),c=center(items)
   transform(items,{x:p.x-c.x,y:p.y-c.y})
   s.items.push(...items)
   const g=group(s,items.map(i=>i.id),placeable.name,placeable.component||null)
   if(commit(s,g.ids)){done();tab='info';reframe();sync()}
 }
 function paintKeys(ids,value=opts,panels,sides=selectedSides()){
   const s=copy(scene)
   if(value.finish)unisciPannelli(s,panels||pannelliFinitura(s,ids))
   const targets=s.items.filter(i=>ids.includes(i.id)&&(!value.finish||i.kind!=='path'))
   if(!targets.length)fail('Seleziona gli elementi da rivestire.')
   const color=value.color||finishes[value.material][1]
   for(const i of targets){
     if(i.kind==='wall'){
       rivestiMuro(i,sides,{color,material:value.material,finish:value.finish})
       continue
     }
     i.color=color
     if(value.material){
       if(i.material!==value.material)delete i.finish
       i.material=value.material
     }
     if(value.finish)i.finish={...value.finish}
   }
   const saved=commit(s,ids.filter(id=>s.items.some(i=>i.id===id)))
   if(saved&&sides.wall)changeSides(sides)
   return saved
 }
 function editMaterial(sample){
   const items=selectedItems().filter(i=>i.kind!=='path')
   const ids=items.map(i=>i.id)
   if(!sample&&!ids.length)return toast('Seleziona prima una superficie.')
   const panels=pannelliFinitura(scene,ids)
   const first=panels.find(p=>p.ids.includes(ids[0]))
   const sides=selectedSides(items)
   const seed=sample?opts:first?{material:first.key,color:first.color}:items[0].kind==='wall'?finituraLato(items[0],sides):items[0]
   const count=ids.length-panels.reduce((n,p)=>n+p.ids.length-1,0)
   const msg=count>1?'La stessa finitura verrà applicata a '+count+' superfici.':'La modifica riguarda solo la superficie selezionata.'
   const hint=panels.length?' Il modulo di Libreria diventa un pannello unico. Puoi annullare con Ctrl+Z.':''
   proprietaMateriale(seed,{
     sides:sides.wall||!count?sides:null,
     descrizione:(count?msg+hint:'Tocca una superficie nel disegno per applicare la finitura con Riempi.')+
       (opts.xray?' Disattiva Raggi X per vedere il materiale.':''),
     conferma:count?'Applica alla selezione':'Usa con Riempi',
     applica:value=>{
       if(!count){Object.assign(opts,value);chooseTool('paint');changeSides(sides);return true}
       if(!paintKeys(ids,value,panels,sides))return false
       if(sample){Object.assign(opts,value);sync()}
       return true
     }
   })
 }
 const local=e=>{
   const r=canvas.getBoundingClientRect()
   return {x:e.clientX-r.left,y:e.clientY-r.top}
 }
 function zoom(mult,p){
   const old=camera(canvas.clientWidth,canvas.clientHeight,v),a=old.ground(p)
   v.unit=clamp(v.unit*mult,.15,1600)
   const b=camera(old.w,old.h,v).project(a.x,a.y)
   v.dx+=p.x-b.x;v.dy+=p.y-b.y;draw()
 }
 function axisVector(d){
   if(lock==='Z')return {x:0,y:0,z:d}
   const r=(axes?.angle||0)+(lock==='Y'?Math.PI/2:0)
   return {x:clean(d*Math.cos(r)),y:clean(d*Math.sin(r))}
 }
 function toggleAxis(axis){
   lock=axis&&axis!==lock?axis:null
   if(lock==='Z'&&v.plan){v.plan=false;reframe()}
   if(guideOp){guideOp.axis=lock;guideOp.sign=0;guideOp.plan=v.plan}
   cursor=null;marker=null;ghost=null;reading='';sync()
 }
 function withGuides(p,hit){
   if(!scene.meta?.marks.length||['Vertice','Punto medio','Intersezione','Riferimento PDF'].includes(hit?.hint))return hit
   const guide=guideTarget(p,cam,scene)
   if(!guide||guide.hint==='Guida'&&['Lato','Spigolo','Muro'].includes(hit?.hint))return hit
   return guide
 }
 function selectGuide(g){
   cancel();tool='select';keys=[];face=null;opts.multi=false;tab='info'
   selectedGuide=g;sync()
 }
 function finishTape(a,b,previous=null){
   const g=measuredGuide(a,b,guideMode==='across',true)
   const next=copy(scene),m=meta(next)
   if(previous){
     g.id=previous.id
     m.marks[scene.meta.marks.indexOf(previous)]=g
   }else m.marks.push(g)
   if(!commit(next,[]))return
   selectGuide(scene.meta.marks.find(mark=>mark.id===g.id))
   lastTape=[a,b];ruler=lastTape;draw()
 }
 function startGuide(mode,source,options={}){
   const axis=selectedGuide===source?lock:null
   selectGuide(scene.meta?.marks.includes(source)?source:null)
   lock=axis
   guideOp={mode,source,axis,plan:v.plan,angle:axes?.angle||0,...options}
   sync()
 }
 function placeGuide(distance,apply,hit=null){
   const op=guideOp
   if(Math.abs(distance)>1e-8)op.sign=Math.sign(distance)
   if(op.fixed&&op.sign)distance=op.sign*op.fixed
   const result=adjustedMarks(scene.meta?.marks||[],op,distance)
   const next={...scene,meta:{...(scene.meta||meta({})),marks:result.marks}}
   if(apply){
     if(commit(next,[]))selectGuide(result.selected)
   }else{
     op.preview=result.selected.id
     ghost=next;marker=op.fixed||op.step?null:hit
     reading=guideReading(op,distance,result.size,marker)
   }
 }
 function seriesDialog(){
   const source=selectedGuide
   const dialog=askForm('Serie di guide',field('guideStep','Passo',seriesStep)+
     field('guideCount','Numero di copie',seriesCount,true)+
     '<label class="guideRepeat"><input id="guideDynamic" type="checkbox"> Trascina a passo</label><p id="guideSummary"></p>',()=>{
     const step=val('guideStep',.00001,300)
     const count=q('#guideDynamic').checked?0:val('guideCount',1,511)
     if(!Number.isInteger(count))fail('Indica un numero intero di copie.')
     const left=512-scene.meta.marks.length
     if(!left||count>left)fail('Puoi aggiungere ancora '+left+' guide al modello.')
     seriesStep=step
     if(count)seriesCount=count
     startGuide('series',source,{step,count})
   },'Scegli lato')
   const refresh=()=>{
     const auto=q('#guideDynamic').checked
     q('#guideCount').disabled=auto
     q('#guideSummary').textContent=auto?'Trascina per decidere quante copie lasciare. Ogni copia resta a un passo dalla precedente.':'La guida originale resta al suo posto. Dopo la conferma, fai clic sul lato desiderato.'
     q('#modalAction').textContent=auto?'Inizia a trascinare':'Scegli lato'
   }
   q('#guideDynamic').onchange=refresh
   dialog.querySelector('h2').id='guideSeriesTitle'
   dialog.setAttribute('aria-labelledby','guideSeriesTitle')
   dialog.onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('input[type=text],input:not([type])')){e.preventDefault();q('#modalAction').click()}}
   dialog.addEventListener('close',()=>{
     dialog.onkeydown=null
     dialog.removeAttribute('aria-labelledby')
   },{once:true})
   refresh()
 }
 function cursorAt(p,e){
   lastPointer=p
   const a=draft.at(-1)
   if(tool==='tape'&&!cam.plan){
     const use=opts.snap&&!e.altKey,ortho=opts.ortho||e.shiftKey
     const target=use?withGuides(p,targetAt(p,cam,visible(scene),{...opts,faces:!a})):null
     const from=a&&cam.project(a.x,a.y,a.z)
     const rising=from&&!lock&&(ortho||use)&&Math.abs(p.x-from.x)<6&&Math.abs(p.y-from.y)>8
     // Sul piano la misura Orto segue le coordinate XY reali, anche con
     // una vista obliqua. In quota il gesto si legge sugli assi proiettati.
     if(lock==='Z'||rising||a?.z||target?.z){
       return lineCursor(p,cam,a,{snap:use,ortho,gridSnap:!!gridStep(e),step:opts.step},axes,lock,target)
     }
   }
   if(tool==='line'){
     const use=opts.snap&&!e.altKey,ortho=opts.ortho||e.shiftKey
     const state=visible(scene)
     if(!e.altKey&&draft.length>=3){
       const hit=draftContact(draft,p,cam,q=>lock||ortho?lineCursor(p,cam,a,{snap:true,ortho},axes,lock,q):q)
       if(hit)return {...hit,hint:'Chiudi'}
     }
     const target=!use?null:withGuides(p,cam.plan?snap(p,cam,state,null,true,false,opts.step,axes,false):
       targetAt(p,cam,state,{...opts,faces:!a}))
     if(a&&use&&e.type==='pointermove'){
       if(['Vertice','Punto medio','Intersezione','Punto guida','Riferimento PDF'].includes(target?.hint)){
         reference=vertex(target)
       }else{
         for(let j=draft.length-2;j>=0;j--){
           const r=draft[j]
           if(dist(p,cam.project(r.x,r.y,r.z))<9){reference=r;break}
         }
       }
     }
     const pos=lineCursor(p,cam,a,{snap:use,ortho,gridSnap:!!gridStep(e),step:opts.step},axes,lock,target?.hint?target:null)
     return use&&a&&!target?.hint?alignLine(p,cam,pos,draft,state,axes,reference):pos
   }
   const state=visible(scene),enabled=opts.snap&&!e.altKey&&tool!=='free',ortho=opts.ortho||e.shiftKey
   if(['wall','measure','dim','angle','tape','guide'].includes(tool)&&enabled){
     // Anche il ritorno al primo punto deve rispettare Orto e gli assi ruotati.
     const compatible=hit=>{
       if(!a||!lock&&!ortho)return true
       const dx=hit.x-a.x,dy=hit.y-a.y,r=axes?.angle||0,c=Math.cos(r),s=Math.sin(r)
       const alongX=Math.abs(dx*s-dy*c)<1e-6,alongY=Math.abs(dx*c+dy*s)<1e-6
       return lock==='X'?alongX:lock==='Y'?alongY:alongX||alongY
     }
     if(tool==='wall'&&a&&chain.length>=2){
       const first=chain[0].from
       if(dist(p,cam.project(first.x,first.y))<11&&compatible(first))return {...first,hint:'Chiudi'}
     }
     const hit=withGuides(p,wallTarget(p,cam,state,opts,['measure','dim','angle'].includes(tool)))
     if(hit&&compatible(hit))return hit
   }
   const raw=snap(p,cam,state,a,enabled,ortho,opts.step,axes,tool!=='free'&&!!gridStep(e))
   const pos=enabled&&!ortho?withGuides(p,raw):raw
   if(!a||!lock||lock==='Z')return pos
   const dir=axisVector(1),d=axisVector((pos.x-a.x)*dir.x+(pos.y-a.y)*dir.y)
   return {x:a.x+d.x,y:a.y+d.y,hint:'Asse '+lock}
 }
 function showSurface(){
   const out=q('#cadSurface',root)
   if(!out)return
   const value=pendingSurface||selectedSurface||pointedSurface
   const text=value?formatoMisura(value):'Punta una faccia'
   if(out.textContent!==text)out.textContent=text
 }
 function surfaceAt(p){
   const key=pick(p.x,p.y),fi=pick.face?.(p.x,p.y)
   if(pointedSurface&&key===hover&&fi===hoverFace)return pointedSurface
   const item=find(scene,key)
   const result=misuraFaccia(item,fi,item?.kind==='wall'?visible(scene):null)
   hover=result?key:null;hoverFace=result?fi:null
   return result
 }
 function selectSurface(mark){
   cancel();tool='select';keys=[];face=null;opts.multi=false;tab='info'
   selectedSurface=mark
   sync()
 }
 function movingSurface(mark){
   return {...mark,moving:mark.id,anchor:mark.points[0],level:activeStorey(scene).id}
 }
 function moveSurface(){
   if(!selectedSurface)return
   const transfer=movingSurface(selectedSurface)
   chooseTool('surface')
   pendingSurface=transfer
   sync()
 }
 function deleteSurface(mark){
   if(!mark)return
   const next=copy(scene)
   next.meta.marks=next.meta.marks.filter(m=>m.id!==mark.id)
   commit(next,[])
 }
 async function copySurface(){
   const measure=selectedSurface||pendingSurface||pointedSurface
   if(!measure)return
   const text=formatoMisura(measure)
   try{
     await navigator.clipboard.writeText(text)
     toast('Area e perimetro copiati negli appunti.')
   }catch{
     const box=modal('Copia testo','<p>Seleziona Copia sul dispositivo o premi Ctrl+C.</p><textarea aria-label="Misura da copiare" rows="3" readonly>'+esc(text)+'</textarea>')
     const field=q('textarea',box)
     field.focus();field.select()
   }
 }
 function placeSurface(p){
   if(!pendingSurface){
     const result=surfaceAt(p)
     if(!result)return toast('Punta una faccia del modello. Per un muro in sezione, scegli il fianco oppure disattiva Sezione.')
     const {area,perimeter,grossArea,points}=result,plane=pianoMisura(points)
     pendingSurface={area,perimeter,grossArea,plane,anchor:posizioneMisura(cam,p,plane),level:activeStorey(scene).id,
       source:{id:hover,face:hoverFace}}
     sync()
     return
   }
   const {moving,area,perimeter,grossArea,anchor,plane}=pendingSurface
   const at=posizioneMisura(cam,p,plane,anchor)
   const next=copy(scene),marks=meta(next).marks
   if(moving){
     const mark=marks.find(a=>a.type==='surface'&&a.id===moving)
     if(!mark)return done()
     mark.points=[at]
   }else{
     if(marks.length>=512)return toast('Hai raggiunto il limite di 512 annotazioni. Elimina una quota, una guida o una misura.')
     const note={id:id(),type:'surface',points:[at],area,perimeter,source:pendingSurface.source}
     if(grossArea>area)note.grossArea=grossArea
     if(next.meta.storeys)note.storey=next.meta.activeStorey
     marks.push(note)
   }
   if(!commit(next,[]))return
   if(moving)return selectSurface(scene.meta.marks.find(a=>a.id===moving))
   pendingSurface=null;hover=null;sync()
 }
 function gestureInfo(){
   const [a,b]=Array.from(fingers.values())
   return {length:Math.max(1,dist(a,b)),x:(a.x+b.x)/2,y:(a.y+b.y)/2}
 }
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=protect(e=>{
   if(!cam||fingers.size>=2)return
   if(!styleBox.hidden)closeStyles()
   if(e.button===2&&partial)return cancelPartial()
   if(e.button===2&&pendingSurface){chooseTool('surface');return}
   if(e.button===2&&(draft.length||placing())){if(tracing()||placing())escape();else{cancel();sync()}return}
   canvas.setPointerCapture(e.pointerId)
   const p=local(e)
   fingers.set(e.pointerId,p)
   if(fingers.size===2){
     if(drag?.created)draft=[]
     if(drag?.directGuide)guideOp=null
     if(drag?.k==='surfaceText')pendingSurface=null
     marker=null;gesture=gestureInfo();ghost=null;drag=null;reading='';cursor=null;tips();draw();return
   }
   if(e.button===0){
     if(partial){
       if(partial.facade){
         const w=active(),projection=suFaccia(w,partial.side,cam)
         if(pick(p.x,p.y)!==w.id||pick.face(p.x,p.y,true)!==partial.side)
           return toast('Indica un punto sul lato selezionato o premi Prospetto.')
         drag={k:'drawBand',p,second:!!partial.start}
         partial.start??=projection.local(p)
         partial.end=null;tips();draw();return
       }
       drag={k:'phaseCut',p}
       hoverCut(p,e)
       return
     }
     if(scene.meta?.marks.length&&!pendingSurface&&['surface','select','move','erase'].includes(tool)&&!opts.multi&&!e.altKey){
       const mark=trovaMisura(visible(scene),cam,p)
       if(mark){drag={k:'surfaceText',p,mark,mode:tool};return}
     }
     if(tool==='surface'){drag={k:'surface',p};return}
   }
   let key=getHit(p,e)
   const fi=pick.face?.(p.x,p.y)??null
   if(e.button===0&&placing()){
     drag={k:'drop',p};updatePlacement(p,e);return
   }
   if(e.button===0&&['select','move','erase'].includes(tool)&&!opts.multi&&!e.shiftKey){
     const g=pickGuide(p,cam,scene,e.pointerType==='touch'?10:6)
     if(g&&(g===selectedGuide||!key||find(scene,key)?.kind==='floor'||tool==='move'||e.ctrlKey||e.metaKey)){
       const mode=tool==='erase'?'delete':e.ctrlKey||e.metaKey?'copy':'move'
       const axis=g===selectedGuide?lock:null
       selectGuide(g)
       lock=axis;tips()
       drag={k:'onGuide',p,mode,source:g,directGuide:true}
       return
     }
   }
   if(tool==='move'&&!open(find(scene,key))&&opts.snap&&!e.altKey){
     const handle=targetAt(p,cam,visible(scene),{...opts,faces:false})
     if(handle)key=owner(scene,handle.id)?.id??key
   }
   const i=find(scene,key)
   hover=null;hoverFace=null;hoverPoint=null
   let k=e.button===1||e.button===2?(e.shiftKey||v.plan?'pan':'orbit'):tool
   if(k==='pull'&&(!body(i)&&!(i?.kind==='wall'&&typeof fi==='string')||groupOf(key)&&groupOf(key).id!==edit))k='badPull'
   drag={k,p,key,anchor:cursorAt(p,e),world:cam.ground(p),moved:false,dx:v.dx,dy:v.dy,az:v.az,el:v.el,fi}
   if((k==='paint'||k==='select')&&i?.kind==='wall'){
     drag.paintFace=pick.face?.(p.x,p.y,true)
     drag.paintBand=pick.band?.(p.x,p.y)
   }
   drag.box=k==='select'
   drag.additive=opts.multi||multiKey(e)
   if(k==='badPull')select(null)
   if(['move','rotate','scale','pull'].includes(k)){
     if(k==='pull'||!keys.includes(key))select(key,false,drag.fi)
     if(k!=='pull'&&keys.length)drag.pivot=center(selectedItems())
     if(k==='move'&&key&&keys.length&&!open(i)){
       if(selectedItems().length!==keys.length){drag=null;fail('Per spostare più elementi con vani scegli i muri interi.')}
       drag.origin=gripAt(p,e)||{...cam.ground(p),z:0}
       marker=drag.origin
     }
   }
   if(drawing(k))cursor=drag.anchor
   draw()
 })
 function previewMove(d,p,e,dx,dy){
   const step=gridStep(e),round=n=>gridValue(n,step)
   const world=cam.ground(p)
   if(d.k==='pull'){
     const next=copy(scene),i=find(next,d.key)
     if(!i)return
     if(i.kind==='wall'){
       const axis=wallAxis(i,d.fi),dir=screenAxis(cam,axis)
       const delta=(dx*dir.x+dy*dir.y)/dir.pixels
       const increment=axis.key==='t'?Math.min(.01,step):step
       const proposed=axis.size+delta
       const rounded=axis.size+gridValue(delta,increment)
       d.snap=opts.snap&&!e.altKey?wallSnap(i,d.fi,proposed,visible(scene).items,Math.min(.12,9/dir.pixels),rounded):null
       const value=d.snap?.value??clamp(rounded,axis.min,axis.max)
       resizeWall(i,d.fi,value)
       reading=axis.label+' '+lengthText(value)+(d.snap?' · A filo':'')
     }else{
       const height=i.kind==='solid'&&(!i.h||d.fi===1||d.fi===null)
       const plane=d.plane??=pullingPlane(i,d.fi)
       const dir=screenAxis(cam,plane.normal)
       const t=(dx*dir.x+dy*dir.y)/dir.pixels
       d.snap=null
       if(opts.snap&&!e.altKey){
         const planes=d.planes??=parallelPlanes(plane,i.id,visible(scene).items,clamp(70/cam.unit,.25,2),cam)
         const min=height ? .02-i.h : -Infinity,max=height ? 20-i.h : Infinity
         // Il puntamento usa la scena di partenza, anche quando il solido
         // in anteprima copre il riferimento durante lo spostamento.
         const probe=d.probe??=pick
         const id=probe(p.x,p.y)
         if(id&&id!==i.id){
           const fi=probe.face(p.x,p.y)
           const ref=planes.find(q=>q.far&&q.id===id&&q.fi===fi&&q.delta>=min&&q.delta<=max)
           if(ref)d.snap=d.reference=ref
         }
         d.snap??=solidSnap(planes,t,dir.pixels,min,max,d.reference)
       }
       const travel=d.snap?.delta
       if(d.snap)d.grip={x:d.p.x+dir.x*dir.pixels*travel,y:d.p.y+dir.y*dir.pixels*travel}
       if(height){
         i.h=clamp(d.snap?i.h+travel:round(i.h+t),.02,20)
         reading='Altezza '+lengthText(i.h)
       }else{
         const x=travel??round(t)
         reading='Spinta '+lengthText(x)
         if(x)extrusion(i,d.fi,x)
       }
       if(d.snap){
         reading+=' · A filo'
         if(d.snap.far&&Math.abs(plane.normal.z)>.999999)reading+=' · Z '+lengthText(d.snap.point.z)
       }
     }
     return next
   }
   if(d.k==='rotate'||d.k==='scale'){
     const c=d.pivot,a=dist(c,d.world)
     if(a<.03)fail('Inizia a trascinare lontano dal centro.')
     if(d.k==='scale'){
       const x=clamp(Math.round(dist(c,world)/a*100)/100,.01,100)
       reading='Scala × '+fmt(x);return transformed({scale:x})
     }
     const angle=Math.atan2(world.y-c.y,world.x-c.x)-Math.atan2(d.world.y-c.y,d.world.x-c.x)
     const stepAngle=e.shiftKey?15:1
     const deg=Math.round(Math.atan2(Math.sin(angle),Math.cos(angle))*180/Math.PI/stepAngle)*stepAngle
     d.angle=deg*Math.PI/180
     return transformed({angle:d.angle})
   }
   if(open(active())){
     const x=round(world.x-d.world.x),y=round(world.y-d.world.y)
     const next=copy(scene),i=find(next,current()),w=owner(next,current()),a=along(w,i.at)
     i.at=openingCenter(w,round(projectWall(w,{x:a.x+x,y:a.y+y}).at),i.w)
     reading='Centro '+lengthText(i.at);return next
   }
   return destination(d.origin,p,e,false)
 }
 canvas.onpointermove=e=>{
   if(!cam)return
   const p=local(e)
   if(fingers.has(e.pointerId))fingers.set(e.pointerId,p)
   if(gesture){
     if(fingers.size<2)return
     const g=gestureInfo()
     zoom(g.length/gesture.length,gesture)
     v.dx+=g.x-gesture.x;v.dy+=g.y-gesture.y;gesture=g;return
   }
   if(partial?.facade&&(!drag||drag.k==='drawBand')){
     if(partial.start){partial.end=bandPoint(p,e);draw()}
     return
   }
   if(partial&&!partial.facade&&(!drag||drag.k==='phaseCut'))return hoverCut(p,e)
   if(!drag){
     if(tool==='surface'){
       if(pendingSurface)surfacePointer=p
       else{pointedSurface=surfaceAt(p);showSurface()}
       draw();return
     }
     if(placing())return updatePlacement(p,e)
     if(drawing(tool)||tool==='place')cursor=cursorAt(p,e)
     if(tool==='place'&&placeable){
       const c=center(placeable.items)
       pathPreview=placeable.items.slice(0,36).map(i=>vertices(i).slice(0,36).map(a=>({x:a.x+cursor.x-c.x,y:a.y+cursor.y-c.y})))
     }
     const hit=drawing(tool)?null:getHit(p,e)
     if(tool==='pull'){
       const fi=pick.face?.(p.x,p.y)
       hoverFace=typeof fi==='string'&&(!groupOf(hit)||groupOf(hit).id===edit)?fi:null
       hoverPoint=hoverFace?p:null
       hover=hit;draw();return
     }
     if(corner&&!q('#modal').open){try{openingAt(p,null,e,true)}catch{/* la parete è di taglio */}}
     if(cursor||hover!==hit){hover=hit;draw()}
     return
   }
   const d=drag,dx=p.x-d.p.x,dy=p.y-d.p.y
   const threshold=d.k==='pull'&&typeof d.fi==='string'&&e.pointerType==='mouse'?2:4
   if(!d.moved&&Math.hypot(dx,dy)<threshold)return
   d.moved=true
   if(d.k==='surfaceText'){
     if(d.mode==='erase')return
     if(!pendingSurface)pendingSurface=movingSurface(d.mark)
     surfacePointer=p;draw();return
   }
   if(d.k==='surface'){
     if(pendingSurface){surfacePointer=p;draw()}
     return
   }
   if(d.k==='onGuide'){
     if(d.mode==='delete')return
     if(!guideOp){
       guideOp={mode:d.mode,source:d.source,axis:lock,origin:d.p,plan:v.plan,angle:axes?.angle||0}
       tips()
     }
     return updatePlacement(p,e)
   }
   if(d.k==='drop')return updatePlacement(p,e)
   if(d.box){
     d.end=p;reading=p.x>=d.p.x?'Elementi interi':'Elementi anche parziali'
   }else if(drawing(d.k)){
     if(!draft.length){draft=[sourcePoint(d.anchor)];d.created=true;keys=[];ruler=null;tips()}
     cursor=cursorAt(p,e)
     if(d.k==='free'&&draft.length<510&&dist(draft.at(-1),cursor)*cam.unit>5)draft.push(point(cursor))
   }else if((d.k==='opening'||d.k==='relief')){
     try{if(!corner)openingAt(d.p,d.key,e);openingAt(p,d.key,e,true)}catch{/* nessun muro puntato */}
   }else if(d.k==='pan'){
     v.dx=d.dx+dx;v.dy=d.dy+dy
   }else if(d.k==='orbit'){
     v.az=d.az-dx*.008;v.el=clamp(d.el+dy*.007,.115,1.52)
   }else if(d.key&&['move','rotate','scale','pull'].includes(d.k)){
     try{
       const next=previewMove(d,p,e,dx,dy)
       d.issue=check(next);ghost=d.issue?null:next
     }catch(error){d.issue=error.message;ghost=null}
     if(d.issue)reading=d.issue
   }
   draw()
 }
 function pointerEnd(e){
   if(!fingers.has(e.pointerId))return
   fingers.delete(e.pointerId)
   if(gesture){if(!fingers.size)gesture=null;return}
   if(!drag)return
   const d=drag,next=ghost,p=local(e)
   ghost=null;drag=null;marker=null;reading=''
   if(e.type!=='pointerup'){
     if(partial?.facade&&d.k==='drawBand')partial.start=partial.end=null
     if(d.created)draft=[]
     if(d.directGuide)guideOp=null
     if(d.k==='surfaceText')pendingSurface=null
     cursor=null;sync();return
   }
   if(d.k==='drawBand'){
     if(partial?.facade&&partial.start&&(d.second||dist(d.p,p)>4))
       editDivision(partial.side,[partial.start,bandPoint(p,e)])
     return
   }
   if(d.k==='phaseCut'){
     if(partial?.split)finishSplit(d.p,p,e)
     else if(partial)acceptPoint(puntoTratto(active(),cam,p,opts.snap&&!e.altKey))
     return
   }
   if(d.k==='surface')return placeSurface(p)
   if(d.k==='surfaceText'){
     if(d.mode==='erase'){if(!d.moved)deleteSurface(d.mark);return}
     if(d.moved)return placeSurface(p)
     selectSurface(d.mark)
     if(d.mode==='move')moveSurface()
     return
   }
   if(d.k==='onGuide'){
     if(d.mode==='delete'){if(!d.moved)act('guideDelete');return}
     if(d.moved&&guideOp){
       updatePlacement(p,e,true)
       if(guideOp)selectGuide(d.source)
     }
     return
   }
   if(d.k==='drop')return updatePlacement(p,e,true)
   if(d.box&&d.moved)return boxSelect(d,p)
   if(d.k==='move'&&d.origin){
     if(!d.moved){
       moving=d.origin;marker=moving;tips();draw();return
     }
     if(d.issue){tips();toast(d.issue);draw();return}
     const result=destination(d.origin,p,e,false)
     marker=null;reading='';commit(result);return
   }
   if(d.k==='free'&&d.moved){
     const close=dist(draft[0],cursorAt(p,e))*cam.unit<=12
     if(!close&&dist(draft.at(-1),cursorAt(p,e))>.001)draft.push(point(cursorAt(p,e)))
     finish(close)
   }else if(drawing(d.k))pointAt(cursorAt(p,e),!e.altKey)
   else if(d.k==='badPull')toast('Scegli una faccia libera del muro o del solido. Apri prima il gruppo, se presente.')
   else if(d.k==='window'||d.k==='door')place(p,d.key,e)
   else if((d.k==='opening'||d.k==='relief'))openingAt(p,d.key,e)
   else if(d.k==='place')insertAt(cursorAt(p,e))
   else if(d.k==='paint'&&d.key){
     if(open(find(scene,d.key)))return toast('Tocca la faccia del muro fuori dal vano.')
     select(owner(scene,d.key).id,false,d.fi,d.paintFace,d.paintBand);paintKeys(keys)
   }
   else if(d.k==='erase'&&!d.moved&&d.key){select(d.key);remove(keys)}
   else if(d.k==='select'&&!d.moved)select(d.key,multiKey(e)||opts.multi,d.fi,d.paintFace,d.paintBand)
   else if(next){if(commit(next)&&!(d.k==='pull'&&typeof d.fi==='string'))face=null}
   else if(d.issue){tips();toast(d.issue)}
   else if(d.k==='move'&&!d.key)toast('Trascina un elemento della scena.')
   draw()
 }
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=protect(pointerEnd)
 canvas.onpointerleave=()=>{if(!drag){
   if(tool==='surface'){surfacePointer=pointedSurface=null;showSurface()}
   hover=null;hoverFace=null;hoverPoint=null
   if(!draft.length)cursor=null
   if(placing()){marker=null;ghost=null;reading=''}
   draw()
 }}
 canvas.addEventListener('wheel',e=>{
   e.preventDefault();zoom(Math.exp(clamp(-e.deltaY*.0017,-.45,.45)),local(e))
 },{passive:false})

 async function leggiJSON(file){
   if(file.size>16e6)throw Error('Il modello 3D supera il limite di 16 MB.')
   const obj=JSON.parse(await file.text())
   const modified=obj?.formato==='ARTECNA-STANZA-1'&&validRoom(obj.stanza)
   if(!modified&&!['ARTECNA-MODELLO-2','ARTECNA-MODELLO-3'].includes(obj?.formato))
     throw Error('Questo file JSON non è un modello del Quaderno 3D ARTECNA.')
   const next=modified?fromRoom(obj.stanza):obj.scene
   const issue=check(next)
   if(issue)throw Error(issue)
   if(next.underlay)await pageImage(next.underlay.source)
   // I file importati possono contenere indici validi ma facce aperte o non planari.
   for(const set of [next,...(next.meta?.parts||[])]){
     for(const i of set.items)if(i.kind==='mesh'){
       const mesh=asMesh(i)
       for(const face of mesh.faces)convexParts(face.map(k=>mesh.vertices[k]))
     }
   }
   return {scene:next,modified}
 }
 async function leggiSketchUp(file,iniziale){
   const controller=new AbortController()
   const attesa=iniziale?null:modal('Apri SketchUp','<p role="status">Preparo gli oggetti sul dispositivo…</p>')
   const annulla=()=>controller.abort()
   attesa?.addEventListener('close',annulla)
   try{
     const {apriSKP}=await import('./apri-skp.js')
     const risultato=await apriSKP(file,controller.signal)
     if(!attesa||attesa.open)return risultato
   }catch(e){
     if(!controller.signal.aborted)throw e
   }finally{
     attesa?.removeEventListener('close',annulla)
     attesa?.close()
   }
 }
 async function apriModello(file,iniziale=false){
   const skp=/\.skp$/i.test(file.name)
   const risultato=skp?await leggiSketchUp(file,iniziale):await leggiJSON(file)
   if(!risultato)return
   const {scene:next,modified=false,spostato}=risultato
   const nota=skp?'Geometrie, gruppi, categorie e materiali importati. '+(spostato?'Modello ricentrato senza cambiare scala. ':'')+
     'Usa Salva con nome per creare una copia.':''
   function apri(){
     if(replace(next,{modified})===false)return false
     if(skp){
       nomeJSON=next.name.replace(/[<>:"/\\|?*]/g,'-')+'.json'
       toast('SketchUp · '+nota)
     }
   }
   if(iniziale){
     // Solo all’avvio locale si sostituisce l’esempio senza conferma.
     if(!demo||scene!==saved||gestore||remoto||apri()===false)
       throw Error('Impossibile aprire il modello 3D. Il file originale è invariato.')
     return
   }
   if(gestore)return gestore.nuovo('importa',next)
   modal('Apri modello','<p>Aprire <strong>'+esc(next.name)+'</strong> al posto del disegno attuale?'+(scene!==saved?' Le modifiche non salvate andranno perse.':'')+'</p>'+
     (nota?'<p>'+nota+'</p>':''),'Apri',apri)
 }
 async function openPDF(file){
   if(!file&&!scene.underlay){q('#cadPdfFile').click();return}
   if(draft.length>1)return toast('Completa prima il tracciamento.')
   const before=scene
   try{
     const {calibrate}=await import('./calibra-pdf.js')
     if(before!==scene||q('dialog[open]:not(#cadLevels):not(#cadPhases)'))return
     const example=demo&&scene===saved
     calibrate(file,scene.underlay,example,underlay=>{
       if(scene!==before)fail('Il disegno è cambiato. Riapri Pianta PDF.')
       if(underlay.source===scene.underlay?.source){
         for(const k of ['storey','tag','hidden'])if(k in scene.underlay)underlay[k]=scene.underlay[k]
       }
       const next=example?{name:'Progetto da pianta',items:[],underlay}:{...scene,underlay}
       if(new Blob([JSON.stringify(next)]).size>16e6-128)fail('Il modello supererebbe 16 MB. Scegli una pagina più leggera.')
       if(!commit(next,[]))return false
       cancel();face=null;edit=null;tool='select';tab='info';opts.multi=false
       v.plan=true;reframe();sync()
       toast('Scala applicata. Controlla una seconda quota con Metro.')
       return true
     })
   }catch{toast('Impossibile aprire Pianta PDF. Ricarica la pagina e riprova.')}
 }
 async function fileRead(file){
   if(!file)return
   try{
     if(file.name.toLowerCase().endsWith('.pdf'))return openPDF(file)
     if(file.name.toLowerCase().endsWith('.artecna')){choose(await leggiStanze(file));return}
     await apriModello(file)
   }catch(e){modal('File non aperto','<p>'+esc(e instanceof SyntaxError?'JSON non valido.':e.message)+'</p>')}
 }
 function snapshot(){
   const exportCanvas=document.createElement('canvas'),s=Math.min(3,3500/Math.max(cam.w,cam.h))
   exportCanvas.width=Math.round(cam.w*s);exportCanvas.height=Math.round((cam.h+40)*s)
   const context=exportCanvas.getContext('2d')
   context.scale(s,s);context.fillStyle='#fff';context.fillRect(0,0,cam.w,cam.h+40)
   context.save();context.beginPath();context.rect(0,0,cam.w,cam.h);context.clip()
   render(context,coloriFasi(visible(scene),phaseView),cam,{...opts,compare:phaseView==='compare',grid:false})
   overlays(context,cam,{draft:[],ruler,selected:null,scene:visible(scene),dims:true,showAxis:false})
   context.restore()
   context.fillStyle='#122f50';context.font='600 15px Inter, Arial'
   context.fillText('ARTECNA   /   '+drawingName()+'    ·    '+(cam.plan?'Pianta':'Vista 3D'),14,cam.h+25,cam.w-28)
   exportCanvas.toBlob(blob=>{if(blob)save(blob,'ARTECNA-modello.png')})
 }
 function undo(redo=false){
   if(partial)return cancelPartial()
   if(placing()||pendingSurface){done();return}
   if(!redo&&tool==='wall'&&chain.length&&history.length&&!find(history.at(-1),chain.at(-1).id)){
     future.push(scene);scene=history.pop();draft=[chain.pop().from]
     cursor=null;input.value='';sync();return
   }
   if(!redo&&draft.length){draft.pop();cursor=null;reference=null;sync();return}
   const pop=redo?future:history
   if(!pop.length)return
   const base=scene.underlay,floor=scene.meta?.activeStorey
   cancel();remainingWalls=[];(redo?history:future).push(scene);scene=pop.pop()
   if(base?.source!==scene.underlay?.source||base?.metres!==scene.underlay?.metres||base?.storey!==scene.underlay?.storey||floor!==scene.meta?.activeStorey)reframe()
   keys=[];edit=null;face=null;tool='select';sync()
 }
 function requireItems(){
   const items=selectedItems()
   if(!items.length||keys.length!==items.length)fail('Seleziona prima gli elementi. Per i vani scegli il muro che li contiene.')
   return items
 }
 function offsetTool(){
   const i=active()
   if(keys.length!==1||!['path','wall','floor','solid','face'].includes(i?.kind))
     fail('Seleziona una linea, un muro o un contorno poi premi Offset.')
   const extra=['wall','solid','floor'].includes(i.kind)
   const el=askForm('Offset',field('parallel','Distanza',lastDistance)+
     '<p>Digita una distanza positiva. Poi indica con un clic il lato della parallela.'+
     (i.kind==='wall'?' La distanza si misura da asse ad asse.':'')+'</p>'+
     (extra?'<button class="plain" id="advancedOffset">Opzioni avanzate</button>':''),()=>{
       const d=val('parallel',.00001,200)
       cancel();tool='parallel';lastDistance=d;parallel={source:i};face=null;sync()
       if(window.innerWidth<=800)canvas.scrollIntoView({block:'nearest'})
     },'Scegli il lato')
   q('#parallel').onkeydown=event=>{
     if(event.key==='Enter'){event.preventDefault();q('#modalAction').click()}
   }
   if(extra)q('#advancedOffset').onclick=()=>{el.close();advancedOffset()}
 }
 function advancedOffset(){
   const i=active(),wall=i?.kind==='wall'
   if(keys.length!==1||(!wall&&!['solid','floor'].includes(i?.kind)))fail('Scegli un muro o una superficie con un contorno chiuso.')
   askForm('Offset',field('parallel','Distanza',.1)+(wall?'<p>Usa il segno meno per cambiare lato.</p>':
    '<p>Valore positivo verso l’interno, negativo verso l’esterno.</p><label>Genera<select id="outline"><option value="path">Contorno parallelo</option><option value="wall">Muri lungo il contorno</option><option value="ring">Cornice 3D</option><option value="resize">Ridimensiona la base</option></select></label>'+field('border','Altezza cornice o muri',i.h||defaults.h)),()=>{
     const d=val('parallel')
     if(!d)fail('Scrivi una distanza diversa da zero.')
     let out
     if(wall){
       const f=d/dist(i.a,i.b)
       out=transform(fresh([i]),{x:(i.a.y-i.b.y)*f,y:(i.b.x-i.a.x)*f})
     }else{
       const pts=offset(i.points,d),mode=q('#outline').value
       if(mode==='resize')return change(i.id,item=>{item.points=pts})
       if(mode==='path')out=[path([...pts,pts[0]])]
       else{
         const h=val('border',.02,100)
         if(mode==='wall')out=pts.map((p,j)=>makeWall(p,pts[(j+1)%pts.length],h,defaults.t))
         else{
           const outer=surface(d>0?i.points:pts,h),inner=surface(d>0?pts:i.points,h)
           out=transform([boolean(outer,inner,'subtract')],{z:(i.z||0)+(i.kind==='floor'?0:i.h)})
         }
       }
     }
     if(!add(out,out.map(a=>a.id)))fail('Verifica la distanza e le dimensioni risultanti.')
     done()
   })
 }
 function followTool(){
   const items=selectedItems(),track=items.find(i=>i.kind==='path'),profile=items.find(i=>i.kind==='solid')
   if(!track||items.length!==(profile?2:1))fail('Seleziona una linea. Puoi aggiungere una faccia come profilo con Maiusc o Multipla.')
   const base=track.points[0].z||0
   if(track.points.some(p=>Math.abs((p.z||0)-base)>1e-6))fail('Per Seguimi seleziona una linea orizzontale a quota costante.')
   askForm('Seguimi',(profile?'<p>Uso il contorno della faccia selezionata come sezione verticale.</p>':
     field('followW','Larghezza del profilo',.1)+field('followH','Altezza del profilo',.08))+field('followZ','Quota di partenza',base),()=>{
     let pts
     if(profile){
       const cx=center([profile]).x,y0=Math.min(...profile.points.map(p=>p.y))
       pts=profile.points.map(p=>({x:p.x-cx,y:p.y-y0}))
     }else{
       const w=val('followW',.001)/2
       pts=rectify({x:-w,y:0},{x:w,y:val('followH',.001)})
     }
     const i=follow(track.points,pts)
     transform([i],{z:val('followZ')})
     if(!add([i],i.id))fail('Controlla il profilo e il percorso.')
     done()
   },'Crea solido')
 }
 function organize(k,key){
   const s=copy(scene),m=meta(s),get=list=>list.find(t=>t.id===key)
   const g=get(m.groups),t=get(m.tags),f=get(m.scenes),a=get(m.marks)
   if(k==='insert'){
     chooseTool('place');placeable={...get(m.parts),component:key};return
   }
   if(k==='group'||k==='editGroup'||k==='tag'){
     if(!g&&!t)return
     done();edit=k==='editGroup'?key:null
     keys=edit?[]:[...(g||t).ids]
     if(t?.hidden){t.hidden=false;commit(s)}
     if(edit)tab='info'
     sync();return
   }
   if(k==='mark'){
     let p=a.points[1]
     if(a.type==='surface'){
       p=a.points[0]
       selectSurface(scene.meta.marks.find(mark=>mark.id===a.id))
     }
     if(a.type==='guide'){
       p=guideEnds(a)[0]
       selectGuide(scene.meta.marks.find(mark=>mark.id===a.id))
     }
     v.center={...p,z:p.z??0};v.dx=v.dy=0;draw();return
   }
   if(k==='ungroup')m.groups=m.groups.filter(i=>i!==g)
   if(k==='dropPart'){m.parts=m.parts.filter(i=>i.id!==key);for(const h of m.groups)if(h.component===key)h.component=null}
   if(k==='toggle')t.hidden=!t.hidden
   if(k==='assign')t.ids=[...new Set([...t.ids,...requireItems().map(i=>i.id)])]
   if(k==='dropTag'){
     m.tags=m.tags.filter(i=>i!==t)
     if(s.underlay?.tag===key)delete s.underlay.tag
     for(const view of m.scenes)view.hidden=view.hidden.filter(id=>id!==key)
   }
   if(k==='dropScene')m.scenes=m.scenes.filter(i=>i!==f)
   if(k==='dropMark')m.marks=m.marks.filter(i=>i!==a)
   if(k==='scene'){
     done()
     if(f.storey){
       if(m.activeStorey!==f.storey){keys=[];edit=null}
       m.activeStorey=f.storey
       m.storeys.find(l=>l.id===f.storey).hidden=false
     }
     for(const a of m.tags)a.hidden=f.hidden.includes(a.id)
     const scale=Math.min(cam.w/f.width,cam.h/f.height)
     Object.assign(v,{center:{...f.center},unit:clamp(f.unit*scale,.1,2000),dx:f.dx*scale,dy:f.dy*scale,plan:f.plan,az:f.az,el:f.el})
     Object.assign(opts,{section:f.section,sun:f.sun,cut:f.cut})
   }
   commit(s)
 }
 function createOrganization(k){
   const names={tag:'Tag',group:'Gruppo',component:'Componente',scene:'Scena'}
   const items=k!=='scene'?requireItems():[]
   const n=scene.meta?.[({tag:'tags',group:'groups',component:'parts',scene:'scenes'})[k]]?.length||0
   nameBox(names[k],names[k]+' '+(n+1),name=>{
     const s=copy(scene),m=meta(s)
     if(k==='scene'){
       const {az,el,center,dx,dy,plan,unit}=v
       m.scenes.push({id:id(),name,plan,az,el,center:{...center},dx,dy,unit,width:cam.w,height:cam.h,...(m.activeStorey?{storey:m.activeStorey}:{}),
         hidden:m.tags.filter(t=>t.hidden).map(t=>t.id),cut:opts.cut,section:opts.section,sun:opts.sun})
     }else if(k==='tag')m.tags.push({id:id(),name,ids:[...keys],hidden:false})
     else{
       const part=k==='component'?symbol(items,name):null
       if(part)m.parts.push(part)
       group(s,keys,name,part?.id)
     }
     const issue=check(s);if(issue)fail(issue)
     edit=null;tab=k==='scene'?'views':'list';commit(s)
   })
 }
 function duplicate(){
   const items=transform(fresh(requireItems()),{x:.35,y:.35})
   const s=copy(scene),ids=items.map(i=>i.id)
   s.items.push(...items)
   const m=meta(s),copies=new Map(keys.map((k,j)=>[k,ids[j]]))
   for(const g of [...m.groups]){
     if(!g.ids.every(k=>copies.has(k)))continue
     const next=group(s,g.ids.map(k=>copies.get(k)),g.name,g.component)
     next.angle=g.angle;next.scale=g.scale
   }
   for(const t of m.tags)t.ids.push(...t.ids.filter(k=>copies.has(k)).map(k=>copies.get(k)))
   if(commit(s,ids))chooseTool('move')
 }
 function refreshPhases(){
   const label='Fasi · '+viste[phaseView]+' · Disegna come '+fasi[phaseMode]
   for(const b of qa('[data-act=phases]',root)){
     b.setAttribute('aria-expanded',String(!!phasePanel?.open))
     b.setAttribute('aria-controls','cadPhases')
     b.dataset.phaseMode=phaseMode
     b.title=label
   }
   if(phasePanel?.open)phasePanel.refresh({
     scene:allVisible(scene),ids:selectedItems().map(i=>i.id),view:phaseView,mode:phaseMode,partial
   })
 }
 function cancelPartial(){
   if(!partial)return
   partial=null;drag=null;input.value='';sync()
 }
 function bandPoint(p,e){
   const end=suFaccia(active(),partial.side,cam).local(p)
   return orientaLinea(partial.start,end,partial.horizontal?'horizontal':e.shiftKey?'ortho':'free')
 }
 function editDivision(side,points){
   const w=active(),before=scene
   if(partial?.facade)cancelPartial()
   dividiFaccia(w,side,points,(lower,upper,cut)=>{
     if(scene!==before)fail('La parete è cambiata. Riapri la divisione.')
     const next=copy(scene)
     impostaDivisione(find(next,w.id),side,lower,upper,cut)
     const issue=check(next)
     if(issue)fail(issue)
     wallChoice={scope:'picked',band:'lower'}
     clickedSides.set(w.id,side)
     tab='info'
     if(!commit(next,w.id,true))return false
     toast(cut?'Faccia divisa. Seleziona una parte per modificarne la finitura.':'Divisione rimossa.')
     return true
   })
 }
 function startDivision(){
   const w=active()
   if(keys.length!==1||w?.kind!=='wall')return toast('Seleziona un muro, poi premi Dividi faccia.')
   const faces=facceMuro(selectedSides(),w.id)
   if(faces.length!==1||!['side+','side-'].includes(faces[0]))
     return toast('In Applica sul muro scegli un solo fianco o clicca sulla faccia da dividere.')
   const side=faces[0]
   if(phasePanel?.open)phasePanel.close()
   cancel();tool='select';face=null;opts.multi=false
   if(v.plan||w.coatings?.[side]?.band||!suFaccia(w,side,cam).front||wallHeight(w,visible(scene),cam,opts)<w.h){
     sync()
     return editDivision(side)
   }
   partial={facade:true,id:w.id,side,length:dist(w.a,w.b),horizontal:false}
   sync()
 }
 function startSplit(){
   const w=active()
   if(keys.length!==1||w?.kind!=='wall')return toast('Seleziona un muro, poi premi Dividi muro.')
   if(phasePanel?.open)phasePanel.close()
   cancel();face=null;opts.multi=false;tool='select'
   if(!v.plan){v.plan=true;reframe()}
   partial={id:w.id,split:true,length:dist(w.a,w.b),at:null,start:null,end:null}
   sync()
 }
 function crossing(start,end,e){
   const w=active(),at=intersezioneTaglio(w,start,end)
   if(at===null)return null
   const p=along(w,at)
   return puntoTratto(w,cam,cam.project(p.x,p.y),opts.snap&&!e.altKey)
 }
 function finishSplit(from,to,e){
   const start=partial.start||(dist(from,to)>5?cam.ground(from):null)
   const at=start?crossing(start,cam.ground(to),e):puntoTratto(active(),cam,to,opts.snap&&!e.altKey)
   if(!start&&at===null){
     partial.start=cam.ground(to);partial.end=null;tips();draw();return
   }
   partial.start=partial.lineStart=partial.end=null
   tips();draw()
   if(at===null)return toast('Traccia una linea che attraversi l’asse del muro selezionato.')
   acceptPoint(at)
 }
 function hoverCut(p,e){
   if(partial.split){
     partial.lineStart=partial.start||(drag&&dist(drag.p,p)>5?cam.ground(drag.p):null)
     partial.end=cam.ground(p)
   }
   partial.at=partial.lineStart?crossing(partial.lineStart,partial.end,e):puntoTratto(active(),cam,p,opts.snap&&!e.altKey)
   phasePanel?.refresh({partial})
   draw()
 }
 function acceptPoint(at){
   if(!number(at,0,partial.length+1e-8))return toast('Scegli un punto sul muro o scrivi una distanza tra 0 e '+lengthText(partial.length)+'.')
   if(partial.split){
     try{
       const {next,selected}=dividiMuro(scene,partial.id,at)
       const right=partial.length-at
       if(commit(next,selected,true))toast('Muro diviso in '+lengthText(at)+' e '+lengthText(right)+'. Ctrl+Z per annullare.')
     }catch(e){toast(e.message)}
     return
   }
   if(partial.step===1){
     partial={...partial,from:at,step:2,at:null}
     input.value='';sync()
     return
   }
   try{
     const {next,selected}=demolisciTratto(scene,partial.id,partial.from,at)
     const span=Math.abs(at-partial.from)
     phaseView='compare'
     if(commit(next,selected,true))toast('Da demolire · '+lengthText(span)+' di muro. Ctrl+Z per annullare.')
   }catch(e){toast(e.message)}
 }
 async function openPhases(){
   if(phasePanel?.open){phasePanel.close();return}
   if(levelPanel?.open)levelPanel.close()
   const {apriFasi}=await import('./pannello-fasi.js')
   if(root.hidden||q('dialog[open]'))return
   function ready(){
     if(!draft.length&&!drag&&!placing()&&!corner&&!pendingSurface)return true
     refreshPhases()
     toast('Termina il comando in corso prima di cambiare fase.')
     return false
   }
   phasePanel=apriFasi({
     setView(view){
       if(!ready())return
       cancel();phaseView=view;face=null;tool='select'
       if(view==='new')phaseMode='new'
       if(view==='before')phaseMode='existing'
       sync()
     },
     setMode(mode){
       if(!ready())return
       phaseMode=mode
       if(!inVista({phase:mode==='new'?mode:undefined},phaseView))phaseView='compare'
       sync()
     },
     assign(phase){
       if(!ready())return
       const items=selectedItems()
       if(!items.length)return toast('Seleziona un elemento. Per porte e finestre scegli il muro.')
       const ids=items.map(i=>i.id)
       const next=assegnaFase(scene,ids,phase)
       if(!inVista({phase:phase==='existing'?undefined:phase},phaseView))phaseView='compare'
       commit(next,ids,true)
     },
     startPartial(){
       if(!ready())return
       const w=active()
       if(keys.length!==1||w?.kind!=='wall'||w.phase)return toast('Seleziona un solo muro esistente.')
       cancel();face=null;opts.multi=false;tool='select'
       if(!v.plan){v.plan=true;reframe()}
       partial={id:w.id,step:1,length:dist(w.a,w.b),from:null,at:null}
       sync()
     },
     cancelPartial,bill:()=>launch('bill'),
     closed(panel){if(panel===phasePanel){phasePanel=null;if(!partial?.split)cancelPartial();refreshPhases()}}
   })
   refreshPhases()
 }
 async function launch(k){
   try{
     if(k==='phases')return await openPhases()
     if(k==='levels'||k==='levelPDF'){
       if(phasePanel?.open)phasePanel.close()
       if(levelPanel?.open){
         if(k==='levelPDF')q('#levelsPDF',levelPanel).click()
         else levelPanel.close()
         return
       }
       const {apriLivelli}=await import('./pannello-livelli.js')
       if(root.hidden||q('dialog[open]'))return
       const setLevel=(next,selection)=>{
         if(draft.length||placing()||drag)fail('Termina il comando in corso prima di modificare i livelli.')
         const switched=activeStorey(scene).id!==activeStorey(next).id
         cancel();edit=null;face=null;tool='select'
         const before=visible(scene),after=visible(next)
         if(switched||!before.items.length&&after.items.length||!before.underlay&&after.underlay&&!after.underlay.hidden)reframe()
         if(next===scene){
           keys=selection??keys
           sync()
         }else if(!commit(next,selection??(switched?[]:keys)))fail('Controlla i dati del livello.')
         return scene
       }
       levelPanel=apriLivelli(scene,levelIDs(),(action,params)=>setLevel(levelChange(scene,action,params)),()=>launch('building'),setLevel,{
         project:sceneKey,pdf:k==='levelPDF',
         closed:panel=>{if(panel===levelPanel){levelPanel=null;levelButtons()}},
         openPDF:toggle=>{
           if(draft.length||placing()||drag)return toast('Termina il comando in corso prima di modificare la pianta.')
           act(toggle?'togglePDF':'pdf')
         },
         assignPDF:(id,tag)=>{
           const next=levelChange(scene,'pdf',{id})
           setLevel(levelChange(next,'pdfTag',{id:tag}))
         }
       })
       levelButtons()
       return
     }
     if(k==='building'){
       const state=visible(scene,false,true)
       if(!state.items.length)fail('Nessun elemento visibile sui piani accesi.')
       const {apriEdificio}=await import('./edificio.js')
       return apriEdificio(state)
     }
     if(k==='catalog'){
       const {apriCatalogo}=await import('./catalogo.js')
       const selection=selectedItems(),g=groupOf(current())
       const name=g&&g.ids.length===selection.length?g.name:selection.length===1?selection[0].label:undefined
       const sides=selectedSides(selection)
       return apriCatalogo(data=>{chooseTool('place');placeable=data;window.scrollTo(0,0)},{
         sides,
         selection:selection.length===keys.length?selection:[],name,
         onWindow:opening=>{
           const kind=opening.doorType?'door':'window'
           defaults[kind]=opening
           chooseTool(kind)
           window.scrollTo(0,0)
           toast('Tocca il muro nel punto in cui vuoi il centro della '+(kind==='door'?'porta.':'finestra.'))
         },
         onSurface:(material,color,finish)=>{
           const ids=selection.filter(i=>i.kind!=='path').map(i=>i.id)
           if(!ids.length)return false
           return paintKeys(ids,{material,color,finish},null,sides)
         }
       })
     }
     if(k==='archivio')return await versioni.apri()
     if(k==='preventivo'){
       const {apriPreventivo}=await import('./preventivo.js')
       return apriPreventivo(scene,{view:phaseView,onApply:next=>commit(next),...servizi})
     }
     if(k==='foto'){
       const {apriFoto}=await import('./foto-rilievo.js')
       return apriFoto(scene,{onApply:(next,ids)=>{
         const ok=commit(next,ids)
         if(ok)reframe()
         return ok
       }})
     }
     if(k==='leggiPianta'){
       const {apriRiconoscimento}=await import('./riconosci-pianta.js')
       return await apriRiconoscimento(scene,{onApply:(next,ids)=>commit(next,ids)})
     }
     if(k==='modelAdvanced'){
       const {apriModelli}=await import('./q2-modelli.js')
       return apriModelli({scene,keys,commit,toast})
     }
     if(k==='ambienti'){
       const {apriAmbienti}=await import('./ambienti-ui.js')
       return apriAmbienti(scene,{view:phaseView,onApply:next=>commit(next)})
     }
     if(k==='tavole'){
       const {apriTavole}=await import('./tavole.js')
       return apriTavole({...allVisible(scene,false,true),name:drawingName()},{fase:phaseView})
     }
     if(k==='png'||k==='print'||k==='printScale'){
       const {apriStampa,downloadViewPNG}=await import('./stampa.js')
       if(root.hidden||q('#stampaPianta[open]'))return
       if(k==='png')return await downloadViewPNG(canvas,v.plan)
       const state=visible(scene)
       if(!state.items.length&&!draft.length&&!(state.underlay&&!state.underlay.hidden)&&!state.meta?.marks?.length)
         fail('Inserisci prima un elemento visibile nel progetto.')
       const suffix=scene.items.some(i=>i.phase)?' · '+viste[phaseView]:''
       return apriStampa({...coloriFasi(state,phaseView),name:drawingName()+suffix},{canvas,plan:v.plan,scaled:k==='printScale'})
     }
     const state=visible(scene,k==='bill')
     if(!state.items.length)fail('Inserisci prima un elemento visibile nel progetto.')
     if(k==='bill'){
       const {apriComputo}=await import('./computo.js')
       return apriComputo(visible(scene,true),{prices:scene.meta?.prices||{},onPrices:(p,demoUnit,measureRules)=>{
         const s=copy(scene);meta(s).prices={...p}
         if(measureRules)s.meta.measureRules=measureRules
         else delete s.meta.measureRules
         if(demoUnit==='m2')s.meta.demoUnit=demoUnit
         else delete s.meta.demoUnit
         return commit(s)
       }})
     }
     const {apriVisore}=await import('./visore.js')
     apriVisore(visible(scene),{mode:k,confronto:allVisible(scene),sceneKey,sun:opts.sun,az:v.az,el:v.el,cut:opts.cut,section:opts.section})
   }catch(e){toast(e.message)}
 }
 function act(k){
   if(k==='saveAs'){
     if(cambio||partial||draft.length||placing()||drag)return toast('Termina il comando in corso prima di salvare con nome.')
     const corrente=scene
     return salvaConNome(corrente,!!remoto,(copia,nome)=>{
       if(remoto||scene!==corrente)return
       // Solo un progetto JSON locale conserva tutti i dati e può diventare la copia di lavoro.
       nomeJSON=nome
       scene=saved=copia
       demo=false
       sync()
     })
   }
   if(partial?.facade&&k==='bandFront')return editDivision(partial.side)
   if(partial?.facade&&k==='bandDirection'){
     partial.horizontal=!partial.horizontal;partial.end=null;tips();draw();return
   }
   if((partial?.split||partial?.facade)&&k==='phases')cancelPartial()
   // Stampare il riquadro non deve concludere una linea o un comando di posa.
   if(partial&&!['phases','apply','fit','snap','xray'].includes(k)){
     cancelPartial()
     if(['cancelOp','undo','redo','done'].includes(k))return
   }
   if(['phases','levels','levelPDF','png','print'].includes(k))return launch(k)
   if(k==='xray'){
     // La preferenza riguarda la vista, anche durante il disegno o la posa.
     opts.xray=!opts.xray
     xrayButton()
     draw()
     try{globalThis.localStorage.setItem(xrayKey,String(opts.xray))}
     catch{toast('Il browser blocca le preferenze. Raggi X impostati solo per questa sessione.')}
     return
   }
   if(k==='undo'||k==='redo')return undo(k==='redo')
   if(k==='done')return finish()
   if(k==='closeLine'&&tool==='line'&&draft.length>=3)return finish(true)
   if(k==='apply')return precise()
   if(k==='copySurface'||k==='copy'&&selectedSurface)return copySurface()
   if(k==='moveSurface')return moveSurface()
   if(k==='deleteSurface'||k==='remove'&&selectedSurface)return deleteSurface(selectedSurface)
   if(k==='cancelSurface')return chooseTool('surface')
   if(k==='cancelOp')return escape()
   if(tracing()&&!['grid','gridSnap','snap','ortho','wide','in','out','fit','reset','sidebar','cut','plan','iso','palette'].includes(k)&&!finish())return
   if(placing()&&!['grid','gridSnap','snap','wide','in','out','fit','reset','sidebar','cut','plan','iso','ortho'].includes(k))done()
   if(['modelAdvanced','ambienti','tavole','preventivo','archivio','foto','leggiPianta'].includes(k))return launch(k)
   if(k==='toWall')return convertWalls(openingSelection.length?openingSelection:keys)
   if(k==='splitWall')return startSplit()
   if(k==='divideFace')return startDivision()
   if(k==='fitDoor'||k==='fitWindow'||k==='emptyHole')
     return fitOpening(current(),k==='fitDoor'?'door':k==='fitWindow'?'window':'void')
   if(k==='flipDoor'||k==='flipHinge'){
     const opening=active(),wall=owner(scene,current())
     if(keys.length!==1||!open(opening)||opening.kind==='void'||wall?.kind!=='wall')return toast('Seleziona una porta o una finestra.')
     if(k==='flipHinge'){
       if(vasistas(opening))return toast('Il vasistas ha le cerniere in basso.')
       const multi=opening.kind==='window'&&anteFinestra(opening)>1
       if(change(opening.id,o=>{if(o.hinge==='end')delete o.hinge;else o.hinge='end'}))
         toast(scorre(opening)?'Lato di scorrimento invertito.':multi?'Anta principale spostata sul lato opposto.':'Cerniere spostate sul lato opposto. Verso di apertura invariato.')
       return
     }
     const swing=scorre(opening)?-(opening.swing??1):-doorSwing(visible(scene),wall,opening)
     if(change(opening.id,o=>{o.swing=swing}))toast(v.plan?'Apertura invertita.':'Apertura invertita. Controlla il verso in Pianta 2D.')
     return
   }
   if(k==='remainingWalls'){
     keys=remainingWalls.filter(id=>find(visible(scene),id))
     remainingWalls=[];tab='info';return done()
   }
   if(k==='keepDim'&&ruler){
     const next=copy(scene)
     meta(next).marks.push(creaQuota('dim',ruler))
     if(commit(next,[]))done()
     return
   }
   if(k==='keepGuide'&&ruler)return finishTape(...ruler)
   if(selectedGuide){
     if(k==='guideMove')return startGuide('move',selectedGuide)
     if(k==='guideCopy'||k==='duplicate'||k==='offset')return startGuide('copy',selectedGuide)
     if(k==='guideArray')return seriesDialog()
     if(k==='guideDelete'||k==='remove'){
       const next=copy(scene)
       next.meta.marks.splice(scene.meta.marks.indexOf(selectedGuide),1)
       if(commit(next,[]))done()
       return
     }
     if(k==='copy'||k==='copyQuick'){
       guideClip=selectedGuide;clipboard=null
       return toast('Guida copiata. Usa Incolla o Ctrl+V per posizionarla.')
     }
   }
   if(guideClip&&(k==='paste'||k==='pasteQuick'))return startGuide('copy',guideClip)
   if(k==='copy'||k==='copyQuick')return copySelection()
   if(k==='paste'||k==='pasteQuick')return beginPaste()
   if(k==='grip'){requireItems();return chooseTool('grip')}
   if(k==='styles'||k==='transparency'){
     const direct=k==='transparency'
     if(!styleBox.hidden&&direct===transparencyPanel)return closeStyles()
     if(!scene.items.some(direct?canTransparency:canStyle))return toast(direct?'Disegna prima un muro, un pavimento o un solido.':'Disegna prima un solido o una faccia.')
     if(direct&&keys.length&&!keys.some(id=>canTransparency(find(scene,id))))return toast('Le linee non hanno trasparenza. Seleziona un altro elemento.')
     transparencyPanel=direct
     stylePreview=null
     q('#styleTitle').textContent=direct?'Trasparenza':'Stile solidi'
     scope.setAttribute('aria-label',direct?'Applica trasparenza a':'Applica stile a')
     q('.styleChoices',styleBox).hidden=direct
     levels.hidden=!direct
     styleBox.hidden=false;scope.selectedIndex=-1;refreshStyles()
     styleBox.scrollTop=0
     if(window.innerWidth<=800)styleBox.scrollIntoView({block:'nearest'})
     return
   }
   if(k==='closeStyles')return closeStyles()
   if(k==='hide'||k==='showAll')return visibility(k==='hide')
   if(k==='show'){
     const html=hiddenList(scene)
     if(!html)return toast('Nessun elemento nascosto manualmente.')
     const dlg=modal('Mostra elementi',html+'<p>I tag hanno comandi separati in Struttura.</p>')
     q('.hiddenRows',dlg).onclick=e=>{
       const b=e.target.closest('button')
       if(b){dlg.close();visibility(false,b.dataset.show||null)}
     }
     return
   }
   if(k==='open')return q('#cadFile').click()
   if(k==='makeFace'&&keys.length>1)return mergeFace(selectedContour(requireItems()))
   if(k==='makeFace'&&keys.length===1&&active()?.kind==='path'){
     if(change(current(),item=>{
       const next=closedLine(item.points)
       Object.assign(item,next,{id:item.id})
     }))toast('Faccia creata · '+info(active()))
     return
   }
   if(k==='pdf')return openPDF()
   if(k==='togglePDF'&&scene.underlay){
     const hidden=!scene.underlay.hidden
     if(commit({...scene,underlay:{...scene.underlay,hidden}})&&!scene.items.length&&!hidden)reframe()
     return
   }
   if(k==='removePDF'&&scene.underlay)return modal('Rimuovi pianta PDF','<p>Le linee, i muri e i solidi resteranno al loro posto.</p>','Rimuovi',()=>{
     const next={...scene}
     delete next.underlay
     return commit(next)
   })
   if(k==='rename')return nameBox('Rinomina disegno',scene.name,name=>commit({...scene,name:gestore?gestore.validaNome(name):name}))
   if(k==='new'&&gestore)return gestore.nuovo()
   if(k==='new')return modal('Nuovo disegno','<p>Inizia su una pianta vuota.'+(scene!==saved?' Le modifiche non salvate al disegno attuale andranno perse.':'')+'</p><label>Nome<input id="cadNewName" maxlength="90" value="Nuovo progetto"></label>','Crea disegno',()=>replace({name:q('#cadNewName').value.trim()||'Nuovo progetto',items:[]},{plan:true}))
   if(k==='save'){
     if(draft.length>1)return toast('Chiudi la forma o interrompi il tracciamento prima di salvare.')
     if(remoto){
       if(!presente&&!remoto.pendente())return toast('Inizia a disegnare o ripristina una bozza da Archivio 3D.')
       void inviaModello().then(ok=>{if(ok)toast('Modello salvato nel sopralluogo.')})
       return
     }
     const extended=scene.underlay||scene.meta||scene.items.some(i=>i.phase||i.kind==='mesh'||i.kind==='path'||!i.h||i.material||i.finish||i.strata||i.coatings||i.label||i.display||i.openings?.some(o=>o.kind==='void'||o.display||o.swing||o.hinge||o.glazing||o.windowType||o.doorType)||i.hidden||'z'in i||'cutA'in i)
     const file=new Blob([JSON.stringify({formato:extended?'ARTECNA-MODELLO-3':'ARTECNA-MODELLO-2',scene})],{type:'application/json'})
     if(file.size>16e6)fail('Modello oltre 16 MB. Riduci la complessità delle copie prima di esportare.')
     save(file,nomeJSON||'ARTECNA-modello-3D.json')
     saved=scene;demo=false;sync();toast('Modello esportato sul dispositivo.');return
   }
   if(k==='pngTitle')return snapshot()
   if(k==='preview'){
     const r=classic(scene)
     if(!r||!validRoom(r))return modal('Vista arredata','<p>Questa anteprima richiede una stanza rettangolare da '+lengthText(1)+' a '+lengthText(18)+' con un pavimento e quattro muri uniformi. Per esplorare il tuo progetto usa Prospettiva, Cammina o Rendering.</p>')
     if(draft.length>1)return toast('Completa prima il tracciamento.')
     return preview(r)
   }
   if(['render','walk','perspective','catalog','bill','printScale'].includes(k))return launch(k)
   if(k==='palette'){
     const el=modal('Tutti gli strumenti','<button class="soft" data-customize>Personalizza barra</button>'+paletteMenu())
     el.querySelector('[data-customize]').onclick=()=>{el.close();customizeToolbar()}
     el.querySelector('.cadPalette').onclick=protect(e=>{
       const b=e.target.closest('button')
       if(!b)return
       el.close()
       if(b.dataset.tool)chooseTool(b.dataset.tool)
       else act(b.dataset.act)
     })
     return
   }
   if(k==='offset')return offsetTool()
   if(k==='follow')return followTool()
   if(['union','intersect','subtract'].includes(k)){
     const [a,b]=selectedItems()
     if(keys.length!==2||!body(a)||!body(b)||a.kind==='face'||b.kind==='face'){
       opts.multi=true;sync();return toast('Scegli due solidi con Multipla. Sottrai toglie il secondo dal primo.')
     }
     const result=boolean(a,b,k),s=copy(scene)
     s.items=s.items.filter(i=>i.id!==b.id).map(i=>i.id===a.id?result:i)
     if(commit(cleanup(s),result.id)){opts.multi=false;done()}
     return
   }
   if(k==='shadow'||k==='section'){
     const shadow=k==='shadow',key=shadow?'sun':'section'
     const value=opts[key]===null?(shadow?35:1.2):clean(opts[key]*(shadow?180/Math.PI:1))
     return askForm(shadow?'Ombre solari':'Sezione orizzontale',field('plane',shadow?'Direzione del sole (°)':'Quota del piano',value,shadow)+
       '<label><input id="planeOff" type="checkbox"> Disattiva</label>',()=>{
       opts[key]=q('#planeOff').checked?null:shadow?val('plane',-360,360)*Math.PI/180:val('plane',-100,100)
       if(!shadow&&opts.section!==null)opts.cut=false
       sync()
     })
   }
   if(k==='axes')return askForm('Assi e griglia',field('gridStep','Passo dello scatto alla griglia',opts.step)+
     '<label>Assi<select id="axesMode"><option value="draw">Indica origine e direzione</option><option value="keep">Mantieni gli assi</option><option value="reset">Ripristina gli assi iniziali</option></select></label>',()=>{
     opts.step=val('gridStep',.001,10)
     if(!savePreferences(opts))toast('Passo impostato solo per questa sessione.')
     const mode=q('#axesMode').value
     if(mode==='draw')chooseTool('axes')
     if(mode==='reset')axes=null
     draw()
   })
   if(k==='clearMarks'){const s=copy(scene);meta(s).marks=meta(s).marks.filter(a=>a.type==='surface');ruler=null;return commit(s)}
   if(['tag','group','component','scene'].includes(k))return createOrganization(k)
   if(k==='editGroup'||k==='ungroup'){
     const g=groupOf(current())
     if(!g)fail('Seleziona un gruppo.')
     return organize(k,g.id)
   }
   if(k==='endEdit'){edit=null;keys=[];return done()}
   if(k==='updatePart'){
     const s=copy(scene),g=s.meta.groups.find(i=>i.id===edit)
     const items=copy(s.items.filter(i=>g.ids.includes(i.id)))
     transform(items,{angle:-g.angle,scale:1/g.scale})
     const part=symbol(items,g.name)
     part.id=g.component;replacePart(s,part)
     if(commit(s,[],true)){edit=null;done()}
     return
   }
   if(k==='editMaterial'||k==='editSample')return editMaterial(k==='editSample')
   if(k==='applyMat')return paintKeys(requireItems().map(i=>i.id))
   if(k==='all'){keys=visible(scene).items.map(i=>i.id);return done()}
   if(k==='clear'){keys=[];face=null;selectedSurface=null}
   if(k==='remove')return remove(keys)
   if(k==='duplicate')return duplicate()
   if(k==='wide')root.classList.toggle('wide')
   if(k==='sidebar'){
     if(window.innerWidth<=800)return showTab(tab,true)
     if(root.classList.contains('wide'))root.classList.remove('noSide','wide')
     else root.classList.toggle('noSide')
   }
   if(['snap','gridSnap','grid','ortho','cut','multi'].includes(k))opts[k]=!opts[k]
   if(['snap','gridSnap','ortho'].includes(k)){
     reference=null
     if(k==='ortho'&&!guideOp)lock=null
     if(lastPointer&&drawing(tool))cursor=cursorAt(lastPointer,{})
     const name={snap:'Snap a oggetti e guide',gridSnap:'Scatto alla griglia',ortho:'Orto'}[k]
     const status=opts[k]?' attivo'+(k==='gridSnap'?' · '+lengthText(opts.step):''):' disattivato'
     toast(name+status+(k!=='ortho'&&!savePreferences(opts)?' · Solo per questa sessione':''))
   }
   if(k==='cut'&&opts.cut)opts.section=null
   if(k==='multi'){tool='select';cancel()}
   if(['plan','iso'].includes(k)||/^view[0-5]$/.test(k)){
     if(corner)cancel()
     const n=Number(k.at(-1))
     v.plan=k==='plan'||n===4;v.az=[Math.PI,0,Math.PI/2,-Math.PI/2][n]??.59;v.el=n<4 ? .1 : .55;cursor=null
     // Mostra il muro anteriore soltanto se il taglio nasconderebbe la finestra scelta.
     if(!v.plan&&opts.cut&&active()?.kind==='window'){
       const o=active(),wall=owner(scene,o.id)
       if(wallHeight(wall,visible(scene),v,opts)<o.sill+o.h)opts.cut=false
     }
     if(guideOp)guideOp.plan=v.plan
     if(v.plan&&lock==='Z'){
       lock=null
       if(guideOp){guideOp.axis=null;guideOp.sign=0;ghost=null;marker=null;reading=''}
     }
     if(n<4)opts.cut=false
     if((v.plan&&['pull','orbit','opening','relief'].includes(tool))||(!v.plan&&['door','window'].includes(tool))){cancel();tool='select'}
     reframe()
   }
   if(k==='in'||k==='out'){zoom(k==='in'?1.2:1/1.2,{x:cam.w/2,y:cam.h/2});return}
   if(k==='fit'||k==='reset')reframe()
   sync()
 }
 root.onclick=protect(e=>{
   const b=e.target.closest('button')
   if(!b||b.disabled)return
   const d=b.dataset
   if(d.show)return visibility(false,d.show)
   if(d.mode)return applyStyle(d.mode,d.mode==='xray'?30:d.mode==='transparent'?45:100)
   if(!styleBox.hidden&&!b.closest('#cadStyle')&&!['styles','transparency'].includes(d.act))closeStyles()
   if(d.transparency!==undefined&&transparencyPanel){
     opacityInput.value=d.transparency;adjustTransparency(false);return
   }
   if(d.axis)return toggleAxis(d.axis)
   if(d.guideMode&&tool==='tape'){
     guideMode=d.guideMode;tips();draw();return
   }
   if(d.wallSide&&tool==='wall'&&Object.hasOwn(wallSides,d.wallSide)){
     wallSide=d.wallSide
     try{globalThis.localStorage.setItem(sideKey,wallSide)}
     catch{toast('Il browser blocca le preferenze. Lato attivo per questa sessione.')}
     tips();draw();return
   }
   if((d.org||d.id||d.paint)&&tracing()&&!finish())return
   if(d.menu){root.classList.remove('wide');setMenu(d.menu);barre.mostra(d.menu);sync()}
   if(d.tab)showTab(d.tab)
   if(d.tool)chooseTool(d.tool)
   if(d.act)act(d.act)
   if((d.org||d.paint)&&placing())done()
   if(d.org)organize(d.org,d.key)
   if(d.mat){opts.material=d.mat;opts.color=null;delete opts.finish;chooseTool('paint')}
   if(d.id){
     cancel();tool='select';select(d.id,multiKey(e)||opts.multi)
     if(open(active())&&!v.plan)opts.cut=false
     sync()
   }
   if(d.paint)paintKeys([current()],{color:d.paint})
 })
 q('#cadFile').onchange=e=>{fileRead(e.target.files[0]);e.target.value=''}
 q('#cadPdfFile').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)openPDF(file)}
 root.onchange=protect(e=>{
   if(e.target.id==='cadUnit'){
     const pending=!scalarInput()&&input.value.trim()?splitValues(input.value).map(t=>parseLength(t)):null
     const savedUnit=setUnit(e.target.value)
     if(pending){
       const ok=pending.every(Number.isFinite)
       input.value=ok?dimensions(...pending):''
       if(!ok)toast('La misura incompleta è stata azzerata.')
     }
     reading='';sync();e.target.blur()
     if(!savedUnit)toast('Unità cambiata per questa sessione. Il browser blocca le preferenze.')
     return
   }
   if(e.target.dataset.prop){if(placing())done();prop(e.target)}
   if(e.target.id==='customColor'){opts.color=e.target.value;if(!opts.finish)opts.material=null;chooseTool('paint')}
 })
 input.onfocus=()=>input.select()
 input.addEventListener('input',()=>{if(tool==='rotate')draw()})
 function escape(){
   if(partial){cancelPartial();return true}
   if(!styleBox.hidden){closeStyles();return true}
   if(drag?.box){drag=null;reading='';draw();return true}
   if(tracing()){finish();return true}
   if(placing()){done();return true}
   if(draft.length||tool!=='select'||keys.length||ruler||edit||opts.multi||selectedGuide||selectedSurface){
     cancel();keys=[];face=null;edit=null;opts.multi=false;tool='select';sync();return true
   }
   return false
 }
 document.addEventListener('keydown',protect(e=>{
   if(root.hidden||root.inert||q('dialog[open]:not(#cadLevels):not(#cadPhases)')||e.isComposing||e.target.id==='cadUnit')return
   const key=e.key.toLowerCase()
   if(partial&&key==='escape'){e.preventDefault();cancelPartial();return}
   if(partial&&['delete','backspace'].includes(key)&&e.target!==input){e.preventDefault();return}
   if(!styleBox.hidden&&key==='escape'){e.preventDefault();closeStyles();return}
   if(e.target.matches('input,select,textarea')){
     if(key==='enter'){
       e.preventDefault()
       if(e.target===input)precise()
       e.target.blur()
     }
     if(key==='escape'){e.preventDefault();e.target.value=e.target.defaultValue;e.target.blur();sync()}
     return
   }
   if(e.ctrlKey||e.metaKey){
     if(key==='z'||key==='y'){e.preventDefault();undo(key==='y'||e.shiftKey)}
     else if(key==='s'){e.preventDefault();if(!e.repeat)act(e.shiftKey?'saveAs':'save')}
     else if(key==='p'){e.preventDefault();if(!e.repeat)act('print')}
     else if(key==='a'){e.preventDefault();act('all')}
     else if(key==='d'){e.preventDefault();act('duplicate')}
     else if(key==='c'){e.preventDefault();act(selectedSurface||pendingSurface||pointedSurface?'copySurface':'copy')}
     else if(key==='v'){e.preventDefault();act('paste')}
     return
   }
   if(e.altKey)return
   if(key==='f8'||key==='f9'){e.preventDefault();if(!e.repeat)act(key==='f8'?'ortho':'gridSnap');return}
   if(key==='m'&&e.shiftKey){e.preventDefault();chooseTool('surface');return}
   if(key==='t'&&e.shiftKey){e.preventDefault();chooseTool('tape');return}
   if(key.startsWith('arrow')&&(guideOp||selectedGuide||['line','wall','solid','move','measure','tape','dim','guide'].includes(tool))&&!open(active())){
     e.preventDefault()
     const axis={arrowright:'X',arrowleft:'Y',arrowup:guideOp||selectedGuide||['line','move','tape'].includes(tool)?'Z':null}[key]
     toggleAxis(axis);return
   }
   if(key==='escape'){e.preventDefault();escape();return}
   if(key==='enter'&&draft.length){e.preventDefault();finish();return}
   if((key==='delete'||key==='backspace')&&selectedSurface){e.preventDefault();act('deleteSurface');return}
   if((key==='delete'||key==='backspace')&&selectedGuide){e.preventDefault();act('guideDelete');return}
   if((key==='delete'||key==='backspace')&&keys.length){e.preventDefault();remove(keys);return}
   if(tool!=='surface'&&!selectedSurface&&/^[0-9.,-]$/.test(key)){e.preventDefault();input.focus();input.value=key;return}
   const found=Object.keys(tools).find(k=>tools[k][2].toLowerCase()===key)
   if(found){e.preventDefault();chooseTool(found)}
 }))
 const customizeToolbar=setupToolbar(q('#cadTools'),sync)
 new ResizeObserver(draw).observe(canvas)
 setMenu('Disegna');sync()
 const barre=preparaBarre(root,azione=>azione==='open'?q('#cadFile'):azione==='pdf'&&!scene.underlay?q('#cadPdfFile'):null)
 return {
   escape,
   inviaModello,
   apriFileLocale:file=>apriModello(file,true),
   collega:async c=>{
     servizi={cercaPrezzi:(testo,fonte)=>richiesta({azione:'prezzi',testo,fonte}),
       trasferisci:(destinazione,testo)=>richiesta({azione:'trasferisci',destinazione,testo})}
     if(c.sincronizza){
       root.inert=true
       const proposta=await collegaModello(c)
       root.inert=false
       return proposta
     }
     if(demo&&scene===saved)replace({name:'Rilievo 3D',items:[]},{plan:true})
     void versioni.collega(c)
   },
   importRoom:r=>{
     if(gestore){gestore.nuovo('importa',fromRoom(r));return false}
     return replace(fromRoom(r),{modified:true})
   },
   applyRoom:r=>{const next=updateRoom(scene,r);const msg=check(next);if(msg)throw Error(msg);cancel();tool='select';commit(next,null);reframe()},
   resume:()=>{root.hidden=false;sync();reframe()}
 }
}
