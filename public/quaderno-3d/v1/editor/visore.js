import { ingombro, direzioneInterna } from './visore-mondo.js'
import { creaMotore } from './visore-ray.js'
import {pannelloLuci,strumentiVisore,luciVista,parametriVisore} from './visore-strumenti.js'
import { lengthText } from '../units.js'
import { save, esc, toast } from '../ui.js'

const {sin,cos,max,min,tan,atan,PI}=Math
const rad=PI/180,TAU=PI*2
const clamp=(v,l,h)=>max(l,min(v,h))
const decimal=x=>x.toLocaleString('it-IT',{maximumFractionDigits:2})
const modes={perspective:'Prospettiva',iso:'Assonometria',walk:'Cammina'}
const scenes=new WeakMap()

export function inquadratura(box,options={}){
  const walk=options.mode==='walk',section=options.mode==='section'
  const axis=section?(box.lo[2]+box.size[2]*.55):null
  const sun=Number.isFinite(options.sun)?options.sun:-124*rad
  return {
    ...luciVista(),
    projection:walk?'walk':options.mode==='iso'?'iso':'perspective',
    az:(walk?box.walkAz:null)??options.az??.59,el:walk?.08:options.el??.56,
    target:[...box.center],origin:[box.interno[0],box.interno[1],box.interno[2]+1.6],
    eye:1.6,zoom:1,cut:!walk&&!section&&options.section==null&&options.cut!==false,
    section:walk?null:options.section??axis,light:.93,sky:1,altitude:47*rad,
    direction:Math.atan2(sin(sun),cos(sun)),shadows:true
  }
}
export function cameraView(cfg,box,ratio){
  const {az,el,zoom,target,projection}=cfg
  const walk=projection==='walk',ortho=projection==='iso'
  const fov=walk?1.14:.67
  const half=tan(fov*.5)
  const d=1.05*box.radius/sin(atan(half*min(1,ratio)))
  const origin=walk?cfg.origin:[target[0]+sin(az)*cos(el)*d,target[1]+cos(az)*cos(el)*d,target[2]+sin(el)*d]
  return {...cfg,ortho,origin,span:2.1*box.radius/min(1,ratio)/zoom,tan:half/zoom}
}
export function verificaVista(v){
  const xyz=a=>Array.isArray(a)&&a.length===3&&a.every(k=>Number.isFinite(k)&&Math.abs(k)<1e4)
  const inRange=(k,a,b)=>Number.isFinite(v[k])&&a<=v[k]&&v[k]<=b
  return !!v&&typeof v==='object'&&Object.hasOwn(modes,v.projection)&&xyz(v.origin)&&xyz(v.target)
    &&inRange('eye',.2,10)&&inRange('az',-1e4,1e4)&&inRange('el',-PI/2,PI/2)
    &&inRange('zoom',.3,8)&&inRange('light',0,4)&&inRange('sky',0,4)
    &&inRange('direction',-PI,PI)&&inRange('altitude',0,PI/2)
    &&parametriVisore(v)
    &&(v.section===null||inRange('section',-500,500))&&typeof v.shadows==='boolean'&&typeof v.cut==='boolean'
}

// Filtro bilaterale leggero: conserva i bordi ad alto contrasto e attenua la grana del campionamento.
function finishFrame(ctx,w,h){
  const frame=ctx.getImageData(0,0,w,h),pixels=frame.data,source=pixels.slice()
  const offsets=[-w-1,-w,-w+1,-1,1,w-1,w,w+1].map(n=>n*4)
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=4*(y*w+x)
    const r=source[i],g=source[i+1],b=source[i+2]
    let sr=0,sg=0,sb=0,sum=1.8
    for(let k=0;k<8;k++){
      const p=i+offsets[k]
      const dr=source[p]-r,dg=source[p+1]-g,db=source[p+2]-b
      const wt=max(0,1-(dr*dr+dg*dg+db*db)/4400)
      sr+=dr*wt;sg+=dg*wt;sb+=db*wt;sum+=wt
    }
    pixels[i]=r+sr/sum;pixels[i+1]=g+sg/sum;pixels[i+2]=b+sb/sum
  }
  ctx.putImageData(frame,0,0)
}

function coda(canvas,scene,progress){
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
  const slots=[]
  let job=null,serial=0,closed=false
  const stop=()=>{job=null}
  const finish=()=>{closed=true;stop();for(const slot of slots)slot.worker?.terminate()}
  function receive(slot,data){
    slot.busy=false
    if(closed||!job)return
    if(job.id===data.id){
      if(data.error){
        stop();progress('error',data.error);return
      }
      const {width:w,height:h}=job
      // Durante i movimenti mantieni a video il fotogramma precedente.
      // Solo i render lunghi mostrano l'avanzamento per fasce.
      if(!job.done){
        if(job.mode!==2)job.frame=new ImageData(w,h)
        else{
          const aux=document.createElement('canvas')
          aux.width=w;aux.height=h;aux.getContext('2d').drawImage(canvas,0,0,w,h)
          canvas.width=w;canvas.height=h;ctx.drawImage(aux,0,0)
        }
      }
      const end=data.last-data.first
      if(job.frame)job.frame.data.set(data.bytes,4*w*data.first)
      else ctx.putImageData(new ImageData(data.bytes,w,end),0,data.first)
      job.done+=end
      const complete=job.done===h
      if(complete&&job.frame){
        if(canvas.width!==w)canvas.width=w
        if(canvas.height!==h)canvas.height=h
        ctx.putImageData(job.frame,0,0)
      }
      if(complete&&job.mode===2)finishFrame(ctx,w,h)
      const snapshot=job
      if(complete)job=null
      progress(complete?'complete':'busy',snapshot.done/h,snapshot)
      if(complete)return
    }
    dispatch(slot)
  }
  function dispatch(slot){
    if(closed||!job||slot.busy||job.cursor>=job.height)return
    const {id,width,height,config,samples,mode}=job
    const first=job.cursor
    const n=max(1,Math.ceil((mode===2?15000:10000)/(width*samples)))
    const last=job.cursor=min(height,first+n)
    const data={first,last,width,height,id,mode,samples}
    if(slot.id!==id){
      data.scene=scene;slot.id=id
      // I fotogrammi durante l'orbita condividono le stesse foto.
      const {foto,...camera}=config
      data.config=camera
      if(slot.foto!==foto){data.foto=foto;slot.foto=foto}
    }
    slot.busy=true
    if(slot.worker){slot.worker.postMessage(data);return}
    // Nei browser che non consentono worker, rilascia il controllo tra le strisce.
    setTimeout(()=>{
      if(closed)return
      if(job?.id!==id){slot.busy=false;dispatch(slot);return}
      try{
        if(data.scene)slot.engine=creaMotore(scene,config)
        receive(slot,{id,first,last,bytes:slot.engine.rows(width,height,first,last,samples,mode)})
      }catch(err){receive(slot,{id,error:err.message})}
    },0)
  }
  const maxThreads=clamp((navigator.hardwareConcurrency||4)-1,1,3)
  for(let i=0;i<maxThreads;i++){
    const slot={id:-1,busy:false}
    try{
      const worker=slot.worker=new Worker(new URL('./visore-worker.js',import.meta.url),{type:'module'})
      worker.onmessage=e=>receive(slot,e.data)
      worker.onerror=e=>{
        e.preventDefault()
        worker.terminate();slot.worker=null;slot.id=-1;slot.busy=false
        if(job)run(job.config,job.width,job.height,job.samples,job.mode)
      }
    }catch{slot.worker=null}
    slots.push(slot)
    if(!slot.worker)break
  }
  function run(config,width,height,samples,mode){
    job={id:++serial,width,height,config,samples,mode,cursor:0,done:0}
    slots.forEach(dispatch)
  }
  return {run,finish,stop}
}

const range=(key,title,start,end,step=1)=>'<label class="v-range">'+title+' <output data-read="'+key+'"></output><input type="range" min="'+start+'" max="'+end+'" step="'+step+'" data-v="'+key+'"></label>'
const toggle=(key,name)=>'<label class="v-flag"><input type="checkbox" data-v="'+key+'">'+name+'</label>'
const button=(key,name,cls='')=>'<button type="button" class="'+cls+'" data-az="'+key+'">'+name+'</button>'
function markup(scene,box){
  return '<div class="v-head"><span class="v-symbol">3D</span><strong>'+esc(scene.name)+'</strong><span>Visualizzazione</span>'+button('close','Torna al disegno','v-white')+'</div>'+
    '<div class="v-stage"><canvas tabindex="0" aria-label="Anteprima tridimensionale con luci e ombre"></canvas>'+
    '<div class="v-switch">'+Object.entries(modes).map(([m,t])=>button(m,t)).join('')+'</div>'+
    '<div class="v-actions">'+button('minus','−')+button('center','Centra')+button('plus','+')+'</div>'+
    '<div class="v-pad" hidden>'+button('avanti','Avanti')+button('sinistra','Sinistra')+button('indietro','Indietro')+button('destra','Destra')+'</div>'+
    '<div class="v-bar" role="status"><span>Preparo il modello…</span><progress max="1" value="0"></progress></div></div>'+
    '<aside class="v-controls" aria-label="Controlli del visore">'+
    '<section><h2>Rendering</h2><p class="v-hint"></p><label>Qualità<select data-v="quality"><option value="800">Bozza · 800 px · 3 campioni</option><option value="1440" selected>Fine · 1.440 px · 8 campioni</option><option value="2160">Alta · 2.160 px · 16 campioni</option></select></label>'+
    '<div class="v-buttons">'+button('render','Avvia render','v-primary')+button('png','Scarica PNG')+'</div></section>'+
    '<section><h2>Inquadratura</h2>'+range('zoom','Zoom',30,800,5)+'<div class="v-eye">'+range('eye','Altezza occhi',.3,4,.05)+'</div>'+
    toggle('cut','Abbassa muri anteriori')+toggle('clip','Sezione orizzontale')+
    '<div class="v-section">'+range('section','Quota di taglio',Math.floor(box.lo[2]*100)/100,Math.ceil(box.hi[2]*100)/100,.01)+'</div></section>'+
    '<section><h2>Sole e ambiente</h2>'+toggle('shadows','Ombre proiettate')+
    range('direction','Direzione',-180,180)+range('altitude','Elevazione',2,90)+
    range('light','Luce solare',0,250,5)+range('sky','Luce ambiente',0,220,5)+'</section>'+
    pannelloLuci()+
    '<section><h2>Scene fotocamera</h2><p>Salva fino a 20 punti di vista. Scarica le scene per riaprirle dopo aver chiuso il Quaderno.</p>'+
    '<label>Nome vista<input type="text" maxlength="48" data-v="name" placeholder="Ingresso"></label>'+button('store','Memorizza vista')+
    '<div class="v-views"></div><div class="v-buttons">'+button('export','Scarica scene')+button('import','Apri scene')+'</div><input hidden type="file" accept=".json" data-v="file"></section></aside>'
}


export function apriVisore(scene,options={}){
  const box=ingombro(scene)
  // Passa al worker la sola geometria. Il PDF calibrato e gli appunti
  // non servono al visore né al confronto fra fasi.
  const modello={items:scene.items,confronto:{items:options.confronto?.items||scene.items}}
  if(!box){toast('Disegna prima un muro, un pavimento o un solido.');return}
  if(document.querySelector('#visore3d[open]'))return
  box.walkAz=direzioneInterna(scene,box.interno)
  const dialog=document.createElement('dialog')
  dialog.id='visore3d';dialog.setAttribute('aria-label','Visore e rendering')
  dialog.innerHTML=markup(scene,box)
  document.body.append(dialog)
  const q=k=>dialog.querySelector(k)
  const get=k=>q('[data-v="'+k+'"]'),btn=k=>q('[data-az="'+k+'"]')
  const canvas=q('canvas'),bar=q('.v-bar span'),progress=q('progress')
  const pointers=new Map()
  const key=options.sceneKey&&typeof options.sceneKey==='object'?options.sceneKey:scene
  const views=scenes.get(key)||[]
  scenes.set(key,views)
  let cfg=inquadratura(box,options),rendering=false,coarse=false,again=false,wait=0,settled=false
  let started=false,auto=options.mode==='render',movement=null,rotation=false
  const during=q('.v-stage')
  const previous=document.body.style.overflow
  dialog.showModal();document.body.style.overflow='hidden'
  function instruction(){
    return cfg.projection==='walk'
      ?'Trascina per guardarti intorno. Usa W A S D o i comandi sul modello per camminare.'
      :'Trascina per ruotare. Usa due dita o la rotella per lo zoom. Maiusc e trascinamento spostano la vista.'
  }
  function feedback(label,percent){
    bar.textContent=label
    progress.hidden=percent==null
    if(percent!=null)progress.value=percent
  }
  function publishing(on){
    rendering=on
    btn('render').textContent=on?'Interrompi':'Avvia render'
    btn('png').disabled=on||!settled
    btn('render').classList.toggle('v-stop',on)
  }
  function updateViews(){
    q('.v-views').innerHTML=views.map(({name},i)=>'<div><button data-load="'+i+'">'+esc(name)+'</button><button data-remove="'+i+'" title="Rimuovi vista" aria-label="Rimuovi vista '+(i+1)+'">×</button></div>').join('')
    btn('export').disabled=!views.length;btn('store').disabled=views.length>=20
  }
  function sync(){
    strumenti.sync()
    for(const mode of Object.keys(modes))btn(mode).setAttribute('aria-pressed',String(mode===cfg.projection))
    const walk=cfg.projection==='walk'
    q('.v-hint').textContent=instruction()
    q('.v-pad').hidden=!walk;q('.v-eye').hidden=!walk
    q('.v-section').hidden=cfg.section===null
    for(const k of ['cut','clip','shadows'])get(k).checked=k==='clip'?cfg.section!==null:cfg[k]
    for(const k of ['light','sky','altitude','direction','eye','section','zoom']){
      const angular=['altitude','direction'].includes(k)
      const length=['section','eye'].includes(k)
      const val=length?(cfg[k]??box.hi[2]):Math.round(angular?cfg[k]/rad:cfg[k]*100)
      get(k).value=val
      const shown=length?lengthText(val):decimal(val)+(angular?'°':'%')
      q('[data-read="'+k+'"]').textContent=shown
      get(k).setAttribute('aria-valuetext',shown)
    }
  }

  const strumenti=strumentiVisore(dialog,key,modello,box,()=>cfg,r=>cameraView(cfg,box,r),redraw)
  const queue=coda(canvas,modello,(type,percent,job)=>{
    if(!dialog.open)return
    if(type==='error'){
      coarse=false;settled=false;publishing(false)
      feedback('Visualizzazione interrotta. '+percent);return
    }
    const full=job.mode===2
    if(type==='busy'){
      if(full)feedback('Rendering · '+Math.floor(percent*100)+'%',percent)
      return
    }
    if(!full&&coarse){
      coarse=false
      if(again){again=false;begin(0);return}
      if(auto){auto=false;begin(2);return}
    }
    settled=true;publishing(false)
    const dimensions=job.width+' × '+job.height
    feedback(full?'Render pronto · '+dimensions:'Anteprima · '+dimensions)
  })
  function begin(mode){
    if(!dialog.open)return
    const ratio=clamp(during.clientWidth/max(1,during.clientHeight),.4,3.8)
    const size=+get('quality').value
    const side=mode===0?245:mode===1?clamp(max(during.clientWidth,during.clientHeight),460,1024):size
    const width=Math.round(side*min(1,ratio)),height=Math.round(side/max(1,ratio))
    const samples=mode===2?(size===800?3:size===1440?8:16):1
    settled=false;coarse=mode===0;again=false
    publishing(mode===2)
    if(rendering){
      clearTimeout(wait)
      feedback('Rendering · 0%',0)
    }else if(mode===1)feedback('Affino l’anteprima…')
    queue.run({...cameraView(cfg,box,ratio),foto:strumenti.foto()},width,height,samples,mode)
  }
  function redraw(){
    if(!dialog.open)return
    if(started)auto=false
    started=true
    clearTimeout(wait)
    if(coarse)again=true
    else begin(0)
    wait=setTimeout(()=>{if(!rendering&&!auto)begin(1)},340)
  }
  function mode(name){
    if(cfg.projection===name)return
    if(name==='walk'){
      cfg.cut=false;cfg.section=null;cfg.el=.08;cfg.az=box.walkAz??cfg.az
      cfg.origin=[box.interno[0],box.interno[1],box.interno[2]+cfg.eye]
    }else if(cfg.projection==='walk'){
      cfg.el=.55;cfg.cut=true
    }
    cfg.projection=name;cfg.zoom=1
    sync();redraw()
  }
  function zoom(k){cfg.zoom=clamp(cfg.zoom*k,.3,8);sync();redraw()}
  function walk(x,y){
    const c=cos(cfg.az),s=sin(cfg.az)
    cfg.origin[0]=clamp(cfg.origin[0]+x*c-y*s,box.lo[0]-10,box.hi[0]+10)
    cfg.origin[1]=clamp(cfg.origin[1]-x*s-y*c,box.lo[1]-10,box.hi[1]+10)
    redraw()
  }
  function center(){
    const next=inquadratura(box,{...options,mode:cfg.projection})
    for(const k of ['az','el','target','zoom','origin','eye'])cfg[k]=next[k]
    sync();redraw()
  }
  function store(){
    if(views.length>=20)return
    const name=get('name').value.trim()||'Vista '+(views.length+1)
    views.push({name,view:structuredClone(cfg)})
    get('name').value='';updateViews()
    feedback('Memorizzata · '+name)
  }
  const motion={avanti:[0,1],indietro:[0,-1],sinistra:[-1,0],destra:[1,0]}
  function run(action){
    if(Object.hasOwn(modes,action)){mode(action);return}
    if(Object.hasOwn(motion,action)){const [x,y]=motion[action];walk(.25*x,.25*y);return}
    if(action==='close'){dialog.close();return}
    if(action==='center'){center();return}
    if(action==='minus'||action==='plus'){zoom(action==='plus'?1.18:1/1.18);return}
    if(action==='render'){
      if(rendering){queue.stop();publishing(false);redraw()}
      else{auto=false;begin(2)}
      return
    }
    if(action==='png'&&settled){
      canvas.toBlob(b=>{
        if(b)save(b,'ARTECNA-render-'+canvas.width+'x'+canvas.height+'.png')
        else feedback('Impossibile creare l’immagine. Riduci la risoluzione.')
      })
      return
    }
    if(action==='store')store()
    if(action==='export'){
      const data=JSON.stringify({formato:'ARTECNA-CAMERE-1',views})
      save(new Blob([data],{type:'application/json'}),'ARTECNA-scene.json')
    }
    if(action==='import')get('file').click()
  }
  dialog.addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.dataset.az)run(b.dataset.az)
    if(b.dataset.load){
      cfg=structuredClone(views[+b.dataset.load].view);sync();redraw()
    }
    if(b.dataset.remove){views.splice(+b.dataset.remove,1);updateViews()}
  })
  get('file').onchange=async e=>{
    const file=e.target.files[0];e.target.value=''
    if(!file)return
    try{
      if(file.size>50000)throw Error()
      const data=JSON.parse(await file.text())
      if(data?.formato!=='ARTECNA-CAMERE-1'||!Array.isArray(data.views)||!data.views.length||
         data.views.length>20||data.views.some(v=>!v||typeof v.name!=='string'||!v.name.trim()||v.name.length>48||!verificaVista(v.view)))throw Error()
      if(data.views.length+views.length>20){feedback('Massimo 20 scene. Libera spazio prima di importare.');return}
      for(const saved of data.views){
        const view=Object.fromEntries(Object.keys(cfg).map(k=>[k,saved.view[k]]))
        views.push({name:saved.name,view:{...view,...luciVista(saved.view)}})
      }
      updateViews();feedback('Scene importate · '+data.views.length)
    }catch{feedback('File non valido. Seleziona un JSON di scene fotocamera.')}
  }

  dialog.addEventListener('input',e=>{
    const key=e.target.dataset.v
    if(!key||['file','quality','name'].includes(key))return
    if(key==='clip'){
      cfg.section=e.target.checked?max(box.lo[2],min(box.hi[2],box.lo[2]+box.size[2]*.55)):null
      if(e.target.checked)cfg.cut=false
    }else if(['cut','shadows'].includes(key))cfg[key]=e.target.checked
    else{
      const k=+e.target.value
      cfg[key]=['light','sky','zoom'].includes(key)?k*.01:['altitude','direction'].includes(key)?k*rad:k
      if(key==='eye')cfg.origin[2]=box.interno[2]+cfg.eye
    }
    sync();redraw()
  })
  const gap=()=>{const [a,b]=Array.from(pointers.values());return Math.hypot(a.x-b.x,a.y-b.y)}
  const start=e=>{
    if(strumenti.clic(e)){e.preventDefault();return}
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    rotation=!e.shiftKey&&e.button===0
  }
  canvas.onpointerdown=start
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onpointermove=e=>{
    const prev=pointers.get(e.pointerId)
    if(!prev)return
    const dist=pointers.size===2?gap():0
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(dist>1){zoom(gap()/dist);return}
    const dx=e.clientX-prev.x,dy=e.clientY-prev.y,walking=cfg.projection==='walk'
    if(rotation||walking){
      cfg.az=(cfg.az+(walking?1:-1)*dx*.007)%TAU
      cfg.el=clamp(cfg.el+dy*.006*(walking?-1:1),walking?-1.49:.018,1.53)
    }else{
      const step=2.1*box.radius/min(canvas.clientWidth,canvas.clientHeight)/cfg.zoom
      const x=-dx*step,y=-dy*step/max(.15,sin(cfg.el))
      cfg.target[0]+=cos(cfg.az)*x+sin(cfg.az)*y
      cfg.target[1]+=-sin(cfg.az)*x+cos(cfg.az)*y
    }
    redraw()
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId)
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();zoom(Math.exp(clamp(-e.deltaY*.0016,-.38,.38)))
  },{passive:false})

  function stopMotion(){clearInterval(movement);movement=null}
  for(const [key,[x,y]] of Object.entries(motion)){
    const b=btn(key)
    b.onpointerdown=e=>{
      b.setPointerCapture(e.pointerId);stopMotion()
      movement=setInterval(()=>walk(.12*x,.12*y),85)
    }
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=stopMotion
  }
  dialog.onkeydown=e=>{
    e.stopPropagation()
    if(e.target.matches('input,select,textarea'))return
    const k=e.key.toLowerCase()
    if(e.ctrlKey||e.altKey||e.metaKey)return
    if(cfg.projection==='walk'){
      const key={w:'avanti',s:'indietro',a:'sinistra',d:'destra'}[k]
      if(key){e.preventDefault();run(key);return}
    }
    if(k.startsWith('arrow')){
      e.preventDefault()
      cfg.az+=k==='arrowright'?.1:k==='arrowleft'?-.1:0
      cfg.el=clamp(cfg.el+(k==='arrowup'?.08:k==='arrowdown'?-.08:0),cfg.projection==='walk'?-1.49:.018,1.53)
      redraw()
    }else if(k==='+'||k==='-')run(k==='+'?'plus':'minus')
    else if(k==='home')center()
  }
  let dimensions=''
  const observer=new ResizeObserver(()=>{
    const size=during.clientWidth+'x'+during.clientHeight
    if(size===dimensions)return
    dimensions=size;redraw()
  })
  dialog.onclose=()=>{
    stopMotion();clearTimeout(wait);observer.disconnect();queue.finish()
    pointers.clear();dialog.remove();document.body.style.overflow=previous
  }
  updateViews();sync();observer.observe(during)
  canvas.focus({preventScroll:true})
  return dialog
}
