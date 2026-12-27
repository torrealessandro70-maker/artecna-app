import { camera, overlays } from './view.js'
import { geometry, render } from './render.js'
import {pageCorners} from './base-pdf.js'
import { unit, lengthText } from '../units.js'

// Il foglio si misura in millimetri. La risoluzione di stampa è indipendente
// da zoom del modello, densità del monitor e dimensioni dell'anteprima.
const layout = 4, pixels = 9
const formats = {
  A4: [210,297],
  A3: [297,420],
}
const scales = [1,20,50,100]
const memory = 'artecna.quaderno3d.scala.v1'
const maxPages = 24
function denominator(s){
  const n=Number(String(s).trim().replace(',','.'))
  if(!Number.isFinite(n)||n<1||n>10000||!/^\d+(?:[.,]\d{1,3})?$/.test(String(s).trim()))
    throw Error('Indica un denominatore da 1 a 10000, con massimo tre decimali.')
  return n
}
const stamp = scale=>'1:'+String(scale).replace('.',',')
function initialScale(){
  try{return denominator(globalThis.localStorage.getItem(memory))}catch{return 50}
}
const margin = 10, top = 26, bottom = 22, padding = 9

function extents(scene) {
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
  const shifted=[]
  const add=({x,y})=>{
    minX=Math.min(minX,x); minY=Math.min(minY,y)
    maxX=Math.max(maxX,x); maxY=Math.max(maxY,y)
  }
  pageCorners(scene.underlay).forEach(add)
  // Anche i giunti obliqui e l'apertura della porta possono superare gli assi.
  const {faces,floors,symbols}=geometry({plan:true,az:0,el:Math.PI/2},scene,{})
  for(const face of [...faces,...floors])face.v.forEach(add)
  for(const {o,i,j,base,u,n,s,pt} of symbols) {
    for(const t of [i,j])for(const side of [-1,1])add(pt(t,side))
    if(o.kind==='door')for(let k=0;k<=24;k++){
      const a=k*Math.PI/48
      add({x:base.x+o.w*(u.x*Math.cos(a)+s*n.x*Math.sin(a)),
           y:base.y+o.w*(u.y*Math.cos(a)+s*n.y*Math.sin(a))})
    }
  }
  for(const item of scene.items)if(item.kind==='path')item.points.forEach(add)
  for(const mark of scene.meta?.marks||[]){
    if(mark.type==='guide')continue
    mark.points.forEach(add)
    if(mark.type==='dim'){
      const [a,b]=mark.points,x=b.x-a.x,y=b.y-a.y
      const factor=mark.offset/(layout*1000)/(Math.hypot(x,y)||1)
      for(const p of [a,b])shifted.push({p,dx:-y*factor,dy:x*factor})
    }
  }
  if(!Number.isFinite(minX))return null
  // La distanza della linea di quota dal muro resta fissa sulla carta.
  // Rivalutarla a ogni scala candidata senza rigenerare tutta la scena.
  return scale=>{
    let left=minX,right=maxX,up=minY,down=maxY
    for(const {p,dx,dy} of shifted){
      const x=p.x+dx*scale,y=p.y+dy*scale
      left=Math.min(left,x);right=Math.max(right,x)
      up=Math.min(up,y);down=Math.max(down,y)
    }
    return {x:(left+right)/2,y:(up+down)/2,z:0,L:right-left,P:down-up}
  }
}

export function printLayout(scene, value, paper='auto', orientation='auto') {
  const scale=denominator(value)
  if(!['auto','A4','A3'].includes(paper)||!['auto','verticale','orizzontale'].includes(orientation))
    throw Error('Formato o orientamento non valido.')
  const ratio=layout*1000/scale
  const bounds=extents(scene)
  if(!bounds)return null
  const box=bounds(scale)
  const choices=[]
  for(const [format,[a,b]] of Object.entries(formats)){
    if(paper!=='auto'&&paper!==format)continue
    for(const [direction,width,height] of [['verticale',a,b],['orizzontale',b,a]]){
      if(orientation!=='auto'&&orientation!==direction)continue
      const w=width-2*margin,h=height-top-bottom
      const L=box.L*1000/scale+2*padding,P=box.P*1000/scale+2*padding
      const cols=Math.ceil(L/w-1e-10),rows=Math.ceil(P/h-1e-10)
      const spare=Math.min(w*cols-L,h*rows-P)
      const front={plan:true,unit:ratio,center:box,dx:0,dy:0}
      const all=camera(w*layout*cols,h*layout*rows,front)
      choices.push({scale,format,direction,width,height,all,cols,rows,spare,count:cols*rows})
    }
  }
  // Preferire un foglio singolo, quindi la suddivisione con meno pagine.
  const best=choices.sort((a,b)=>a.count-b.count||a.width*a.height-b.width*b.height||b.spare-a.spare)[0]
  if(best.count>1){
    let lo=Math.floor(scale)+1,hi=10001
    while(lo<hi){
      const k=Math.floor((lo+hi)/2),{L,P}=bounds(k)
      const ok=choices.some(({width,height})=>L*1000/k+2*padding<=width-2*margin &&
        P*1000/k+2*padding<=height-top-bottom)
      if(ok)hi=k
      else lo=k+1
    }
    best.fit=lo
  }
  return best
}

export function printTile(sheet,page){
  const {all,cols,rows,count}=sheet
  if(!Number.isInteger(page)||page<1||page>count)throw Error('Foglio fuori intervallo.')
  const col=(page-1)%cols,row=Math.floor((page-1)/cols)
  const w=all.w/cols,h=all.h/rows,dx=w*col,dy=h*row
  // Le finestre hanno bordi contigui, senza sovrapposizioni o arrotondamenti.
  const cam={...all,w,h,project(x,y,z){
    const p=all.project(x,y,z)
    return {x:p.x-dx,y:p.y-dy,d:p.d}
  },ground(p,z){return all.ground({x:p.x+dx,y:p.y+dy},z)}}
  return {cam,col,row,dx,dy}
}

function paint(canvas,scene,sheet,page){
  const {width,height,format,scale,count,all}=sheet
  const {cam,col,row,dx,dy}=printTile(sheet,page)
  canvas.width=width*pixels;canvas.height=height*pixels
  const ctx=canvas.getContext('2d',{alpha:false})
  if(!ctx)throw Error('Anteprima non disponibile. Prova il formato A4.')
  ctx.scale(pixels,pixels)
  ctx.fillStyle='white';ctx.fillRect(0,0,width,height)
  const navy='#102e4f',blue='#155d9f',muted='#465f76'
  function text(value,x,y,size,weight=500,color=navy,align='left',max=width){
    ctx.font=weight+' '+size+'px Inter, Arial'
    ctx.textAlign=align;ctx.textBaseline='middle'
    ctx.fillStyle=color;ctx.fillText(value,x,y,max)
  }
  const right=width-margin
  text('ARTECNA',margin,10.5,4.2,800,blue)
  text('QUADERNO 3D    /    PIANTA',margin+28,10.5,2.8,600,muted)
  text(scene.name,margin,18.3,5,700,navy,'left',width-2*margin-46)
  text('Scala '+stamp(scale),right,13,5,750,navy,'right',44)
  text(format+'   ·   '+width+' × '+height+' mm',right,19,3,500,muted,'right')
  ctx.fillStyle='#ed761b';ctx.fillRect(margin,23,width-2*margin,.6)
  ctx.save()
  ctx.translate(margin,top)
  ctx.scale(1/layout,1/layout)
  ctx.beginPath();ctx.rect(0,0,cam.w,cam.h);ctx.clip()
  render(ctx,scene,cam,{grid:false,shadows:false})
  ctx.translate(-dx,-dy)
  overlays(ctx,all,{draft:[],scene,showAxis:false,dims:true})
  ctx.restore()
  const y=height-14
  if(count>1){
    ctx.strokeStyle=navy;ctx.lineWidth=.2
    ctx.strokeRect(margin,top,width-2*margin,height-top-bottom)
  }
  const position=count>1?'    /    Foglio '+page+' di '+count+'    ·    Riga '+(row+1)+'    ·    Colonna '+(col+1):''
  text('Quote in '+unit()+position,margin,y,3.5,650,navy,'left',width-2*margin-55)
  text('Stampa al 100% senza adattamento',margin,y+5,3,500,muted)
  // Una barra lunga 50 mm sul foglio, indipendentemente dalla scala.
  const x=right-50
  ctx.lineWidth=.25;ctx.strokeStyle=navy;ctx.fillStyle=navy
  ctx.strokeRect(x,y-1,50,2)
  for(let i=0;i<5;i+=2)ctx.fillRect(x+10*i,y-1,10,2)
  text('0',x,y+4.5,3,550)
  text('Controllo 50 mm',x+25,y+4.5,2.8,500,muted,'center')
  text(lengthText(scale*.05),right,y+4.5,3,650,navy,'right')
}

// PDF locale. Inserisce ogni JPEG alla misura fisica del foglio
// senza riduzioni del browser e con il ridimensionamento del lettore disattivato.
export function planPDF(pages,{width,height}){
  const pt=mm=>(mm*72/25.4).toFixed(5)
  const w=pt(width),h=pt(height)
  const chunks=[],offsets=[],encoder=new TextEncoder()
  let offset=0
  function append(value){
    const bytes=typeof value==='string'?encoder.encode(value):value
    chunks.push(bytes);offset+=bytes.length
  }
  function object(data,stream){
    offsets.push(offset)
    append(offsets.length+' 0 obj\n<< '+data+(stream?' /Length '+stream.length:'')+' >>\n')
    if(stream){append('stream\n');append(stream);append('\nendstream\n')}
    append('endobj\n')
  }
  append('%PDF-1.6\n%âãÏÓ\n')
  object('/Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >>')
  const children=pages.map((_,i)=>(3+3*i)+' 0 R')
  object('/Type /Pages /Count '+pages.length+' /Kids ['+children.join(' ')+']')
  for(const [index,jpeg] of pages.entries()){
    const id=3+3*index
    object('/Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Plan '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R')
    object('/Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Width '+width*pixels+' /Height '+height*pixels,jpeg)
    object('',encoder.encode('q '+w+' 0 0 '+h+' 0 0 cm /Plan Do Q'))
  }
  const start=offset,count=offsets.length+1
  append('xref\n0 '+count+'\n0000000000 65535 f \n')
  for(const n of offsets)append(String(n).padStart(10,'0')+' 00000 n \n')
  append('trailer\n<< /Size '+count+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n')
  return new Blob(chunks,{type:'application/pdf'})
}

export function apriStampa(scene){
  if(!document.getElementById('stampaFoglioCss')){
    const link=document.createElement('link')
    link.id='stampaFoglioCss';link.rel='stylesheet'
    link.href=new URL('./stampa.css',import.meta.url).href
    document.head.append(link)
  }
  const dialog=document.createElement('dialog')
  dialog.id='stampaPianta'
  dialog.setAttribute('aria-labelledby','stampaTitolo')
  dialog.innerHTML=`
    <header><h2 id="stampaTitolo">Stampa pianta in scala</h2><button class="plain" data-close>Chiudi</button></header>
    <div class="stampaOpzioni">
      <label>Scala<select data-scale><option value="1">1:1</option><option value="20">1:20</option><option value="50">1:50</option><option value="100">1:100</option><option value="custom">Personalizzata</option></select></label>
      <label>Foglio<select data-format><option value="auto">Auto</option><option>A4</option><option>A3</option></select></label>
      <label>Orientamento<select data-orientation><option value="auto">Auto</option><option value="orizzontale">Orizzontale</option><option value="verticale">Verticale</option></select></label>
      <label data-extra hidden>Scala 1 a<input type="text" inputmode="decimal" maxlength="9" placeholder="es. 25" data-custom></label>
    </div>
    <div class="stampaNav" hidden>
      <button class="plain" data-prev aria-label="Foglio precedente">‹</button>
      <label>Foglio <input data-page type="number" step="1" min="1"></label>
      <span data-count></span>
      <button class="plain" data-next aria-label="Foglio successivo">›</button>
    </div>
    <div class="stampaPreview"><canvas aria-label="Anteprima pianta"></canvas></div>
    <div class="stampaInfo"><strong role="status"></strong>
    <p data-guide></p>
    <p>Stampa al 100%, senza adattare al foglio. Verifica che la barra misuri 50 mm.</p></div>
    <footer><button class="plain" data-print>Stampa</button><button class="plain" data-all hidden></button><button class="primary" data-pdf>Scarica PDF</button></footer>`
  const q=s=>dialog.querySelector(s)
  const canvas=q('canvas'),status=q('[role=status]'),scale=q('[data-scale]'),paper=q('[data-format]'),direction=q('[data-orientation]')
  const custom=q('[data-custom]'),page=q('[data-page]'),nav=q('.stampaNav'),guide=q('[data-guide]')
  const pdf=q('[data-pdf]'),print=q('[data-print]'),batch=q('[data-all]')
  const style=document.createElement('style')
  document.head.append(style)
  const initial=initialScale()
  scale.value=scales.includes(initial)?String(initial):'custom'
  if(scale.value==='custom')custom.value=String(initial).replace('.',',')
  let sheet,current=1,busy=false
  function fail(message){
    sheet=null
    style.textContent=''
    print.disabled=pdf.disabled=canvas.hidden=batch.hidden=nav.hidden=true
    status.classList.add('stampaErrore')
    status.textContent=message
    guide.textContent=''
  }
  function show(n){
    if(!sheet||busy)return
    const {format,width,height,direction:dir,cols,rows,count,scale:k,fit}=sheet
    current=Number.isInteger(n)&&n>=1&&n<=count?n:current
    try{paint(canvas,scene,sheet,current)}catch(e){fail(e.message);return}
    style.textContent='@page{size:'+width+'mm '+height+'mm;margin:0}@media print{#foglioPianta{width:'+width+'mm;height:'+height+'mm}}'
    const single=count===1
    page.value=String(current);page.max=String(count)
    q('[data-count]').textContent='di '+count
    q('[data-prev]').disabled=current===1
    q('[data-next]').disabled=current===count
    nav.hidden=batch.hidden=single
    if(!single){
      const {row,col}=printTile(sheet,current)
      status.textContent=format+' '+dir+' · Scala '+stamp(k)+' · Riga '+(row+1)+'/'+rows+' · Colonna '+(col+1)+'/'+cols
      guide.textContent='Accosta i bordi dei riquadri da sinistra a destra, poi passa alla riga sotto.'+
        (fit<=10000?' Per un foglio unico scegli almeno 1:'+fit+'.':'')
    }else{
      status.textContent=format+' '+dir+' · '+width+' × '+height+' mm · Scala '+stamp(k)
      guide.textContent=''
    }
    status.classList.remove('stampaErrore')
    print.textContent=single?'Stampa':'Stampa foglio '+current
    pdf.textContent=single?'Scarica PDF':'PDF foglio '+current
    batch.textContent=count<=maxPages?'PDF tutti i '+count+' fogli':'PDF fogli '+current+'–'+Math.min(count,current+maxPages-1)
    if(current===count&&count>maxPages)batch.hidden=true
    print.disabled=pdf.disabled=canvas.hidden=false
  }
  function refresh(){
    if(busy)return
    q('[data-extra]').hidden=scale.value!=='custom'
    try{
      const k=denominator(scale.value==='custom'?custom.value:scale.value)
      sheet=printLayout(scene,k,paper.value,direction.value)
      if(!sheet){fail('Nessun elemento visibile da stampare.');return}
      show(1)
      if(sheet)try{globalThis.localStorage.setItem(memory,String(k))}catch{/* Preferenza facoltativa. */}
    }catch(error){fail(error.message)}
  }
  q('[data-close]').onclick=()=>dialog.close()
  q('.stampaOpzioni').onchange=refresh
  custom.oninput=refresh
  page.onchange=()=>show(Number(page.value))
  q('[data-prev]').onclick=()=>show(current-1)
  q('[data-next]').onclick=()=>show(current+1)
  print.onclick=()=>window.print()
  function before(){
    if(!sheet||!dialog.open)return
    canvas.id='foglioPianta'
    document.body.append(canvas)
    document.body.classList.add('stampaAttiva')
  }
  function after(){
    canvas.removeAttribute('id')
    q('.stampaPreview').append(canvas)
    document.body.classList.remove('stampaAttiva')
  }
  async function download(many){
    if(!sheet||busy)return
    const first=many&&sheet.count<=maxPages?1:current
    const last=many?Math.min(sheet.count,first+maxPages-1):current
    const controls=dialog.querySelectorAll('select,input,footer button,.stampaNav button')
    busy=true
    for(const c of controls)c.disabled=true
    try{
      const pages=[]
      const source=many?document.createElement('canvas'):canvas
      for(let i=first;i<=last;i++){
        if(!dialog.open)return
        if(many){
          status.textContent='Preparo il foglio '+i+' di '+last+'…'
          paint(source,scene,sheet,i)
        }
        const file=await new Promise(resolve=>source.toBlob(resolve,'image/jpeg',.98))
        if(!file||file.type!=='image/jpeg')throw Error('PDF non disponibile. Usa il pulsante Stampa.')
        pages.push(new Uint8Array(await file.arrayBuffer()))
      }
      const {save}=await import('../ui.js')
      const data=planPDF(pages,sheet)
      const tag=sheet.count===1?'':'-f'+first+(first===last?'':'-'+last)
      if(dialog.open)save(data,'ARTECNA-Pianta-'+sheet.format+'-1-'+sheet.scale+tag+'.pdf')
    }catch(error){fail(error.message)}
    finally{
      busy=false
      for(const c of controls)c.disabled=false
      if(dialog.open&&sheet)show(current)
      else if(!sheet)print.disabled=pdf.disabled=true
    }
  }
  pdf.onclick=()=>download(false)
  batch.onclick=()=>download(true)
  window.addEventListener('beforeprint',before)
  window.addEventListener('afterprint',after)
  dialog.onclose=()=>{
    window.removeEventListener('beforeprint',before)
    window.removeEventListener('afterprint',after)
    after();style.remove();dialog.remove()
  }
  document.body.append(dialog)
  dialog.showModal()
  refresh()
  return dialog
}
