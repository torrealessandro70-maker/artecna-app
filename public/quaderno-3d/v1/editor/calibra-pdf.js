import {unit,parseLength,formatLength,lengthText} from '../units.js'
import {checkBase,pageImage,pageBox} from './base-pdf.js'
import {glyph} from './panel.js'

const button=(id,icon,label,caption='')=>'<button type="button" class="plain" id="'+id+'" title="'+label+'" aria-label="'+label+'">'+glyph(icon,17)+caption+'</button>'
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)
const bound=(n,min,max)=>Math.max(min,Math.min(n,max))

// Non conservare né il documento né i dati di altre pagine nel modello.
async function rasterize(doc,num,state){
  const page=await doc.getPage(num)
  if(state.closed)return
  const view=page.getViewport({scale:1}),w=view.width,h=view.height
  const scale=Math.min(4096/Math.max(w,h),Math.sqrt(10480000/(w*h)))
  if(!Number.isFinite(scale)||scale<=0||Math.min(w,h)*scale<2)throw Error('Dimensioni della pagina non valide.')
  const viewport=page.getViewport({scale})
  const canvas=document.createElement('canvas')
  canvas.width=Math.round(viewport.width);canvas.height=Math.round(viewport.height)
  try{
    const context=canvas.getContext('2d',{alpha:false})
    state.task=page.render({canvasContext:context,viewport,background:'#fff'})
    await state.task.promise
    for(const quality of [.94,.82,.68,.5]){
      const jpeg=canvas.toDataURL('image/jpeg',quality)
      if(jpeg.startsWith('data:image/jpeg;')&&jpeg.length<=8e6)
        return {width:canvas.width,height:canvas.height,page:num,jpeg}
    }
    throw Error('Pagina troppo pesante. Prova con un PDF più leggero.')
  }finally{
    canvas.width=canvas.height=0
    state.task=null
    page.cleanup()
  }
}

export function calibrate(file,previous,example,accept){
  const el=document.createElement('dialog')
  el.id='calibraPDF'
  el.setAttribute('aria-labelledby','pdfTitle')
  el.innerHTML=`
    <header><h2 id="pdfTitle">Calibra pianta PDF</h2>
      <button class="soft" id="pdfReplace">Cambia PDF</button>
      <input type="file" id="pdfChoose" accept=".pdf,application/pdf" hidden>
      ${button('pdfClose','X','Chiudi')}</header>
    <div class="pdfTools">
      <div id="pdfPages">${button('pdfPrev','ChevronRight','Pagina precedente')}
        <label>Pagina <input type="number" id="pdfPage" min="1" step="1" value="1"></label>
        <span id="pdfTotal"></span>${button('pdfNext','ChevronRight','Pagina successiva')}</div>
      <div>${button('pdfMinus','Minus','Riduci')}${button('pdfFit','Scan','Inquadra pagina','100%')}${button('pdfPlus','Plus','Ingrandisci')}
        ${button('pdfPan','Hand','Sposta pagina')}${button('pdfReset','Undo2','Ritraccia la linea','Ritraccia')}</div>
    </div>
    <div class="pdfBoard"><canvas aria-label="Pianta PDF. Indica gli estremi di una distanza nota."></canvas>
      <div id="pdfLoading" role="status">Apertura PDF…</div></div>
    <p id="pdfGuide" aria-live="polite"></p>
    <div class="pdfValues">
      <label>Lunghezza reale<input id="pdfDistance" maxlength="24" autocomplete="off" placeholder="Es. 4,20 m" inputmode="decimal"></label>
      <label>Unità<select id="pdfUnit"><option>cm</option><option>m</option><option>mm</option></select></label>
      <label>Opacità <output id="pdfPercent"></output><input type="range" min="10" max="100" step="5" id="pdfAlpha"></label>
      <p id="pdfSize"></p>
    </div>
    <details><summary>Posizione del primo punto</summary><div>
      <label>X (${unit()})<input id="pdfX" value="0" maxlength="24"></label>
      <label>Y (${unit()})<input id="pdfY" value="0" maxlength="24"></label></div></details>
    <p id="pdfError" role="alert"></p>
    <footer><small>${example?'La pianta sostituirà la stanza di esempio. ':'I tuoi oggetti resteranno invariati. '}Nel modello si salva solo l’immagine della pagina scelta.</small>
      <button class="plain" id="pdfCancel">Annulla</button><button class="primary" id="pdfApply" disabled>Applica scala</button></footer>`
  document.body.append(el)
  const q=id=>el.querySelector('#pdf'+id),canvas=el.querySelector('canvas'),ctx=canvas.getContext('2d')
  const page=q('Page'),value=q('Distance'),units=q('Unit'),alpha=q('Alpha'),apply=q('Apply')
  const state={closed:false,task:null}
  let source,img,doc,loading,busy=false,points=[],tip=null,pan=false,drag=null,zoom=1,dx=0,dy=0,view,frame=0
  let original=null,placed=false,sequence=0
  const touches=new Map()
  units.value=unit()
  alpha.value=previous?Math.round(previous.opacity*100):80
  q('Percent').textContent=alpha.value+'%'
  const error=text=>{q('Error').textContent=text}
  function ready(){
    return !busy && img && source && Number(page.value)===source.page
  }
  function candidate(){
    const base={source,a:points[0],b:points[1],metres:parseLength(value.value,units.value),
      x:parseLength(q('X').value),y:parseLength(q('Y').value),opacity:Number(alpha.value)/100,hidden:false}
    if(!Number.isFinite(base.metres)||base.metres<=0)throw Error('Scrivi la lunghezza reale, ad esempio 4,20 m.')
    const issue=checkBase(base)
    if(issue)throw Error(issue)
    return base
  }
  function status(){
    apply.disabled=true
    q('Size').textContent=''
    q('Reset').disabled=!points.length||busy
    q('Guide').textContent=busy?'':!img?'Scegli un PDF leggibile.':pan?'Trascina per spostare la pagina. Premi di nuovo la mano per disegnare.':
      points.length===2?'Controlla la linea A–B e inserisci la sua lunghezza reale.':points.length?'Indica il secondo estremo della quota.':'Traccia una linea su una quota nota con due clic o trascinando.'
    if(!ready()||points.length!==2)return
    try{
      const base=candidate(),box=pageBox(base)
      q('Size').textContent='Pagina in scala · '+lengthText(box.w)+' × '+lengthText(box.h)
      apply.disabled=false
    }catch(e){if(value.value.trim())error(e.message)}
  }
  function paint(){
    frame=0
    if(!img||state.closed)return
    const {width:w,height:h}=canvas.getBoundingClientRect(),r=Math.min(devicePixelRatio||1,2)
    if(!w||!h)return
    if(canvas.width!==Math.round(w*r)||canvas.height!==Math.round(h*r)){
      canvas.width=Math.round(w*r);canvas.height=Math.round(h*r)
    }
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
    ctx.clearRect(0,0,w,h)
    const s=zoom*Math.min((w-24)/img.width,(h-24)/img.height)
    const W=img.width*s,H=img.height*s
    dx=bound(dx,-Math.max(0,(W-w)/2+12),Math.max(0,(W-w)/2+12))
    dy=bound(dy,-Math.max(0,(H-h)/2+12),Math.max(0,(H-h)/2+12))
    const x=(w-W)/2+dx,y=(h-H)/2+dy
    view={x,y,s,w,h}
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(img,x,y,W,H)
    const at=p=>({x:x+p.x*s,y:y+p.y*s})
    const a=points[0]&&at(points[0]),b=(points[1]||tip)&&at(points[1]||tip)
    if(!a)return
    if(b){
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
      ctx.lineWidth=5;ctx.strokeStyle='#fff';ctx.stroke()
      ctx.lineWidth=2.5;ctx.strokeStyle='#d84907';ctx.stroke()
    }
    for(const [p,label] of [[a,'A'],[b,'B']]){
      if(!p)continue
      ctx.fillStyle='#b83c08';ctx.strokeStyle='#fff';ctx.lineWidth=2
      ctx.beginPath();ctx.arc(p.x,p.y,5,0,Math.PI*2);ctx.fill();ctx.stroke()
      const py=p.y<34?p.y+20:p.y-20
      ctx.beginPath();ctx.arc(p.x,py,10,0,Math.PI*2);ctx.fill();ctx.stroke()
      ctx.fillStyle='#fff';ctx.font='bold 12px Arial';ctx.textAlign='center';ctx.textBaseline='middle'
      ctx.fillText(label,p.x,py+.5)
    }
  }
  function draw(){if(!frame)frame=requestAnimationFrame(paint)}
  function resetView(){
    zoom=1;dx=dy=0
    q('Fit').lastChild.textContent='100%'
    draw()
  }
  function zoomAt(f,p){
    if(!view||!img)return
    const next=bound(zoom*f,1,24),k=next/zoom
    const px=p?p.x-view.w/2:0,py=p?p.y-view.h/2:0
    dx=px+(dx-px)*k;dy=py+(dy-py)*k;zoom=next
    q('Fit').lastChild.textContent=Math.round(zoom*100)+'%'
    draw()
  }
  function setPan(on){
    pan=on;tip=null
    canvas.style.cursor=on?'grab':'crosshair'
    q('Pan').setAttribute('aria-pressed',String(on))
    status();draw()
  }
  function syncOrigin(){
    if(placed)return
    const a=points[0]
    for(const [key,id] of [['x','X'],['y','Y']]){
      const coord=original&&a?original[key]+original.scale*a[key]:0
      q(id).value=formatLength(coord)
    }
  }
  function setPoints(ps){
    points=ps;tip=null;error('');syncOrigin();status();draw()
  }
  function pageState(pending,message=''){
    busy=pending
    q('Loading').hidden=!message
    q('Loading').textContent=message
    page.disabled=busy||!doc||doc.numPages===1
    q('Prev').disabled=page.disabled||Number(page.value)<=1
    q('Next').disabled=page.disabled||Number(page.value)>=doc?.numPages
    q('Replace').disabled=busy
    for(const id of ['Fit','Plus','Minus','Pan'])q(id).disabled=busy||!img
    status()
  }
  async function loadPage(n,old=null){
    if(state.closed)return
    const run=++sequence
    img=source=view=drag=null;touches.clear();tip=null;points=[];original=null;placed=false
    error('');page.value=n;page.max=doc?.numPages||n
    q('Total').textContent=doc?'di '+doc.numPages:'salvata'
    value.value=''
    pageState(true,'Preparazione pagina…')
    try{
      const data=old?.source||await rasterize(doc,n,state)
      if(state.closed||run!==sequence)return
      const image=await pageImage(data)
      if(state.closed||run!==sequence)return
      img=image;source=data
      if(old){
        original=pageBox(old);points=[old.a,old.b]
        value.value=formatLength(old.metres);units.value=unit()
      }
      syncOrigin();resetView();pageState(false);setPan(false)
    }catch(e){
      if(state.closed||run!==sequence)return
      pageState(false,'Pagina non disponibile.')
      error(e.message==='Pagina troppo pesante. Prova con un PDF più leggero.'?e.message:'Impossibile leggere questa pagina. Prova un’altra pagina o cambia PDF.')
    }
  }
  const dispose=()=>{
    state.task?.cancel()
    if(loading)loading.destroy().catch(()=>{})
    loading=doc=null
  }
  async function loadFile(f){
    if(!f||busy)return
    dispose();points=[];img=source=view=null;error('')
    pageState(true,'Apertura PDF…')
    try{
      if(!f.size||f.size>80e6)throw Error('size')
      const pdf=await import('../vendor/pdf.min.mjs')
      if(state.closed)return
      pdf.GlobalWorkerOptions.workerSrc=new URL('../vendor/pdf.worker.min.mjs',import.meta.url).href
      const data=new Uint8Array(await f.arrayBuffer())
      if(state.closed)return
      loading=pdf.getDocument({data,isEvalSupported:false,useWasm:false,disableFontFace:true,
        useWorkerFetch:false,enableXfa:false,maxImageSize:64000000})
      doc=await loading.promise
      if(!state.closed)await loadPage(1)
    }catch(e){
      if(state.closed)return
      dispose();pageState(false,'PDF non disponibile.')
      error(e.message==='size'?'Scegli un PDF non vuoto fino a 80 MB.':e.name==='PasswordException'?
        'Il PDF è protetto. Seleziona una copia senza password.':'PDF non leggibile. Controlla il file o scegli un altro PDF.')
    }
  }
  function changePage(n){
    if(busy||!doc)return
    if(!Number.isInteger(n)||n<1||n>doc.numPages){
      error('Scegli una pagina da 1 a '+doc.numPages+'.');apply.disabled=true;return
    }
    if(n===source?.page){error('');status();return}
    loadPage(n)
  }
  page.oninput=()=>{apply.disabled=true}
  page.onchange=()=>changePage(Number(page.value))
  q('Prev').onclick=()=>changePage(Number(page.value)-1)
  q('Next').onclick=()=>changePage(Number(page.value)+1)
  q('Replace').onclick=()=>q('Choose').click()
  q('Choose').onchange=e=>{loadFile(e.target.files[0]);e.target.value=''}
  q('Plus').onclick=()=>zoomAt(1.5)
  q('Minus').onclick=()=>zoomAt(1/1.5)
  q('Fit').onclick=resetView
  q('Pan').onclick=()=>setPan(!pan)
  q('Reset').onclick=()=>{setPoints([]);setPan(false)}
  alpha.oninput=()=>{q('Percent').textContent=alpha.value+'%'}
  for(const field of [value,units,q('X'),q('Y')])field.oninput=()=>{
    if(field===q('X')||field===q('Y'))placed=true
    error('');status()
  }
  function local(e){
    const r=canvas.getBoundingClientRect()
    return {x:e.clientX-r.left,y:e.clientY-r.top}
  }
  function pixel(p){
    const x=(p.x-view.x)/view.s,y=(p.y-view.y)/view.s
    return x>=0&&y>=0&&x<=source.width&&y<=source.height?{x,y}:null
  }
  canvas.onwheel=e=>{e.preventDefault();zoomAt(e.deltaY<0?1.2:1/1.2,local(e))}
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onpointerdown=e=>{
    if(!ready()||!view||touches.size>=2)return
    canvas.setPointerCapture(e.pointerId)
    const p=local(e)
    touches.set(e.pointerId,p)
    if(touches.size===2){
      if(drag?.before)setPoints(drag.before)
      drag={pinch:true};tip=null;draw();return
    }
    if(pan||e.button!==0){drag={p,dx,dy,pan:true};return}
    const start=pixel(p)
    if(!start)return
    const idx=points.length===2?points.findIndex(t=>distance(t,start)*view.s<14):-1
    drag={p,start,idx}
  }
  canvas.onpointermove=e=>{
    if(!ready()||!view)return
    const p=local(e),end=pixel(p)
    if(!touches.has(e.pointerId)){
      if(!pan&&points.length===1){tip=end;draw()}
      return
    }
    const before=[...touches.values()]
    touches.set(e.pointerId,p)
    if(!drag)return
    if(drag.pinch){
      if(before.length!==2)return
      const [a,b]=before,[c,d]=touches.values()
      zoomAt(distance(c,d)/Math.max(1,distance(a,b)),{x:(a.x+b.x)/2,y:(a.y+b.y)/2})
      dx+=(c.x+d.x-a.x-b.x)/2;dy+=(c.y+d.y-a.y-b.y)/2;draw()
    }else if(drag.pan){
      dx=drag.dx+p.x-drag.p.x;dy=drag.dy+p.y-drag.p.y;draw()
    }else if(end&&distance(p,drag.p)>4){
      if(!drag.before)drag.before=points
      if(drag.idx>=0)points=drag.before.map((v,i)=>i===drag.idx?end:v)
      else if(drag.before.length===0)points=[drag.start,end]
      else if(drag.before.length===1)tip=end
      draw()
    }
  }
  canvas.onpointerleave=()=>{tip=null;draw()}
  canvas.onpointercancel=e=>{touches.delete(e.pointerId);if(drag?.before)setPoints(drag.before);drag=null}
  canvas.onpointerup=e=>{
    touches.delete(e.pointerId)
    const d=drag
    drag=null
    if(!d||d.pan||d.pinch||!ready()||!view)return
    const end=pixel(local(e))
    if(!end){setPoints(d.before||points);return}
    const prior=d.before||points
    let ps=prior
    if(d.idx>=0)ps=prior.map((v,i)=>i===d.idx?end:v)
    else if(!prior.length)ps=distance(d.p,local(e))>4?[d.start,end]:[end]
    else if(prior.length===1)ps=[prior[0],end]
    else{error('Sposta un estremo oppure premi Ritraccia per cambiare linea.');return}
    if(ps.length===2&&distance(...ps)<2){
      setPoints(prior);error('Gli estremi sono troppo vicini. Ingrandisci la pagina e riprova.');return
    }
    setPoints(ps)
    if(ps.length===2&&e.pointerType==='mouse'&&!value.value)value.focus({preventScroll:true})
  }
  apply.onclick=()=>{
    if(!ready()||points.length!==2)return
    try{if(accept(candidate())!==false)el.close()}catch(e){error(e.message)}
  }
  el.onkeydown=e=>{
    if(e.key==='Enter'&&e.target===page){e.preventDefault();page.blur()}
    else if(e.key==='Enter'&&e.target.matches('input:not([type=file])')){e.preventDefault();apply.click()}
  }
  q('Close').onclick=q('Cancel').onclick=()=>el.close()
  const observer=new ResizeObserver(draw)
  observer.observe(canvas)
  el.onclose=()=>{state.closed=true;dispose();observer.disconnect();cancelAnimationFrame(frame);el.remove()}
  el.showModal()
  if(file)loadFile(file)
  else loadPage(previous.source.page,previous)
}
