import {q,qa,esc,icon,btn,save,toast,modal,euroNum as fmt,dirty} from './ui.js'
import {unit as selectedUnit,parseLength,formatLength,lengthText,areaText} from './units.js'
import {leggiStanze} from './import-stanza.js'
let pianta,disegnaFallback
export const defaultRoom=()=>({nome:'Soggiorno',L:5.2,P:4.1,H:2.85,S:.16,aperture:[
 {tipo:'porta',lato:'ovest',centro:2.88,larghezza:.9,altezza:2.12,davanzale:0},
 {tipo:'finestra',lato:'nord',centro:3.78,larghezza:1.78,altezza:1.45,davanzale:.91}
],colore:'#f2ede4',pavimento:'rovere',arredi:true,taglio:true})
const walls=['nord','est','sud','ovest'],colors={'Avorio':'#f2ede4','Bianco':'#ffffff','Sabbia':'#e0c3a7','Salvia':'#a3b8a2','Carta da zucchero':'#a1bbd3','Terracotta':'#d18b70'}
const floors=['rovere','pietra','noce'],pavName=['Rovere','Pietra','Noce']
const titles={L:'Larghezza',P:'Profondità',H:'Altezza',S:'Spessore muri'}
let room=defaultRoom(),mode='3d',ready=false,engine,canvas,stage,anim,layout,phase='demo',dragStart,dragOpen,didDrag=false
const points=new Map()
const view={angle:.62,tilt:.52,zoom:1,inside:false}
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max))
const capital=s=>s[0].toUpperCase()+s.slice(1)
const valid=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max
const length=(r,a)=>['nord','sud'].includes(a.lato)?r.L:r.P
const unit=(key,label,value)=>'<label>'+label+'<span class="unit"><input id="dim'+key+'" type="text" data-metres="'+Number(value)+'" value="'+formatLength(value)+'" autocomplete="off" maxlength="24"><i>'+selectedUnit()+'</i></span></label>'
// Lascia intatte anche le misure importate più precise delle cifre visualizzate.
function readLength(key){
 const el=q('#dim'+key),original=Number(el.dataset.metres)
 return Number.isFinite(original)&&el.value===formatLength(original)?original:parseLength(el.value)
}
function setLength(key,value){
 const el=q('#dim'+key)
 el.value=formatLength(value);el.dataset.metres=String(value);el.nextElementSibling.hidden=false
}
function bindLengths(root){
 for(const el of qa(root+' .unit input')){
  const key=el.id.slice(3)
  el.onfocus=()=>el.select()
  el.addEventListener('input',()=>{
   delete el.dataset.metres
   el.nextElementSibling.hidden=/[a-z]/i.test(el.value)
  })
  el.onchange=()=>{
   const value=readLength(key)
   if(Number.isFinite(value)&&(root!=='#props'||q('#bad').hidden))setLength(key,value)
  }
 }
}
const toggle=(key,ic,label)=>'<button role="switch" class="toggle" id="check'+key+'"><span>'+icon(ic,18)+label+'</span><i></i></button>'
function error(r){
 if(!valid(r.L,1,18)||!valid(r.P,1,18))return 'Larghezza e profondità ammesse da '+formatLength(1)+' a '+lengthText(18)+'.'
 if(!valid(r.H,1.5,6))return 'Inserisci un’altezza compresa tra '+formatLength(1.5)+' e '+lengthText(6)+'.'
 if(!valid(r.S,.04,.8))return 'Lo spessore ammesso va da '+formatLength(.04)+' a '+lengthText(.8)+'.'
 if(!Array.isArray(r.aperture)||r.aperture.length>30)return 'Sono ammesse al massimo 30 aperture.'
 for(const [i,a] of r.aperture.entries()){
  if(!a||!walls.includes(a.lato)||!['porta','finestra'].includes(a.tipo))return 'Apertura non valida.'
  const t=capital(a.tipo)+' a '+a.lato
  if(!valid(a.larghezza,.25,18)||!valid(a.altezza,.25,6)||!valid(a.davanzale,0,6)||(a.tipo==='porta'&&a.davanzale!==0))return t+'. Controlla altezza, larghezza e quota da terra.'
  if(a.altezza+a.davanzale>r.H+.000001)return t+'. Il vano supera il soffitto.'
  if(!valid(a.centro,a.larghezza/2-.000001,length(r,a)-a.larghezza/2+.000001))return t+' fuori parete. Correggi il centro o la larghezza dell’apertura.'
  if(r.aperture.slice(0,i).some(b=>b.lato===a.lato&&Math.abs(a.centro-b.centro)<(a.larghezza+b.larghezza)/2-.000001))return 'Due aperture si sovrappongono sulla parete '+a.lato+'.'
 }
 return ''
}
function draw(){
 anim=null;if(q('#lab').hidden)return
 const plan=mode==='2d',c=plan?q('#plan'):canvas
 const scale=Math.min(2,window.devicePixelRatio||1,2400/Math.max(1,c.clientWidth))
 const w=Math.round(c.clientWidth*scale),h=Math.round(c.clientHeight*scale)
 if(!w||!h)return
 if(c.width!==w||c.height!==h){c.width=w;c.height=h}
 if(plan)layout=pianta(c,room,view.zoom)
 else if(engine)engine.draw(view)
 else if(!q('#backend').hidden && c.getContext('2d')) disegnaFallback(c,room,view.angle,view.tilt,view.zoom,view.inside)
 q('#zoomNum').textContent=Math.round(100*view.zoom)+'%'
 q('#north').style.transform='rotate('+(plan?0:-view.angle)+'rad)'
}
function request(){if(!anim)anim=requestAnimationFrame(draw)}
function loadView(){
 const plan=mode==='2d';q('#backend').hidden=plan||!!engine;view.inside=mode==='in'
 view.zoom=1;view.angle=view.inside?.52:.62;view.tilt=view.inside?.2:.52
 canvas.hidden=plan;q('#plan').hidden=!plan
 stage.classList.toggle('inside',view.inside)
 qa('[data-view]').forEach(b=>{b.classList.toggle('selected',b.dataset.view===mode);b.setAttribute('aria-pressed',String(b.dataset.view===mode))})
 q('#hint').innerHTML=icon(plan?'move':view.inside?'eye':'hand',16)+(plan?'Trascina un’apertura lungo la parete':view.inside?'Trascina per guardarti intorno':'Trascina per ruotare · Rotella per lo zoom')
 q('#checktaglio').disabled=mode!=='3d';q('#checkarredi').disabled=plan
 request()
}
function adjustZoom(factor){view.zoom=clamp(view.zoom*factor,.56,view.inside?1.95:2.8);request()}
function interact(c){
 const local=e=>{const b=c.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top}}
 const gap=()=>{const [a,b]=Array.from(points.values());return Math.hypot(a.x-b.x,a.y-b.y)}
 c.onpointerdown=e=>{
  if(e.button!==0)return;c.setPointerCapture(e.pointerId)
  points.set(e.pointerId,local(e));didDrag=false
  if(c===q('#plan')&&layout&&points.size===1){
   const {x,y}=local(e)
   dragOpen=layout.hits.find(h=>Math.abs(h.x-x)<=(h.dx?h.l/2+5:h.t/2+12)&&Math.abs(h.y-y)<=(h.dx?h.t/2+12:h.l/2+5))
   dragStart=local(e)
  }else dragOpen=null
 }
 c.onpointermove=e=>{
  const last=points.get(e.pointerId);if(!last)return
  const p=local(e),dist=points.size===2?gap():0;points.set(e.pointerId,p)
  if(dist>1){adjustZoom(gap()/dist);return}
  if(c===q('#plan')){
   if(!dragOpen)return
   const h=dragOpen,a={...room.aperture[h.i]}
   if(Math.hypot(p.x-dragStart.x,p.y-dragStart.y)<4&&!didDrag)return
   didDrag=true;a.centro=clamp(Math.round((h.dx?p.x-layout.ox:p.y-layout.oy)*100/layout.u)/100,a.larghezza/2,length(room,a)-a.larghezza/2)
   const r={...room,aperture:room.aperture.map((b,i)=>i===h.i?a:b)}
   if(!error(r)){room=r;dirty.add('room');request()}
   return
  }
  view.angle-=(p.x-last.x)*.008
  view.tilt=clamp(view.tilt+(p.y-last.y)*.007*(view.inside?-1:1),view.inside?-1.24:.06,view.inside?1.24:1.535)
  request()
 }
 c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{
  if(!points.has(e.pointerId))return
  points.delete(e.pointerId);if(dragOpen){const h=dragOpen;dragOpen=null;if(didDrag)refresh();else if(e.type==='pointerup')editOpening(h.i)}
 }
 c.addEventListener('wheel',e=>{e.preventDefault();adjustZoom(Math.exp(clamp(-e.deltaY*.0015,-.35,.35)))},{passive:false})
 c.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','+','-','Home'].includes(e.key))return;e.preventDefault()
  if(e.key==='Home')loadView()
  if(e.key==='+'||e.key==='-')adjustZoom(e.key==='+'?1.15:1/1.15)
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')view.angle+=e.key==='ArrowLeft'?-.13:.13
  if(e.key==='ArrowDown'||e.key==='ArrowUp')view.tilt=clamp(view.tilt+(e.key==='ArrowUp'?.09:-.09),view.inside?-1.24:.06,1.48)
  request()
 }
}
function refresh(newState,fields=false,mark=true){
 if(newState)room=newState
 if(mark)dirty.add('room')
 q('#titleRoom').textContent=room.nome
 q('#origin').textContent=phase==='demo'?'Esempio':phase==='import'?'Dal Quaderno':'Stanza · Vista arredata'
 q('#metrics').innerHTML=[['Pavimento',areaText(room.L*room.P)],['Volume',fmt(room.H*room.L*room.P)+' m³']].map(([label,value])=>'<div><span class="label">'+label+'</span><strong>'+value+'</strong></div>').join('')
 if(fields){
  q('#props').innerHTML=Object.entries(titles).map(([k,t])=>unit(k,t,room[k])).join('')
  q('#bad').hidden=true
  bindLengths('#props')
  qa('#props input').forEach(el=>{
   el.oninput=()=>{
    const r={...room};for(const k of Object.keys(titles))r[k]=readLength(k)
    const problem=error(r);q('#bad').textContent=problem+' La vista conserva le ultime misure valide.';q('#bad').hidden=!problem
    qa('#props input').forEach(f=>f.setAttribute('aria-invalid',String(!!problem&&el===f)))
    if(!problem)refresh(r)
   }
   el.onkeydown=e=>{if(e.key==='Enter')el.blur();if(e.key==='Escape')refresh(null,true,false)}
  })
 }
 q('#openRows').innerHTML=room.aperture.map((a,i)=>'<button class="opening" data-opening="'+i+'"><span class="row">'+icon(a.tipo==='porta'?'door-open':'panels-top-left')+'<span>'+capital(a.tipo)+'</span></span><span class="row"><span class="muted">'+formatLength(a.larghezza)+' × '+lengthText(a.altezza)+'</span>'+icon('chevron-right',16)+'</span></button>').join('')||'<p class="muted">Nessuna apertura inserita.</p>'
 qa('[data-opening]').forEach(el=>el.onclick=()=>editOpening(+el.dataset.opening))
 qa('[data-color]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.color===room.colore)))
 qa('[data-floor]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.floor===room.pavimento)))
 for(const k of ['arredi','taglio'])q('#check'+k).setAttribute('aria-checked',String(room[k]))
 q('#nameCol').textContent=Object.keys(colors).find(k=>colors[k]===room.colore)
 engine?.build(room);request()
}
function editOpening(idx=-1){
 const fresh=idx<0
 const a=fresh?{lato:walls.find(l=>!room.aperture.some(b=>b.lato===l))||'nord',tipo:'porta',larghezza:.8,altezza:Math.min(room.H,2.1),davanzale:0}:room.aperture[idx]
 if(fresh)a.centro=length(room,a)/2
 const select=(k,label,list)=>'<label>'+label+'<select id="'+k+'">'+list.map(x=>'<option value="'+x+'" '+(a[k]===x?'selected':'')+'>'+capital(x)+'</option>').join('')+'</select></label>'
 modal(fresh?'Aggiungi apertura':'Modifica apertura','<div class="measure">'+select('tipo','Tipo',['porta','finestra'])+select('lato','Parete',walls)+unit('w','Larghezza',a.larghezza)+unit('h','Altezza',a.altezza)+unit('u','Centro del vano',a.centro)+unit('s','Davanzale',a.davanzale)+'<p class="muted" id="offset"></p></div><p class="error" role="alert" id="opError"></p>'+(fresh?'':'<button id="deleteOp" style="color:#a03922">'+icon('trash-2',17)+'Elimina apertura</button>'),'Applica',()=>{
  const b={tipo:q('#tipo').value,lato:q('#lato').value,larghezza:readLength('w'),altezza:readLength('h'),centro:readLength('u'),davanzale:q('#tipo').value==='porta'?0:readLength('s')}
  const r={...room,aperture:fresh?[...room.aperture,b]:room.aperture.map((v,i)=>i===idx?b:v)}
  const msg=error(r);if(msg){q('#opError').textContent=msg;return false}refresh(r,true)
 })
 bindLengths('#modal')
 const help=()=>{const lato=q('#lato').value;q('#offset').textContent='Parete di '+lengthText(length(room,{lato}))+'. Misura il centro '+(['nord','sud'].includes(lato)?'da ovest verso est.':'da nord verso sud.')}
 q('#dims').disabled=a.tipo==='porta';help()
 q('#tipo').onchange=()=>{const windowType=q('#tipo').value==='finestra';q('#dims').disabled=!windowType;setLength('s',windowType?0.9:0);setLength('h',windowType?1.3:2.1)}
 q('#lato').onchange=()=>{setLength('u',length(room,{lato:q('#lato').value})/2);help()}
 if(!fresh)q('#deleteOp').onclick=()=>modal('Elimina apertura','<p>Rimuovere il vano dalla parete '+a.lato+' del modello?</p>','Elimina',()=>refresh({...room,aperture:room.aperture.filter((v,i)=>idx!==i)},true))
}
function snapshot(){
 if(!q('#bad').hidden)return toast('Correggi le misure evidenziate prima di esportare.')
 draw()
 const source=mode==='2d'?q('#plan'):canvas,img=document.createElement('canvas'),s=Math.max(1,1350/source.width)
 img.width=Math.round(source.width*s);img.height=Math.round(source.height*s)+125
 const ctx=img.getContext('2d');ctx.fillStyle='#eff4f9';ctx.fillRect(0,0,img.width,img.height);ctx.drawImage(source,0,0,img.width,img.height-125)
 ctx.fillStyle='white';ctx.fillRect(0,img.height-125,img.width,125)
 const logo=q('#top img');if(logo?.naturalWidth)ctx.drawImage(logo,30,img.height-94,188,63)
 ctx.fillStyle='#153657';ctx.font='bold 30px Inter,Arial';ctx.fillText(room.nome,260,img.height-71,img.width-320)
 ctx.font='23px Inter,Arial';ctx.fillText(formatLength(room.L)+' × '+lengthText(room.P)+'    ·    h '+lengthText(room.H)+'    ·    '+areaText(room.L*room.P)+'    ·    Vista indicativa',260,img.height-32,img.width-320)
 img.toBlob(blob=>{if(blob)save(blob,'ARTECNA-'+mode+'.png')})
}
function replace(r,from){phase=from;mode='3d';refresh(r,true,false);dirty.delete('room');loadView()}
async function readFile(file){
 if(!file)return
 try{
  if(file.name.toLowerCase().endsWith('.json')){
   if(file.size>50000)throw Error('Modello troppo grande.')
   const {formato,stanza:s}=JSON.parse(await file.text())
   if(formato!=='ARTECNA-STANZA-1'||!s||typeof s.nome!=='string'||s.nome.length>90||!floors.includes(s.pavimento)||!Object.values(colors).includes(s.colore)||typeof s.arredi!=='boolean'||typeof s.taglio!=='boolean'||error(s))throw Error('File modello non valido. Usa una stanza salvata dal Quaderno 3D.')
   modal('Riapri modello','<p>Aprire '+esc(s.nome)+' al posto del modello corrente?</p>','Apri',()=>replace(s,'local'));return
  }
  scegliStanza(await leggiStanze(file))
 }catch(e){modal('File non aperto','<p>'+esc(e instanceof SyntaxError?'Verifica il formato del file selezionato.':e.message)+'</p>')}
}
export function scegliStanza({stanze,avvisi},onSelect,comeNuovo=false) {
  const warnings=avvisi.map(v=>'<p class="warn">'+esc(v)+'</p>').join('')
  if(!stanze.length){modal('Verifica la pianta',warnings);return}
  const choice=stanze.map((s,i)=>'<option value="'+i+'">'+esc(s.nome)+' · '+formatLength(s.L)+' × '+lengthText(s.P)+' · '+s.aperture.length+' aperture</option>').join('')
  modal('Dal Quaderno al 3D','<p>Seleziona un ambiente. Il Quaderno originale resta invariato. '+(comeNuovo?'La stanza diventerà un nuovo disegno nel sopralluogo.':'La stanza scelta sostituirà il modello aperto.')+'</p><label>Stanza<select id="roomChoice">'+choice+'</select></label><p class="muted" style="margin-top:14px">Altezze, spessore e davanzali sono valori proposti. Confermali o correggili. Potrai regolare i singoli vani dal disegno.</p><div class="measure">'+unit('iH','Altezza stanza',2.8)+unit('iS','Spessore muri',.15)+unit('iD','Altezza porte',2.1)+unit('iF','Altezza finestre',1.3)+unit('iA','Davanzali',.9)+'</div>'+warnings+'<p class="error" role="alert" id="importError"></p>','Conferma e apri',()=>{
    const v=k=>readLength('i'+k),s=stanze[+q('#roomChoice').value]
    const r={...defaultRoom(),...s,arredi:false,H:v('H'),S:v('S'),aperture:s.aperture.map(a=>({...a,altezza:a.tipo==='porta'?v('D'):v('F'),davanzale:a.tipo==='porta'?0:v('A')}))}
    const msg=error(r);if(msg){q('#importError').textContent=msg;return false}if(onSelect)return onSelect(r)
    replace(r,'import');dirty.add('room')
  })
  bindLengths('#modal')
}
function newRoom(){
 modal('Nuova stanza','<p>Parti da una pianta rettangolare vuota. Il nuovo modello sostituirà quello aperto.</p><label>Nome della stanza<input id="newName" maxlength="70" value="Stanza"></label><div class="measure" style="margin-top:16px">'+Object.entries(titles).map(([k,t])=>unit('start'+k,t,({L:4,P:3,H:2.7,S:.12})[k])).join('')+'</div><p id="newError" class="error" role="alert"></p>','Crea stanza',()=>{
   const r={...defaultRoom(),nome:q('#newName').value.trim()||'Stanza',aperture:[],arredi:false}
   for(const k of Object.keys(titles))r[k]=readLength('start'+k)
   const msg=error(r);if(msg){q('#newError').textContent=msg;return false}
   replace(r,'local');dirty.add('room');mode='2d';loadView()
 })
 bindLengths('#modal')
}
function setUp(){
 const lab=q('#lab')
 lab.innerHTML=`<section id="stage" aria-label="Vista della stanza">
 <canvas id="scene" tabindex="0" aria-label="Modello 3D. Trascina per ruotare o usa i tasti freccia."></canvas>
 <canvas id="plan" tabindex="0" aria-label="Pianta in scala. Trascina le aperture o modificale dal pannello." hidden></canvas>
 <div class="stageTop"><div class="switch float">${[['2d','layout-dashboard','Pianta 2D'],['3d','box','Vista 3D'],['in','footprints','Interno']].map(([v,ic,title])=>'<button data-view="'+v+'">'+icon(ic,17)+title+'</button>').join('')}</div>
 <div class="float">${btn('newRoom','plus','Nuova stanza')}${btn('inputFile','folder-open','Apri Quaderno o modello')}${btn('snap','camera','Scarica immagine PNG')}<span class="line"></span>${btn('expand','maximize','Espandi vista')}</div></div>
 <div class="stageBottom"><button id="orbit" aria-label="Orienta a nord" title="Orienta a nord"><span id="north"><b>N</b></span></button><span id="hint" class="hint"></span><div class="float">${btn('minus','minus','Riduci')}<button id="zoomNum" title="Zoom al 100%" aria-label="Zoom al 100%">100%</button>${btn('plus','plus','Ingrandisci')}<span class="line"></span>${btn('home','scan','Centra vista')}</div></div>
 <small id="backend" hidden>Vista semplificata</small>
 </section>
 <aside id="inspector" aria-label="Proprietà della stanza">
 <section class="roomHead"><div><p class="minihead" id="origin"></p><div class="spread"><h1 id="titleRoom"></h1>${btn('rename','pen-line','Rinomina stanza','tiny')}</div></div><div id="metrics"></div></section>
 <section><h3>${icon('ruler',19)}Misure interne</h3><div id="props"></div><p hidden id="bad" role="alert"></p></section>
 <section><div class="spread" style="margin-bottom:13px"><h3 style="margin:0">${icon('door-open',19)}Aperture</h3><button id="add">${icon('plus',16)}Aggiungi</button></div><div id="openRows"></div></section>
 <section><h3>${icon('swatch-book',19)}Finiture</h3>
 <div class="spread"><label>Pareti</label><span class="muted" id="nameCol"></span></div>
 <div id="finish">${Object.entries(colors).map(([n,col])=>'<button aria-label="'+n+'" title="'+n+'" data-color="'+col+'" class="swatch" style="--sw:'+col+'"></button>').join('')}</div>
 <label>Pavimento</label><div class="materials">${floors.map((s,i)=>'<button data-floor="'+s+'"><span class="sample '+s+'"></span>'+pavName[i]+'</button>').join('')}</div></section>
 <section>${toggle('arredi','armchair','Arredi di esempio')}${toggle('taglio','layers-2','Pareti in sezione')}<p class="muted">Arredi indicativi, senza verifica degli ingombri.</p></section>
 <section class="io"><button class="primary full" id="saveModel">${icon('save',18)}Salva modello</button><button class="plain full" id="openModel">${icon('folder-open',18)}Apri Quaderno o modello</button><button class="plain full" id="blank">${icon('plus',17)}Nuova stanza</button><button class="plain full" id="reset">${icon('rotate-ccw',17)}Ripristina esempio</button>
 <p class="muted full">Salva la stanza in un file JSON sul dispositivo. Puoi riaprirlo qui o importare una pianta rettangolare calibrata da un file .artecna.</p></section>
 </aside><input type="file" id="filePick" hidden accept=".artecna,.json">`
 stage=q('#stage');canvas=q('#scene');interact(canvas);interact(q('#plan'))
 qa('[data-view]').forEach(el=>el.onclick=()=>{mode=el.dataset.view;loadView()})
 qa('[data-color]').forEach(el=>el.onclick=()=>refresh({...room,colore:el.dataset.color}))
 qa('[data-floor]').forEach(el=>el.onclick=()=>refresh({...room,pavimento:el.dataset.floor}))
 for(const k of ['arredi','taglio'])q('#check'+k).onclick=()=>refresh({...room,[k]:!room[k]})
 q('#newRoom').onclick=newRoom; q('#blank').onclick=newRoom; q('#add').onclick=()=>editOpening()
 q('#zoomNum').onclick=()=>{view.zoom=1;request()}
 q('#orbit').onclick=()=>{view.angle=0;request()};q('#home').onclick=loadView
 q('#plus').onclick=()=>adjustZoom(1.16);q('#minus').onclick=()=>adjustZoom(1/1.16)
 q('#snap').onclick=snapshot
 q('#expand').onclick=()=>{const on=lab.classList.toggle('expanded'),b=q('#expand');b.innerHTML=icon(on?'minimize':'maximize');b.title=on?'Riduci vista':'Espandi vista';b.setAttribute('aria-label',b.title);request()}
 window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!q('#modal').open&&lab.classList.contains('expanded'))q('#expand').click()})
 q('#rename').onclick=()=>modal('Rinomina stanza','<label>Nome<input id="newTitle" maxlength="90" value="'+esc(room.nome)+'"></label>','Rinomina',()=>{const n=q('#newTitle').value.trim();if(!n)return false;refresh({...room,nome:n})})
 q('#saveModel').onclick=()=>{if(!q('#bad').hidden)return toast('Correggi le misure evidenziate prima di salvare.');save(new Blob([JSON.stringify({formato:'ARTECNA-STANZA-1',stanza:room},null,2)],{type:'application/json'}),'ARTECNA-stanza-3D.json');dirty.delete('room');toast('Modello esportato. Usa Apri Quaderno o modello per ricaricarlo.')}
 q('#inputFile').onclick=q('#openModel').onclick=()=>q('#filePick').click()
 q('#filePick').onchange=e=>{readFile(e.target.files[0]);e.target.value=''}
 q('#reset').onclick=()=>modal('Ripristina esempio','<p>La stanza di esempio sostituirà quella aperta. Scarica prima il modello se vuoi conservarlo.</p>','Ripristina',()=>replace(defaultRoom(),'demo'))
 new ResizeObserver(request).observe(stage)
 refresh(null,true,false);loadView()
}
function activateFallback(){
 const temp=canvas.cloneNode();canvas.replaceWith(temp);canvas=temp;interact(canvas);engine=null;q('#backend').hidden=mode==='2d';request()
}
export async function start(){
 if(ready){request();return}
 // Pianta e vista arredata sono indipendenti dall'editor dei muri.
 const [plan,canvas2d]=await Promise.all([import('./plan.js'),import('./canvas3d.js')])
 pianta=plan.pianta;disegnaFallback=canvas2d.disegnaFallback
 ready=true;setUp()
 try{
  const c=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'low-power'})
  if(!c){activateFallback();return}
  const {creaScena}=await import('./model.js')
  engine=creaScena(canvas,c);q('#backend').hidden=true;engine.build(room);draw()
  canvas.addEventListener('webglcontextlost',activateFallback,{once:true})
 }catch(e){console.warn('Vista semplificata',e);activateFallback()}
}

export function validRoom(s){
  return !!s && typeof s.nome==='string' && s.nome.length<=90 && floors.includes(s.pavimento)
    && Object.values(colors).includes(s.colore) && typeof s.arredi==='boolean'
    && typeof s.taglio==='boolean' && !error(s)
}
export async function showRoom(r){
  await start()
  replace(r,'local')
}
export function currentRoom(){
  return q('#bad').hidden ? room : null
}
