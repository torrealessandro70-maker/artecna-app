import {q,qa,esc,save,toast,modal,dirty} from '../ui.js'
import {id,dist,along,projectWall,makeWall,makeRoom,validate,fromRoom,toRoom} from './geometry.js'
import {camera,fit,overlays,snap,clamp,fmt,clean,vertices} from './view.js'
import {tools,markup,properties,layers,extent} from './panel.js'
import {render,wallHeight} from './render.js'
import {leggiStanze} from '../import-stanza.js'

const point = p=>({x:p.x,y:p.y})
const clone = x=>structuredClone(x)
const dec = x=>Number(String(x).trim().replace(',','.'))
const action = a=>q('#studio [data-act="'+a+'"]')
const inRange = (v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max
const drawing = k=>['room','wall','solid','measure'].includes(k)
const opening = i=>i && ['door','window'].includes(i.kind)
const owner = (s,key)=>s.items.find(i=>i.id===key||i.openings?.some(o=>o.id===key))
const find = (s,key)=>{
 const i=owner(s,key)
 return i?.id===key?i:i?.openings?.find(o=>o.id===key)
}
function shift(i,x,y){
 for(const p of vertices(i)){p.x=clean(p.x+x); p.y=clean(p.y+y)}
}
function updateRoom(scene,r){
 const floor=scene.items.find(i=>i.kind==='floor')
 const x=Math.min(...floor.points.map(p=>p.x)),y=Math.min(...floor.points.map(p=>p.y))
 const next=fromRoom(r)
 for(const i of next.items) for(const p of vertices(i)){p.x+=x;p.y+=y}
 return next
}

export function studio({initial,preview,choose,validRoom}){
 const root=q('#studio')
 root.innerHTML=markup()
 const canvas=q('#cadCanvas'),ctx=canvas.getContext('2d'),input=q('#cadValue')
 const defaults={h:2.8,t:.15,solidHeight:.3,door:{w:.9,h:2.1,sill:0},window:{w:1.4,h:1.3,sill:.9}}
 const v={plan:false,az:.59,el:.55,dx:0,dy:0,unit:90,center:{x:0,y:0,z:0}}
 const opts={grid:true,snap:true,ortho:false,cut:true}
 let scene=fromRoom(initial),saved=scene,history=[],future=[],demo=true,selected=null,hover=null
 let tool='select',draft=[],cursor=null,ruler=null,drag=null,ghost=null,reading='',pick=()=>null
 let cam,frame=0,lastSize='',gesture=null
 const fingers=new Map()
 const active=()=>find(scene,selected)
 function paint(){
   frame=0
   if(root.hidden)return
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h)return
   const ratio=Math.min(2,window.devicePixelRatio||1,3000/Math.max(w,h))
   if(lastSize!==w+'x'+h){
     lastSize=w+'x'+h;canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
     ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);fit(v,scene,w,h)
   }
   cam=camera(w,h,v)
   ctx.clearRect(0,0,w,h)
   const state=ghost||scene
   pick=render(ctx,state,cam,{...opts,selected,hover})
   const sel=find(state,selected)
   const visibleH=sel?.kind==='wall'?wallHeight(sel,state,cam,opts):sel?.h
   overlays(ctx,cam,{draft,cursor,tool,ruler,selected,dims:true,scene:state,reading,visibleH,dragging:!!drag&&!!ghost})
   action('reset').textContent=Math.round(100*v.unit/v.fit)+'%'
 }
 function draw(){if(!frame)frame=requestAnimationFrame(paint)}
 function reframe(){lastSize='';draw()}
 function cancel(){
   draft=[];ruler=null;cursor=null;hover=null;drag=null;ghost=null;reading='';input.value=''
 }
 function tips(){
   const i=active(),start=!!draft.length
   q('#cadTip').textContent=start?({
    room:'Tocca l’angolo opposto oppure scrivi le misure interne, es. 4 × 3.',
    wall:'Indica il punto successivo oppure punta e digita la lunghezza in metri.',
    solid:'Continua il profilo. Chiudi sul punto di partenza o con Invio.',
    measure:'Tocca il secondo punto per leggere la distanza sul piano.'
   })[tool]:tools[tool][3]
   q('#cadActive').textContent=tools[tool][1]
   q('#cadComplete').hidden=!start
   q('#cadComplete').textContent=tool==='solid'?'Chiudi':'Termina'
   q('#cadLabel').textContent=tool==='room'?'Interno (m)':tool==='move'?(opening(i)?'Distanza (m)':'ΔX × ΔY (m)'):tool==='pull'?'Altezza (m)':start?'Lunghezza (m)':i?.kind==='wall'?'Lunghezza (m)':opening(i)?'Centro (m)':i?'Altezza (m)':'Misura (m)'
   input.placeholder=tool==='room'?'4 × 3':tool==='move'?(opening(i)?'0,20':'1 × 0,5'):tool==='pull'?'2,80':start?'es. 3,50':i?fmt(i.kind==='wall'?dist(i.a,i.b):opening(i)?i.at:i.h):'es. 3,50'
 }
 function sync(){
   const i=active()
   if(!i)selected=null
   if(scene===saved&&draft.length<2)dirty.delete('cad');else dirty.add('cad')
   q('#cadName').textContent=scene.name
   q('#cadState').textContent=scene!==saved?'Modificato':demo?'Esempio':'Modello locale'
   action('undo').disabled=!history.length&&!draft.length
   action('redo').disabled=!future.length
   for(const k of ['snap','ortho','grid','cut','plan','iso'])
     action(k).setAttribute('aria-pressed',String(k==='plan'?v.plan:k==='iso'?!v.plan:opts[k]))
   action('cut').disabled=v.plan
   qa('#cadTools [data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===tool)))
   canvas.style.cursor=tool==='select'?'default':['orbit','pan'].includes(tool)?'grab':tool==='move'?'move':tool==='pull'?'ns-resize':'crosshair'
   q('#cadProps').innerHTML=properties(i,defaults,scene,tool)
   const offset=q('.cadRows')?.scrollTop||0
   q('#cadList').innerHTML=layers(scene,selected)
   q('.cadRows').scrollTop=offset
   tips();draw()
 }
 function commit(next,key=selected){
   const issue=validate(next)
   if(issue){toast(issue);draw();return false}
   if(JSON.stringify(scene)!==JSON.stringify(next)){
     history.push(scene);if(history.length>80)history.shift()
     scene=next;future=[]
   }
   selected=key;input.value='';sync()
   return true
 }
 function change(key,fn){
   const s=clone(scene),i=find(s,key)
   if(!i)return false
   fn(i,s)
   return commit(s,key)
 }
 function replace(next,{modified=false,plan=false}={}){
   const msg=validate(next);if(msg){toast(msg);return}
   cancel();history=[];future=[];selected=null;demo=false
   scene=next;saved=modified?null:scene;v.plan=plan;v.az=.59;v.el=.55;opts.cut=true
   tool=plan?'room':'select';reframe();sync()
 }
 function chooseTool(k){
   cancel()
   if(!['pull','move','select'].includes(k))selected=null
   tool=k
   if((k==='pull'||k==='orbit')&&v.plan){v.plan=false;reframe()}
   if(k==='pull'){opts.cut=false;if(!['solid','wall'].includes(active()?.kind))selected=null}
   if(['door','window'].includes(k)&&!v.plan){v.plan=true;reframe()}
   sync()
 }
 function remove(key){
   const s=clone(scene),parent=owner(s,key)
   if(!parent)return
   if(parent.id===key)s.items=s.items.filter(i=>i!==parent)
   else parent.openings=parent.openings.filter(o=>o.id!==key)
   commit(s,null)
 }
 function setDimension(i,k,n){
   if(k==='length')i.b=point(along(i,n))
   else if(k==='sizeX'||k==='sizeY'){
     const axis=k==='sizeX'?'x':'y',anchor=Math.min(...i.points.map(p=>p[axis])),scale=n/extent(i,axis)
     for(const p of i.points)p[axis]=clean(anchor+(p[axis]-anchor)*scale)
   }else i[k]=n
 }
 function prop(el){
   const k=el.dataset.prop,n=dec(el.value)
   if(!el.value.trim()||!inRange(n,k==='sill'?0:.001,400)){toast('Controlla la misura in metri.');sync();return}
   if(active()){
     if(!change(selected,i=>setDimension(i,k,n)))sync()
     return
   }
   if(['L','P','H','S'].includes(k)){
     const r=toRoom(scene)
     if(!r)return
     r[k]=n
     try{
       if(!validRoom(r))throw Error('La nuova misura non è compatibile con la stanza o con i suoi vani.')
       if(commit(updateRoom(scene,r),null))reframe()
     }catch(e){toast(e.message);sync()}
     return
   }
   const d=['door','window'].includes(tool)?defaults[tool]:defaults
   const range={h:[.1,20],t:[.04,.8],w:[.1,20],sill:[0,20],solidHeight:[.02,20]}[k]
   if(!range||!inRange(n,...range)){toast('Misura fuori intervallo.');sync();return}
   d[k]=n;el.value=fmt(n)
 }
 function add(items,key=null){
   return commit({...scene,items:[...scene.items,...items]},key)
 }
 function finish(){
   if(tool==='solid'&&draft.length){
     if(draft.length<3)return toast('Indica almeno tre vertici del contorno.')
     const i={id:id(),kind:'solid',points:draft.map(point),h:defaults.solidHeight,color:'#a1bbd3'}
     if(!add([i],i.id))return
   }
   cancel();tool='select';sync()
 }
 function pointAt(raw){
   const p=point(raw),a=draft.at(-1)
   if(!a){draft=[p];selected=null;ruler=null;cursor=null;sync();return}
   if(tool==='solid'&&draft.length>=3&&dist(draft[0],p)*cam.unit<10)return finish()
   if(dist(a,p)<.005)return
   if(tool==='room'){
     if(Math.min(Math.abs(a.x-p.x),Math.abs(a.y-p.y))<.2)return toast('Ogni lato della stanza deve misurare almeno 20 cm.')
     const wasEmpty=scene.items.length===0
     if(!add(makeRoom(a,p,defaults.h,defaults.t)))return
     cancel();tool='select';if(wasEmpty)reframe()
   }else if(tool==='wall'){
     if(!add([makeWall(a,p,defaults.h,defaults.t)]))return
     draft=[p]
   }else if(tool==='solid'){
     if(draft.length>=60)return toast('Raggiunto il limite di 60 vertici. Chiudi il profilo.')
     draft.push(p)
   }else if(tool==='measure'){ruler=[a,p];draft=[]}
   cursor=null;input.value='';sync()
 }
 function precise(){
   const values=input.value.trim().split(/\s*[x×;*]\s*/i)
   const [x,y]=values.map(dec)
   if(!input.value.trim()||values.some(n=>!n)||!Number.isFinite(x)||values.length>2||(values.length>1&&!Number.isFinite(y)))return toast('Scrivi la quota in metri, per esempio 2,75.')
   const a=draft.at(-1),i=active()
   if(tool==='room'){
     if(!(x>0&&y>0))return toast('Scrivi larghezza × profondità, per esempio 4,20 × 3,50.')
     const start=a||{x:0,y:0}
     if(!a)draft=[start]
     pointAt({x:start.x+(cursor&&cursor.x<start.x?-x:x),y:start.y+(cursor&&cursor.y<start.y?-y:y)})
     return
   }
   if(a){
     if(x<=0||values.length>1)return toast('Indica la lunghezza positiva del segmento.')
     const end=cursor&&dist(a,cursor)>.001?cursor:{x:a.x+1,y:a.y}
     pointAt(along({a,b:end},x));return
   }
   if(!i)return toast('Scegli un elemento oppure indica il primo punto sul disegno.')
   if(tool==='pull'&&!['wall','solid'].includes(i.kind))return toast('Per estrudere seleziona un muro o un solido.')
   if(tool==='move'){
     if(opening(i)&&values.length>1)return toast('Inserisci la distanza di spostamento lungo il muro.')
     if(opening(i))change(i.id,o=>{o.at=clean(o.at+x)})
     else change(i.id,o=>shift(o,x,y??0))
   }else if(values.length===1&&x>0){
     const key=tool==='pull'?'h':opening(i)?'at':i.kind==='wall'?'length':'h'
     change(i.id,o=>setDimension(o,key,x))
   }else toast('Inserisci una sola misura positiva.')
 }
 function place(p,key){
   const pos=cam.ground(p)
   let w=owner(scene,key)
   if(w?.kind!=='wall'){
     let best=14
     for(const wall of scene.items.filter(i=>i.kind==='wall')){
       const a=projectWall(wall,pos),delta=dist(p,cam.project(a.x,a.y))
       if(delta<best){best=delta;w=wall}
     }
   }
   if(w?.kind!=='wall')return toast('Tocca il tratto di muro su cui inserire l’apertura.')
   const o={id:id(),kind:tool,...defaults[tool]}
   const len=dist(w.a,w.b)
   o.at=clamp(Math.round(projectWall(w,pos).at*100)/100,o.w/2,len-o.w/2)
   const next=clone(scene)
   find(next,w.id).openings.push(o)
   if(commit(next,o.id)){tool='select';sync()}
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
 const cursorAt=(p,e)=>snap(p,cam,scene,draft.at(-1),opts.snap&&!e.altKey,opts.ortho||e.shiftKey)
 function gestureInfo(){
   const [a,b]=Array.from(fingers.values())
   return {length:Math.max(1,dist(a,b)),x:(a.x+b.x)/2,y:(a.y+b.y)/2}
 }
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{
   if(!cam||fingers.size>=2)return
   if(e.button===2&&draft.length){cancel();sync();return}
   canvas.setPointerCapture(e.pointerId)
   const p=local(e)
   fingers.set(e.pointerId,p)
   if(fingers.size===2){
     gesture=gestureInfo();ghost=null;drag=null;reading='';cursor=null;draw();return
   }
   const key=pick(p.x,p.y),i=find(scene,key)
   let k=e.button===1||e.button===2?(e.shiftKey||v.plan?'pan':'orbit'):tool
   if(k==='select'&&opening(i))k='move'
   if(k==='pull'&&i?.kind!=='solid'&&i?.kind!=='wall')k='badPull'
   drag={k,p,key,anchor:cursorAt(p,e),world:cam.ground(p),moved:false,dx:v.dx,dy:v.dy,az:v.az,el:v.el}
   if(['move','pull'].includes(k)){selected=key;sync()}
   if(drawing(k))cursor=drag.anchor
   draw()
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
   if(!drag){
     if(drawing(tool))cursor=cursorAt(p,e)
     const hit=drawing(tool)?null:pick(p.x,p.y)
     if(cursor||hover!==hit){hover=hit;draw()}
     return
   }
   const d=drag,dx=p.x-d.p.x,dy=p.y-d.p.y
   if(!d.moved&&Math.hypot(dx,dy)<4)return
   d.moved=true
   if(drawing(d.k)){
     if(!draft.length){draft=[point(d.anchor)];d.created=true;selected=null;ruler=null;tips()}
     cursor=cursorAt(p,e)
   }else if(d.k==='pan'||(d.k==='select'&&v.plan)){
     v.dx=d.dx+dx;v.dy=d.dy+dy
   }else if(d.k==='orbit'||d.k==='select'){
     v.az=d.az-dx*.008;v.el=clamp(d.el+dy*.007,.115,1.52)
   }else if(d.key&&(d.k==='move'||d.k==='pull')){
     const next=clone(scene),i=find(next,d.key)
     if(!i)return
     const step=(opts.snap&&!e.altKey) ? .05 : .001
     const round=n=>clean(step*Math.round(n/step))
     if(d.k==='pull'){
       i.h=clamp(round(i.h-dy/(cam.unit*Math.max(.2,Math.cos(cam.el)))),i.kind==='wall'?.1:.02,20)
       reading='Altezza '+fmt(i.h)+' m'
     }else{
       const world=cam.ground(p)
       let x=round(world.x-d.world.x),y=round(world.y-d.world.y)
       if(opening(i)){
         const w=owner(next,i.id),a=along(w,i.at)
         i.at=clamp(round(projectWall(w,{x:a.x+x,y:a.y+y}).at),i.w/2,dist(w.a,w.b)-i.w/2)
         reading='Centro '+fmt(i.at)+' m'
       }else{
         if(opts.ortho||e.shiftKey){if(Math.abs(x)>Math.abs(y))y=0;else x=0}
         shift(i,x,y)
         reading='X '+fmt(x)+' m   Y '+fmt(y)+' m'
       }
     }
     d.issue=validate(next);ghost=d.issue?null:next
     if(d.issue)reading=d.issue
   }
   draw()
 }
 function pointerEnd(e){
   if(!fingers.has(e.pointerId))return
   fingers.delete(e.pointerId)
   if(gesture){if(!fingers.size)gesture=null;return}
   if(!drag)return
   const d=drag, next=ghost
   ghost=null;drag=null;reading=''
   if(e.type!=='pointerup'){
     if(d.created)draft=[]
     cursor=null;sync();return
   }
   if(drawing(d.k))pointAt(cursorAt(local(e),e))
   else if(d.k==='badPull')toast('Per estrudere seleziona un muro o un solido.')
   else if(d.k==='window'||d.k==='door')place(local(e),d.key)
   else if(d.k==='erase'&&!d.moved)remove(d.key)
   else if(d.k==='select'&&!d.moved){selected=d.key;sync()}
   else if(next)commit(next,d.key)
   else if(d.issue)toast(d.issue)
   else if(d.k==='move'&&!d.key)toast('Trascina un elemento della scena.')
   draw()
 }
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=pointerEnd
 canvas.onpointerleave=()=>{if(!drag){hover=null;if(!draft.length)cursor=null;draw()}}
 canvas.addEventListener('wheel',e=>{
   e.preventDefault();zoom(Math.exp(clamp(-e.deltaY*.0017,-.45,.45)),local(e))
 },{passive:false})

 function ask(next,modified=false){
   const issue=validate(next)
   if(issue)throw Error(issue)
   modal('Apri modello','<p>Aprire <strong>'+esc(next.name)+'</strong> al posto del disegno attuale?'+(scene!==saved?' Le modifiche non salvate andranno perse.':'')+'</p>','Apri',()=>replace(next,{modified}))
 }
 async function fileRead(file){
   if(!file)return
   try{
     if(file.name.toLowerCase().endsWith('.artecna')){choose(await leggiStanze(file));return}
     if(file.size>2e6)throw Error('Modello troppo grande.')
     const obj=JSON.parse(await file.text())
     if(obj?.formato==='ARTECNA-MODELLO-2')ask(obj.scene)
     else if(obj?.formato==='ARTECNA-STANZA-1'&&validRoom(obj.stanza))ask(fromRoom(obj.stanza),true)
     else throw Error('Scegli un file .artecna o un modello JSON del Quaderno 3D.')
   }catch(e){modal('File non aperto','<p>'+esc(e instanceof SyntaxError?'JSON non valido.':e.message)+'</p>')}
 }
 function snapshot(){
   const exportCanvas=document.createElement('canvas'),s=Math.min(3,3500/Math.max(cam.w,cam.h))
   exportCanvas.width=Math.round(cam.w*s);exportCanvas.height=Math.round((cam.h+40)*s)
   const context=exportCanvas.getContext('2d')
   context.scale(s,s);context.fillStyle='#fff';context.fillRect(0,0,cam.w,cam.h+40)
   context.save();context.beginPath();context.rect(0,0,cam.w,cam.h);context.clip()
   render(context,scene,cam,{...opts,grid:false})
   overlays(context,cam,{draft:[],ruler,selected:null,scene,dims:true})
   context.restore()
   context.fillStyle='#122f50';context.font='600 15px Inter, Arial'
   context.fillText('ARTECNA   /   '+scene.name+'    ·    '+(cam.plan?'Pianta':'Vista 3D'),14,cam.h+25,cam.w-28)
   exportCanvas.toBlob(blob=>{if(blob)save(blob,'ARTECNA-modello.png')})
 }
 function undo(redo=false){
   if(!redo&&draft.length){draft.pop();cursor=null;sync();return}
   const pop=redo?future:history
   if(!pop.length)return
   cancel();(redo?history:future).push(scene);scene=pop.pop();selected=null;sync()
 }
 function act(k){
   if(k==='undo'||k==='redo')return undo(k==='redo')
   if(k==='done')return finish()
   if(k==='apply')return precise()
   if(k==='open')return q('#cadFile').click()
   if(k==='rename')return modal('Rinomina disegno','<label>Nome<input id="cadNewName" maxlength="90" value="'+esc(scene.name)+'"></label>','Rinomina',()=>commit({...scene,name:q('#cadNewName').value.trim()}))
   if(k==='new')return modal('Nuovo disegno','<p>Inizia su una pianta vuota.'+(scene!==saved?' Le modifiche non salvate al disegno attuale andranno perse.':'')+'</p><label>Nome<input id="cadNewName" maxlength="90" value="Nuovo progetto"></label>','Crea disegno',()=>replace({name:q('#cadNewName').value.trim()||'Nuovo progetto',items:[]},{plan:true}))
   if(k==='save'){
     if(draft.length>1)return toast('Chiudi la forma o interrompi il tracciamento prima di salvare.')
     save(new Blob([JSON.stringify({formato:'ARTECNA-MODELLO-2',scene})],{type:'application/json'}),'ARTECNA-modello-3D.json')
     saved=scene;demo=false;sync();toast('Modello esportato sul dispositivo.');return
   }
   if(k==='png')return snapshot()
   if(k==='preview'){
     const r=toRoom(scene)
     if(!r||!validRoom(r))return modal('Vista arredata','<p>Per questa vista serve una stanza rettangolare da 1 a 18 m per lato con un pavimento e quattro muri uniformi, senza altri solidi. Per il disegno attuale puoi esportare la vista 3D con PNG.</p>')
     if(draft.length>1)return toast('Completa prima il tracciamento.')
     return preview(r)
   }
   if(k==='clear')selected=null
   if(k==='remove')return remove(selected)
   if(k==='duplicate'&&active()&&!opening(active())){
     const i=clone(active());i.id=id()
     for(const o of i.openings||[])o.id=id()
     shift(i,.35,.35)
     if(add([i],i.id))chooseTool('move')
     return
   }
   if(['snap','grid','ortho','cut'].includes(k))opts[k]=!opts[k]
   if(['plan','iso'].includes(k)){
     v.plan=k==='plan';v.az=.59;v.el=.55;cursor=null
     if(v.plan&&['pull','orbit'].includes(tool))tool='select'
     if(!v.plan&&['door','window'].includes(tool))tool='select'
     reframe()
   }
   if(k==='in'||k==='out'){zoom(k==='in'?1.2:1/1.2,{x:cam.w/2,y:cam.h/2});return}
   if(k==='fit'||k==='reset')reframe()
   sync()
 }
 root.onclick=e=>{
   const b=e.target.closest('button')
   if(!b||b.disabled)return
   if(b.dataset.tool)chooseTool(b.dataset.tool)
   if(b.dataset.act)act(b.dataset.act)
   if(b.dataset.id){
     cancel();tool='select';selected=b.dataset.id
     if(opening(active())&&!v.plan)opts.cut=false
     sync()
   }
   if(b.dataset.paint)change(selected,i=>{i.color=b.dataset.paint})
 }
 q('#cadFile').onchange=e=>{fileRead(e.target.files[0]);e.target.value=''}
 root.onchange=e=>{if(e.target.dataset.prop)prop(e.target)}
 input.onfocus=()=>input.select()
 function escape(){
   if(draft.length||tool!=='select'||selected||ruler){
     cancel();selected=null;tool='select';sync();return true
   }
   return false
 }
 document.addEventListener('keydown',e=>{
   if(root.hidden||q('#modal').open||e.isComposing)return
   const key=e.key.toLowerCase()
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
     else if(key==='s'){e.preventDefault();act('save')}
     return
   }
   if(e.altKey)return
   if(key==='escape'){e.preventDefault();escape();return}
   if(key==='enter'&&draft.length){e.preventDefault();finish();return}
   if((key==='delete'||key==='backspace')&&selected){e.preventDefault();remove(selected);return}
   if(/^[0-9.,-]$/.test(key)){e.preventDefault();input.focus();input.value=key;return}
   const found=Object.keys(tools).find(k=>tools[k][2].toLowerCase()===key)
   if(found){e.preventDefault();chooseTool(found)}
 })
 new ResizeObserver(draw).observe(canvas)
 sync()
 return {
   escape,
   importRoom:r=>replace(fromRoom(r),{modified:true}),
   applyRoom:r=>{const next=updateRoom(scene,r);const msg=validate(next);if(msg)throw Error(msg);cancel();tool='select';commit(next,null);reframe()},
   resume:()=>{root.hidden=false;sync();reframe()}
 }
}
