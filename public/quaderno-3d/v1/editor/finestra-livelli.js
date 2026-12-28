// La posizione scelta dura solo per questa scheda. Una rotazione temporanea
// riduce la finestra sullo schermo senza cambiare la misura preferita.
const preferite=new Map()
const limita=(n,min,max)=>Math.min(max,Math.max(min,n))

export function rettangoloLivelli(box,width,height,resize=false){
 const bordo=Math.min(6,width/4,height/4)
 const maxW=width-2*bordo,maxH=height-2*bordo
 const minW=Math.min(295,maxW),minH=Math.min(270,maxH)
 if(!box){
   const mobile=width<=800
   const w=mobile?Math.min(360,width-40):400
   const h=mobile?Math.min(420,Math.round(height*.44)):Math.min(560,height-235)
   box={x:width-w-(mobile?20:52),y:mobile?height-h-20:180,w,h}
 }
 // Spostando il titolo si conserva la misura. Trascinando l'angolo
 // resta fermo il vertice superiore sinistro.
 const w=limita(box.w,minW,maxW),h=limita(box.h,minH,maxH)
 const x=limita(box.x,bordo,width-bordo-(resize?minW:w))
 const y=limita(box.y,bordo,height-bordo-(resize?minH:h))
 return {x,y,w:Math.min(w,width-bordo-x),h:Math.min(h,height-bordo-y)}
}

export function finestraLivelli(dialog,maniglia='#levelsResize',iniziale){
 let preferita=preferite.get(maniglia)
 const doc=dialog.ownerDocument,screen=doc.documentElement
 const controller=new AbortController(),options={signal:controller.signal}
 let box,drag
 function mostra(request,resize=false){
   if(!request&&iniziale)request=iniziale(screen.clientWidth,screen.clientHeight)
   box=rettangoloLivelli(request,screen.clientWidth,screen.clientHeight,resize)
   const {x,y,w,h}=box
   Object.assign(dialog.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'})
 }
 function cambia(start,dx,dy,resize){
   const {x,y,w,h}=start
   mostra(resize?{x,y,w:w+dx,h:h+dy}:{x:x+dx,y:y+dy,w,h},resize)
   preferita=box
   preferite.set(maniglia,box)
 }
 function collega(handle,resize){
   handle.addEventListener('pointerdown',e=>{
     if(drag||e.button!==0||!e.isPrimary||(!resize&&e.target.closest('button')))return
     e.preventDefault()
     handle.setPointerCapture(e.pointerId)
     drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:box}
   },options)
   handle.addEventListener('pointermove',e=>{
     if(drag?.id===e.pointerId)cambia(drag.start,e.clientX-drag.x,e.clientY-drag.y,resize)
   },options)
   const fine=e=>{if(drag?.id===e.pointerId)drag=null}
   for(const name of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(name,fine,options)
   handle.addEventListener('keydown',e=>{
     if(e.target!==handle||e.ctrlKey||e.altKey||e.metaKey||!e.key.startsWith('Arrow'))return
     e.preventDefault()
     e.stopPropagation()
     const step=e.shiftKey?1:10
     cambia(box,e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0,
       e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0,resize)
   },options)
 }
 collega(dialog.querySelector('header'),false)
 collega(dialog.querySelector(maniglia),true)
 doc.defaultView.addEventListener('resize',()=>{drag=null;mostra(preferita)},options)
 dialog.addEventListener('close',()=>controller.abort(),{once:true})
 mostra(preferita)
}
