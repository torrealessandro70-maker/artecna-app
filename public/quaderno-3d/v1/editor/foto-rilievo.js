import {finishes} from './project.js'
import {formatLength,parseLength,unit,areaText} from '../units.js'
import {campionePosa,disegnaFinitura} from './texture-superfici.js'
import {camera,fit} from './view.js'
import {render} from './render.js'
import {angoliFoto,esempiSufficienti,imparaMaschera,pennello,posizioneFoto,proporzione,simulaFoto,stanzaFoto,superficieFoto} from './foto-rilievo-calcolo.js'

function canvas(w,h){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  return c
}
function trama(width,height,coat){
  const scale=1400/Math.max(width,height),c=canvas(Math.ceil(width*scale),Math.ceil(height*scale))
  const g=c.getContext('2d')
  g.fillStyle=coat.color;g.fillRect(0,0,c.width,c.height)
  g.scale(scale,scale)
  disegnaFinitura(g,scale,campionePosa(coat.material,coat.finish),0,width,0,height)
  return g.getImageData(0,0,c.width,c.height)
}
async function apriImmagine(file){
  if(!file||!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>25*1024*1024)
    throw Error('Scegli una foto JPG, PNG o WebP fino a 25 MB.')
  const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'})
  try{
    const {width,height}=bitmap
    if(Math.min(width,height)<64||width*height>60000000)
      throw Error('Scegli una foto con almeno 64 pixel per lato e al massimo 60 megapixel.')
    const k=Math.min(1,1600/Math.max(width,height))
    const c=canvas(Math.round(k*width),Math.round(k*height)),g=c.getContext('2d')
    g.fillStyle='white';g.fillRect(0,0,c.width,c.height)
    g.drawImage(bitmap,0,0,c.width,c.height)
    return c
  }finally{bitmap.close()}
}
const campo=(name,label,value)=>'<label>'+label+' · '+unit()+'<input autocomplete="off" inputmode="decimal" maxlength="24" name="'+name+'" value="'+formatLength(value)+'"></label>'
const bottoni=[['punti','Angoli'],['zona','Trova zona'],['togli','Escludi'],['unisci','Aggiungi'],['colore','Campiona']]
const aiuto={
  punti:'Trascina A e B agli estremi della larghezza. Porta C e D sugli altri due angoli in senso orario.',
  zona:'Tocca un punto della superficie per seguirne i bordi in base al colore e alla luce. Regola la tolleranza.',
  togli:'Trascina per lasciare visibili oggetti, aperture e arredi.',
  unisci:'Trascina sulle zone da rivestire, entro il contorno.',
  colore:'Tocca il colore da riprodurre sulla superficie.'
}
const bot=(action,title,cls='plain')=>'<button class="'+cls+'" data-foto="'+action+'">'+title+'</button>'
function contenuto(scene){
  const pos=posizioneFoto(scene)
  return `<header><div><h2>Foto e rilievo</h2><p>Simula una finitura e ricostruisci una stanza rettangolare dalle misure verificate.</p></div>
    <button class="q3close" aria-label="Chiudi" data-foto="close">×</button></header>
    <section class="frFile">
      <label class="frScegli">Apri foto<input name="foto" type="file" accept="image/jpeg,image/png,image/webp"></label>
      <span>JPG, PNG o WebP · La foto resta su questo dispositivo e non viene inclusa nel modello.</span>
    </section>
    <div class="frIntro"><h3>Scegli una foto o trascinala qui</h3><p>Inquadra tutti e quattro gli angoli del pavimento o di una parete.
      Tieni a portata di mano le misure rilevate sul posto.</p></div>
    <div class="frBody" hidden>
      <section class="frFoto">
        <div class="frTools">${bottoni.map(([k,t])=>bot(k,t)).join('')}</div>
        <p data-hint></p>
        <div class="frStage"><canvas data-photo aria-label="Fotografia con angoli regolabili e maschera"></canvas></div>
        <label class="frSplit">Prima<input type="range" min="0" max="100" value="0" name="split" aria-label="Confronta prima e dopo">Dopo</label>
        <div class="frTools">${bot('guida','Nascondi contorno')}${bot('full','Riempi')}${bot('undo','Annulla ritocco')}</div>
        <div class="frGrid">
          <label>Tolleranza<input type="range" name="tolerance" min="4" max="120" value="40"></label>
          <label>Pennello<input type="range" name="brush" min="1" max="50" value="12"></label>
        </div>
        <div class="frLearn"><div class="frTools">${bot('learn','Impara dai ritocchi','soft')}${bot('labels','Mostra esempi')}</div>
          <p>Passa Aggiungi sulla superficie e poi Escludi su un oggetto. Con entrambi gli esempi puoi estendere la maschera per colore, luce e trama. I campioni restano nella foto aperta.</p></div>
        <p data-nota role="status"></p>
        <div class="frTools">${bot('save','Dopo PNG','soft')}${bot('compare','Confronto PNG','soft')}</div>
      </section>
      <section class="frOptions">
        <label>Superficie nella foto<select name="plane"><option value="floor">Pavimento</option><option value="wall">Parete frontale</option></select></label>
        <h3>Finitura in prospettiva</h3>
        <label>Materiale<select name="material">${Object.entries(finishes).map(([k,[nome]])=>'<option value="'+k+'">'+nome+'</option>').join('')}</select></label>
        <div class="frGrid">
          <label>Colore<input type="color" name="color"></label>
          <label>Copertura<input type="range" name="opacity" min="0" max="100" value="92"></label>
          ${campo('tileX','Formato X',.6)}${campo('tileY','Formato Y',.6)}
          ${campo('joint','Fuga',.002)}
          <label>Posa<select name="layout"><option value="original">Originale</option><option value="straight">Dritta</option><option value="half">Sfalsata</option><option value="herringbone">Spina</option></select></label>
        </div>
        <h3>Misure interne</h3>
        <p>Parti dalla larghezza reale AB. Le misure iniziali sono di esempio. Verifica gli angoli e tutte le quote prima di creare la stanza.</p>
        <div class="frGrid">
          ${campo('width','Larghezza AB',4)}${campo('depth','Profondità',3)}
          ${campo('height','Altezza',2.8)}${campo('thickness','Spessore muro',.15)}
        </div>
        <div class="frGrid"><label>Focale equiv. · mm<input name="focus" inputmode="decimal" value="26" maxlength="6"></label>${bot('estimate','Stima BC','soft')}</div>
        <p data-estimate></p>
        <canvas data-preview width="550" height="300" aria-label="Anteprima della stanza da aggiungere"></canvas>
        <p data-room></p>
        <details><summary>Posizione sul piano attivo</summary><div class="frGrid">
          ${campo('x','Origine X',pos.x)}${campo('y','Origine Y',pos.y)}
          <label>Rotazione · °<input name="angle" inputmode="decimal" value="0" maxlength="8"></label></div></details>
        <label class="frCheck"><input type="checkbox" name="applyFinish" checked>Usa la finitura sull’intera superficie del modello</label>
        <label class="frCheck"><input type="checkbox" name="checked">Ho verificato le misure della stanza</label>
        ${bot('apply','Aggiungi stanza al disegno','primary full')}
      </section>
    </div><p class="q3warn" role="alert"></p>`
}

export function apriFoto(scene,{onApply}){
  const dialog=document.createElement('dialog')
  dialog.className='q3dialog frDialog'
  dialog.setAttribute('aria-label','Foto e rilievo')
  dialog.innerHTML=contenuto(scene)
  const el=q=>dialog.querySelector(q),field=name=>el('[name="'+name+'"]'),button=name=>el('[data-foto="'+name+'"]')
  const value=name=>field(name).value,num=name=>Number(value(name).replace(',','.')),measure=name=>parseLength(value(name))
  const isWall=()=>value('plane')==='wall'
  const stage=el('[data-photo]'),ctx=stage.getContext('2d'),preview=el('[data-preview]')
  const error=text=>{el('[role=alert]').textContent=text}
  const nota=text=>{el('[data-nota]').textContent=text}
  let showLabels=false
  let source,original,after,points,seed,mask,labels,W,H,drag,mode='punti',guides=true,history=[],timer,ready=false,serial=0
  function saveState(){
    if(history.length>=4)history.shift()
    history.push({points:structuredClone(points),mask:mask.slice(),labels:labels.slice(),seed,note:el('[data-nota]').textContent})
    button('undo').disabled=false
  }
  function scelta(k){
    mode=k
    for(const [key] of bottoni)button(key).setAttribute('aria-pressed',String(key===mode))
    el('[data-hint]').textContent=aiuto[mode]
    if(mode==='punti')guides=true
    draw()
  }
  function plane(){
    if(!original)return
    seed={x:W*.5,y:H*(isWall()?.37:.85)}
    const selection=angoliFoto(original,seed,num('tolerance'),isWall())
    points=selection.points
    labels=new Int8Array(W*H)
    showLabels=false;button('labels').textContent='Mostra esempi'
    mask=selection.mask
    if(!selection.found)mask.fill(1)
    nota(selection.found?'Contorno proposto dal colore. Verifica gli spigoli e correggi la maschera.':
      'Bordi incerti. Sistema i quattro punti oppure scegli Trova zona.')
    field('material').value=isWall()?'intonaco':'rovere'
    field('checked').checked=false;el('[data-estimate]').textContent=''
    history=[];button('undo').disabled=true
    scelta('punti');impostaMateriale();update()
  }
  async function load(file){
    const token=++serial
    error('')
    try{
      const image=await apriImmagine(file)
      if(!dialog.open||token!==serial)return
      W=stage.width=image.width;H=stage.height=image.height
      source=image;original=source.getContext('2d').getImageData(0,0,W,H)
      after=canvas(W,H);after.getContext('2d').drawImage(source,0,0)
      field('split').value='0'
      el('.frIntro').hidden=true;el('.frBody').hidden=false
      plane()
    }catch(e){if(token===serial)error(e.message||'La foto non si apre. Prova con un JPG.')}
  }
  function impostaMateriale(){
    const material=value('material'),sample=campionePosa(material)
    field('color').value=finishes[material][1]
    field('tileX').value=formatLength(sample.width||.6)
    field('tileY').value=formatLength(sample.height||.6)
    field('joint').value=formatLength(['intonaco','cemento','erba','vetro','metallo','pv_microcemento'].includes(material)?0:.002)
    field('layout').value='original'
  }
  function finitura(){
    const width=measure('tileX'),height=measure('tileY'),joint=measure('joint')
    if(!(width>=.01&&width<=20&&height>=.01&&height<=20&&joint>=0&&joint<=.05&&joint<Math.min(width,height)))
      throw Error('Verifica formato e fuga del materiale.')
    return {material:value('material'),color:value('color'),finish:{width,height,joint,angle:0,grout:'#cbcbc8',layout:value('layout')}}
  }
  function stato(){
    const width=measure('width'),depth=measure('depth'),height=measure('height'),thickness=measure('thickness')
    return {width,depth,height,thickness,x:measure('x'),y:measure('y'),angle:num('angle'),wall:isWall(),
      ...(field('applyFinish').checked?{coating:finitura()}:{})}
  }
  function split(g,fraction){
    g.drawImage(after,0,0)
    const cut=Math.round(fraction*W)
    if(cut>0)g.drawImage(source,0,0,cut,H,0,0,cut,H)
    if(cut>0&&cut<W){
      g.strokeStyle='white';g.lineWidth=Math.max(2,W/370)
      g.beginPath();g.moveTo(cut,0);g.lineTo(cut,H);g.stroke()
    }
  }
  function draw(){
    if(!source)return
    split(ctx,num('split')/100)
    button('guida').textContent=guides?'Nascondi contorno':'Mostra contorno'
    if(showLabels){
      const samples=ctx.getImageData(0,0,W,H)
      for(let j=0;j<labels.length;j++)if(labels[j]){
        samples.data[j*4]=labels[j]===1?30:240
        samples.data[j*4+1]=labels[j]===1?210:42
        samples.data[j*4+2]=72
      }
      ctx.putImageData(samples,0,0)
    }
    if(!guides)return
    const scale=W/Math.max(1,stage.getBoundingClientRect().width)
    ctx.save();ctx.beginPath()
    for(const [j,p] of points.entries())if(j)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y)
    ctx.closePath();ctx.strokeStyle='#123454';ctx.lineWidth=3*scale;ctx.stroke()
    ctx.strokeStyle='#ffcb59';ctx.lineWidth=1.5*scale;ctx.stroke()
    if(mode==='punti')for(const [j,p] of points.entries()){
      ctx.fillStyle='#135bb8';ctx.beginPath();ctx.arc(p.x,p.y,11*scale,0,2*Math.PI);ctx.fill()
      ctx.strokeStyle='white';ctx.lineWidth=1.5*scale;ctx.stroke()
      ctx.fillStyle='white';ctx.font='bold '+12*scale+'px sans-serif';ctx.textBaseline='middle';ctx.textAlign='center'
      ctx.fillText('ABCD'[j],p.x,p.y)
    }
    ctx.restore()
  }
  function update(){
    clearTimeout(timer)
    ready=false
    button('apply').disabled=button('save').disabled=button('compare').disabled=true
    if(!original)return
    button('learn').disabled=!esempiSufficienti(labels)
    error('')
    try{
      const state=stato(),{width,height,depth}=state
      const length=isWall()?height:depth
      if(!(width>=.3&&width<=100&&length>=.3&&length<=100))throw Error('Indica le misure della superficie.')
      const pixels=simulaFoto(original,trama(width,length,finitura()),points,mask,num('opacity')/100)
      after.getContext('2d').putImageData(new ImageData(pixels,W,H),0,0)
      draw()
      button('save').disabled=button('compare').disabled=false
      const {next}=stanzaFoto(scene,state)
      const model={items:next.items.slice(-5)}
      const v={plan:false,az:.48,el:.72}
      fit(v,model,preview.width,preview.height)
      const g=preview.getContext('2d')
      g.fillStyle='#f0f5fa';g.fillRect(0,0,preview.width,preview.height)
      render(g,model,camera(preview.width,preview.height,v),{cut:true,grid:false})
      el('[data-room]').textContent='Pavimento '+areaText(width*depth)+' · '+(width*depth*height).toLocaleString('it-IT',{maximumFractionDigits:2})+' m³'
      ready=true;button('apply').disabled=!field('checked').checked
    }catch(e){
      if(button('save').disabled)after.getContext('2d').drawImage(source,0,0)
      preview.getContext('2d').clearRect(0,0,preview.width,preview.height)
      el('[data-room]').textContent=''
      error(e.message);draw()
    }
  }
  function tempo(){
    button('apply').disabled=true
    clearTimeout(timer);timer=setTimeout(update,75)
  }
  function coord(event){
    const r=stage.getBoundingClientRect()
    return {x:Math.min(W-1,Math.max(0,(event.clientX-r.left)*W/r.width)),y:Math.min(H-1,Math.max(0,(event.clientY-r.top)*H/r.height))}
  }
  function adjust(p){
    if(mode==='punti'){
      points[drag.index]=p
      field('checked').checked=false;el('[data-estimate]').textContent=''
    }else if(mode==='unisci'||mode==='togli'){
      pennello(mask,W,H,drag.last,p,num('brush')*W/stage.getBoundingClientRect().width,mode==='unisci'?1:0)
      pennello(labels,W,H,drag.last,p,num('brush')*W/stage.getBoundingClientRect().width,mode==='unisci'?1:-1)
      drag.last=p
    }
    draw();tempo()
  }
  stage.onpointerdown=e=>{
    if(drag||e.button!==0||!original)return
    const p=coord(e)
    if(mode==='colore'){
      const i=4*(Math.floor(p.x)+W*Math.floor(p.y))
      field('color').value='#'+[...original.data.slice(i,i+3)].map(n=>n.toString(16).padStart(2,'0')).join('')
      return update()
    }
    saveState()
    if(mode==='zona'){
      seed=p;mask=superficieFoto(original,p,num('tolerance')).mask
      nota('Zona selezionata. Aggiungi o escludi le parti con il pennello.')
      return update()
    }
    stage.setPointerCapture(e.pointerId)
    const distances=points.map(a=>Math.hypot(p.x-a.x,p.y-a.y))
    drag={id:e.pointerId,index:distances.indexOf(Math.min(...distances)),last:p}
    adjust(p)
  }
  stage.onpointermove=e=>{if(drag?.id===e.pointerId)adjust(coord(e))}
  stage.onpointerup=stage.onpointercancel=e=>{if(drag?.id===e.pointerId){drag=null;update()}}
  button('full').onclick=()=>{saveState();mask.fill(1);labels.fill(0);nota('Contorno pieno. Esempi azzerati.');update()}
  button('learn').onclick=()=>{
    try{
      const learned=imparaMaschera(original,labels,mask)
      saveState();mask=learned.mask
      nota(learned.changed?'Maschera aggiornata dagli esempi. Verifica gli spigoli o usa Annulla ritocco.':'Maschera già coerente con gli esempi.')
      update()
    }catch(e){error(e.message)}
  }
  button('labels').onclick=()=>{
    showLabels=!showLabels
    button('labels').textContent=showLabels?'Nascondi esempi':'Mostra esempi'
    if(showLabels)nota('Verde per Aggiungi, rosso per Escludi. I segni di esempio non vengono esportati.')
    else nota('')
    draw()
  }
  button('undo').onclick=()=>{
    if(!history.length)return
    const previous=history.pop()
    ;({points,mask,labels,seed}=previous)
    nota(previous.note)
    button('undo').disabled=!history.length
    field('checked').checked=false;el('[data-estimate]').textContent=''
    update()
  }
  button('estimate').onclick=()=>{
    try{
      const width=measure('width')
      if(!(width>=.3&&width<=100))throw Error('Indica prima la larghezza AB rilevata sul posto.')
      const {ratio,auto,focale}=proporzione(points,W,H,num('focus'))
      const length=ratio*width
      if(!(length>=.3&&length<=(isWall()?20:100)))throw Error('Stima non plausibile. Correggi i punti o inserisci la misura reale.')
      field(isWall()?'height':'depth').value=formatLength(length)
      field('checked').checked=false
      el('[data-estimate]').textContent=(isWall()?'Altezza':'Profondità')+' stimata da AB e '+
        (auto?'dai punti di fuga':'dalla focale ipotizzata')+' ('+Math.round(focale)+' mm). Verifica con il metro.'
      update()
    }catch(e){error(e.message)}
  }
  button('guida').onclick=()=>{guides=!guides;draw()}
  for(const [k] of bottoni)button(k).onclick=()=>scelta(k)
  field('foto').onchange=e=>{const f=e.target.files[0];if(f)load(f);e.target.value=''}
  dialog.ondragover=e=>{e.preventDefault()}
  dialog.ondrop=e=>{e.preventDefault();load(e.dataTransfer.files[0])}
  field('plane').onchange=plane
  field('tolerance').onchange=()=>{saveState();mask=superficieFoto(original,seed,num('tolerance')).mask;update()}
  field('split').oninput=draw
  el('.frOptions').oninput=e=>{
    const name=e.target.name
    if(name==='plane')return
    if(name==='material')impostaMateriale()
    if(['width','depth','height','thickness','focus'].includes(name)){
      field('checked').checked=false;el('[data-estimate]').textContent=''
    }
    if(name==='checked')update()
    else tempo()
  }
  function download(compare){
    update()
    if(button('save').disabled)return
    const out=canvas(W,H),g=out.getContext('2d'),pct=num('split')
    split(g,compare?(pct>0&&pct<100?pct/100:.5):0)
    out.toBlob(blob=>{
      if(!blob){error('Impossibile creare il PNG.');return}
      const url=URL.createObjectURL(blob),a=document.createElement('a')
      a.href=url;a.download='ARTECNA-'+(compare?'prima-dopo':'simulazione')+'.png';a.click()
      setTimeout(()=>URL.revokeObjectURL(url),20000)
    },'image/png')
  }
  button('save').onclick=()=>download(false)
  button('compare').onclick=()=>download(true)
  button('apply').onclick=()=>{
    if(!ready||!field('checked').checked)return
    try{
      const {next,ids}=stanzaFoto(scene,stato())
      if(onApply(next,ids)!==false)dialog.close()
      else error('Verifica la posizione della stanza prima di aggiungerla.')
    }catch(e){error(e.message)}
  }
  button('close').onclick=()=>dialog.close()
  dialog.onclose=()=>{clearTimeout(timer);serial++;dialog.remove()}
  document.body.append(dialog);dialog.showModal()
  return dialog
}
