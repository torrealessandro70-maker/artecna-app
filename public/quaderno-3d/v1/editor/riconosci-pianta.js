import {esc,toast} from '../ui.js'
import {formatLength,lengthText,parseLength,unit} from '../units.js'
import {checkBase,pageImage,pageBox} from './base-pdf.js'
import {activeStorey} from './livelli.js'
import {dist} from './geometry.js'
import {spazioMuri} from './project.js'
import {rilevaMuri,tracceNuove,creaMuriLetti} from './riconosci-pianta-tracce.js'

export function apriRiconoscimento(scene,{onApply}){
  const base=scene.underlay
  if(!base)throw Error('Importa una pianta PDF e calibrala tracciando una misura nota.')
  const issue=checkBase(base)
  if(issue)throw Error(issue)
  const level=activeStorey(scene)
  if(base.storey&&base.storey!==level.id)throw Error('Attiva in Livelli il piano assegnato alla pianta PDF.')
  if(base.hidden||scene.meta?.tags.some(t=>t.id===base.tag&&t.hidden))
    throw Error('Rendi visibile la pianta PDF e la sua categoria in Livelli.')
  const d=document.createElement('dialog')
  d.className='q3dialog q7-scan'
  d.setAttribute('aria-labelledby','scanTitle')
  d.innerHTML='<header><div><h2 id="scanTitle">Riconosci muri dalla pianta</h2><p>'+
    esc(level.name)+' · Pagina '+base.source.page+' · Analisi sul dispositivo</p></div>'+
    '<button type="button" class="q3close" aria-label="Chiudi">×</button></header>'+
    '<div class="q7-body"><div class="q7-plan"><div><canvas aria-label="Clicca una traccia per includerla o escluderla"></canvas></div>'+
    '<div class="q7-zoom"><button type="button" class="soft" id="scanLess" aria-label="Riduci">−</button>'+
    '<button type="button" class="plain" id="scanFit">Inquadra</button><button type="button" class="soft" id="scanMore" aria-label="Ingrandisci">+</button>'+
    '<output id="scanCount" role="status">Apertura pagina…</output></div>'+
    '<p>Clicca una traccia per includerla o escluderla. In verde i muri da creare, in grigio le tracce escluse.</p></div>'+
    '<aside><p>Verifica i tratti orizzontali e verticali. Quote, arredi e retini possono sembrare muri. Aggiungi a mano i vani e le parti mancanti.</p>'+
    '<div class="q7-grid"><label>Spessore ('+unit()+')<input inputmode="decimal" id="scanThickness" value="'+formatLength(.15)+'"></label>'+
    '<label>Altezza ('+unit()+')<input inputmode="decimal" id="scanHeight" value="'+formatLength(2.8)+'"></label>'+
    '<label>Lunghezza min. ('+unit()+')<input inputmode="decimal" id="scanMin" value="'+formatLength(.7)+'"></label>'+
    '<label>Soglia scuro<input type="number" min="1" max="254" id="scanLevel" value="165"></label></div>'+
    '<label><input type="checkbox" id="scanAuto" checked> Stima lo spessore dalle tracce</label>'+
    '<label><input type="checkbox" id="scanSingle"> Includi linee singole</label>'+
    '<button type="button" id="scanRun" class="soft full" disabled>Ripeti analisi</button>'+
    '<p id="scanNote"></p><div class="q7-grid"><button class="plain" type="button" id="scanAll">Tutte</button>'+
    '<button class="plain" type="button" id="scanNone">Nessuna</button></div><div id="scanList"></div></aside></div>'+
    '<footer><div class="q3warn" role="alert"></div><button type="button" class="plain" id="scanCancel">Annulla</button>'+
    '<button type="button" class="primary" id="scanApply" disabled>Crea muri</button></footer>'
  const el=k=>d.querySelector(k),canvas=el('canvas'),box=pageBox(base)
  const ctx=canvas.getContext('2d')
  let image,pixels,scale=1,zoom=1,lines=[],focus=-1,busy=false,stale=true
  const warn=text=>{el('.q3warn').textContent=text}
  const x=p=>(p.x-box.x)*scale/box.scale,y=p=>(p.y-box.y)*scale/box.scale
  const selected=()=>lines.filter(t=>t.included)
  function paint(){
    if(!image)return
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.globalAlpha=.72
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    ctx.globalAlpha=1
    for(const [i,t] of lines.entries()){
      const a=x(t.a),b=y(t.a),u=x(t.b),v=y(t.b)
      ctx.beginPath()
      ctx.moveTo(a,b)
      ctx.lineTo(u,v)
      ctx.lineWidth=Math.max(3,t.t*scale/box.scale)
      ctx.strokeStyle=t.included?'#29ca8377':'#9da7b855'
      ctx.stroke()
      ctx.lineWidth=Math.max(2,canvas.width/700)
      ctx.strokeStyle=t.included?'#00755a':'#868b97'
      ctx.stroke()
      if(focus===i||lines.length<=32){
        const r=Math.max(8,Math.min(canvas.width,canvas.height)/41)
        ctx.beginPath()
        ctx.arc((a+u)/2,(b+v)/2,r,0,Math.PI*2)
        ctx.fillStyle=focus===i?'#ad490c':t.included?'#006a55':'#5f6b77'
        ctx.fill()
        ctx.fillStyle='white'
        ctx.textAlign='center'
        ctx.textBaseline='middle'
        ctx.font='bold '+r+'px Arial'
        ctx.fillText(String(i+1),(a+u)/2,(b+v)/2)
      }
    }
    const count=selected().length
    el('#scanCount').textContent=count+' su '+lines.length+' tracce'
    el('#scanApply').disabled=stale||busy||!count
    el('#scanApply').textContent='Crea '+count+(count===1?' muro':' muri')
  }
  function fit(){
    const area=canvas.parentElement
    if(!canvas.width||!area.clientWidth)return
    const ratio=zoom*Math.min(area.clientWidth/canvas.width,area.clientHeight/canvas.height)
    canvas.style.width=canvas.width*ratio+'px'
    canvas.style.height=canvas.height*ratio+'px'
  }
  function marks(){
    el('#scanList').innerHTML=lines.map((t,i)=>'<div data-line="'+i+'"><label><input type="checkbox" '+
      (t.included?'checked':'')+'> '+(i+1)+' · '+lengthText(dist(t.a,t.b))+' · '+t.kind+'</label>'+
      '<label>Sp. ('+unit()+')<input type="text" inputmode="decimal" value="'+formatLength(t.t)+'" aria-label="Spessore del tratto '+(i+1)+'"></label></div>').join('')
    paint()
  }
  function analyze(){
    if(busy||!pixels)return
    busy=true
    stale=true
    el('#scanApply').disabled=el('#scanRun').disabled=true
    el('#scanCount').textContent='Analisi in corso…'
    warn('')
    window.setTimeout(()=>{
      if(!d.open)return
      try{
        const options={thickness:parseLength(el('#scanThickness').value),minimum:parseLength(el('#scanMin').value),
          threshold:Number(el('#scanLevel').value),auto:el('#scanAuto').checked,single:el('#scanSingle').checked}
        const {list,copies,outside}=tracceNuove(scene,rilevaMuri(pixels,base,options))
        focus=-1
        const disponibili=spazioMuri(scene)
        lines=list.slice(0,640).map((t,i)=>({...t,included:i<disponibili}))
        stale=false
        el('#scanNote').textContent=[
          copies?copies+' sovrapposizioni escluse.':'',outside?outside+' tratti fuori disegno esclusi.':'',
          list.length>640?'Mostrate le 640 tracce più lunghe. Aumenta la lunghezza minima.':'',
          !list.length?'Nessun muro nuovo. Controlla la scala o prova a includere le linee singole.':'',
          options.auto?'Controlla lo spessore di ciascuna traccia. Per imporre lo stesso valore a tutti i muri disattiva la stima e ripeti l’analisi.':''
        ].filter(Boolean).join(' ')
        marks()
      }catch(e){warn(e.message);el('#scanCount').textContent='Verifica i parametri'}
      finally{busy=false;el('#scanRun').disabled=false;paint()}
    },16)
  }
  function highlight(i){
    const previous=el('#scanList [aria-current]')
    if(previous)previous.removeAttribute('aria-current')
    focus=i
    const row=el('[data-line="'+i+'"]')
    row?.setAttribute('aria-current','true')
    paint()
    return row
  }
  canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect()
    const u=(e.clientX-rect.left)*canvas.width/rect.width,v=(e.clientY-rect.top)*canvas.height/rect.height
    let best=Infinity,index=-1
    lines.forEach((t,i)=>{
      const ax=x(t.a),ay=y(t.a),bx=x(t.b),by=y(t.b)
      const delta=Math.hypot(u-Math.max(ax,Math.min(bx,u)),v-Math.max(ay,Math.min(by,v)))
      if(delta<best&&delta<=Math.max(9*canvas.width/rect.width,t.t*.5*scale/box.scale)){best=delta;index=i}
    })
    if(index<0)return
    const t=lines[index]
    t.included=!t.included
    const row=highlight(index)
    row.querySelector('input[type=checkbox]').checked=t.included
    row.scrollIntoView({block:'nearest'})
  }
  el('#scanList').oninput=e=>{
    const i=Number(e.target.closest('[data-line]').dataset.line)
    if(e.target.type==='checkbox')lines[i].included=e.target.checked
    else{
      const t=parseLength(e.target.value)
      if(t>=.04&&t<=.8)lines[i].t=t
    }
    highlight(i)
  }
  el('#scanList').onfocusin=e=>highlight(Number(e.target.closest('[data-line]').dataset.line))
  for(const node of d.querySelectorAll('#scanThickness,#scanMin,#scanLevel,#scanAuto,#scanSingle')){
    node.oninput=()=>{stale=true;el('#scanApply').disabled=true;warn('Ripeti l’analisi per aggiornare la selezione con i nuovi parametri.')}
  }
  for(const [id,include] of [['#scanAll',true],['#scanNone',false]])el(id).onclick=()=>{
    for(const [i,node] of d.querySelectorAll('#scanList input[type=checkbox]').entries()){
      lines[i].included=include;node.checked=include
    }
    paint()
  }
  el('#scanRun').onclick=analyze
  el('#scanMore').onclick=()=>{zoom=Math.min(8,zoom*1.5);fit()}
  el('#scanLess').onclick=()=>{zoom=Math.max(1,zoom/1.5);fit()}
  el('#scanFit').onclick=()=>{zoom=1;fit()}
  el('.q3close').onclick=el('#scanCancel').onclick=()=>d.close()
  el('#scanApply').onclick=()=>{
    if(stale||busy)return
    try{
      const chosen=[]
      for(const [i,t] of lines.entries()){
        if(!t.included)continue
        const width=parseLength(el('[data-line="'+i+'"] input[type=text]').value)
        if(!(width>=.04&&width<=.8))throw Error('Tratto '+(i+1)+' · spessore da 4 a 80 cm.')
        chosen.push({...t,t:width})
      }
      const {next,ids}=creaMuriLetti(scene,chosen,parseLength(el('#scanHeight').value))
      if(onApply(next,ids)===false)throw Error('Verifica i muri e le impostazioni del piano.')
      d.close()
      toast('Tracce trasformate in muri. Ctrl+Z annulla l’inserimento.')
    }catch(e){warn(e.message)}
  }
  const resize=new ResizeObserver(fit)
  d.onclose=()=>{resize.disconnect();pixels=null;image=null;d.remove()}
  document.body.append(d)
  d.showModal()
  resize.observe(canvas.parentElement)
  pageImage(base.source).then(img=>{
    if(!d.open)return
    const src=document.createElement('canvas')
    src.width=base.source.width
    src.height=base.source.height
    const buffer=src.getContext('2d')
    buffer.drawImage(img,0,0)
    pixels=buffer.getImageData(0,0,src.width,src.height)
    image=img
    scale=Math.min(2,2000/Math.max(src.width,src.height))
    canvas.width=Math.round(src.width*scale)
    canvas.height=Math.round(src.height*scale)
    src.width=src.height=0
    fit()
    analyze()
  }).catch(e=>{warn(e.message);el('#scanCount').textContent='Pagina non disponibile'})
  return d
}
