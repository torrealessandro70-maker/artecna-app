import {dist} from './geometry.js'
import {lengthText,formatLength,unit,parseLength} from '../units.js'
import {divisione,contorni,nomiParti,orientaLinea,facciaCompleta,zonaDi,pianoDi} from './linea-faccia.js'
import {campionePosa,disegnaFinitura} from './texture-superfici.js'
import {finishes} from './project.js'
import {proprietaMateriale,finituraDi} from './proprieta-materiale.js'

const nome=f=>finishes[f.material]?.[0].split(' · ')[0]||'Tinta unita'
function copiaFinitura({color,material,finish}){
  return {color,...(material?{material}:{}),...(finish?{finish:{...finish}}:{})}
}
export function finitureIniziali(w,side){
  const prima=w.coatings?.[side]||w
  if(prima.band)return [copiaFinitura(prima),copiaFinitura(prima.band.upper)]
  const intonaco=!prima.material||prima.material==='intonaco'
  return [intonaco?finituraDi({material:'pv_metro'}):copiaFinitura(prima),
    intonaco?{...copiaFinitura(prima),material:'intonaco'}:{color:finishes.intonaco[1],material:'intonaco'}]
}
export function impostaDivisione(w,side,lower,upper,taglio){
  const dst=copiaFinitura(lower)
  if(taglio)dst.band={...taglio,upper:copiaFinitura(upper)}
  w.coatings={...w.coatings,[side]:dst}
}

export function dividiFaccia(w,side,inizio,applica){
  const L=dist(w.a,w.b),H=w.h
  const current=w.coatings?.[side]
  let base=null,region='upper',old=current?.band
  if(old?.cuts){
    base=structuredClone(current)
    old=base.band.cuts.pop()
    if(!base.band.cuts.length)delete base.band.cuts
    region=old.region
  }
  const dialog=document.createElement('dialog')
  dialog.className='q3dialog q3divisione'
  dialog.setAttribute('aria-labelledby','titoloDivisione')
  dialog.innerHTML=`
    <header><div><h2 id="titoloDivisione">Dividi la faccia del muro</h2>
      <p>Traccia una linea tra due punti. Puoi regolare le misure anche dopo.</p></div>
      <button class="q3close" aria-label="Chiudi">×</button></header>
    <div class="q3divBody">
      <section>
        <div class="q3divMode" role="group" aria-label="Direzione della linea">
          <button data-dir="free">Libera</button><button data-dir="horizontal">Orizzontale</button><button data-dir="vertical">Verticale</button>
        </div>
        <label hidden>Zona da dividere <select data-zone></select></label>
        <canvas aria-label="Prospetto della faccia da dividere" width="1000" height="680"></canvas>
        <p class="q3divHint"></p>
        <button class="soft" data-preset>Orizzontale a 120 cm</button>
        <button class="primary" data-next>+ Altra divisione</button>
      </section>
      <section>
        <h3>Misure della linea · ${unit()}</h3>
        <p class="q3attesa">Disegna sul prospetto per leggere le misure oppure scegli 120 cm.</p>
        <div class="q3params" hidden></div>
        <p class="q3warn" role="alert"></p>
        <h3>Materiali</h3>
        <div class="q3finitureDoppie">
          <button data-part="0"></button><button data-part="1"></button>
        </div>
        <button class="plain" data-swap>Scambia i materiali</button>
        <p>La divisione riguarda solo questa faccia. Spessore, struttura e vani restano invariati.</p>
      </section>
    </div>
    <footer><button class="plain" data-unite>Rimuovi linea</button><button class="plain" data-cancel>Annulla</button>
      <button class="primary" data-save>Applica</button></footer>`
  const el=s=>dialog.querySelector(s),canvas=el('canvas'),ctx=canvas.getContext('2d')
  const form=el('.q3params'),ok=el('[data-save]'),hint=el('.q3divHint'),warn=el('.q3warn')
  const finiture=base?[copiaFinitura(zonaDi(base,region)),copiaFinitura(old.upper)]:finitureIniziali(w,side)
  const zone=el('[data-zone]'),next=el('[data-next]')
  function aggiornaZone(){
    zone.parentElement.hidden=!base
    if(!base)return
    zone.innerHTML=facciaCompleta(L,H,base).map(({key,finish},i)=>
      '<option value="'+key+'">Zona '+(i+1)+' · '+nome(finish)+'</option>').join('')
    zone.value=region
  }
  function composizione(active,unite){
    if(!base)return {...finiture[unite||0],...(active?{band:{...active,upper:finiture[1]}}:{})}
    const result=structuredClone(base)
    if(unite!==undefined||active){
      const dst=zonaDi(result,region)
      delete dst.material;delete dst.finish
      Object.assign(dst,copiaFinitura(finiture[unite||0]))
    }
    if(active)(result.band.cuts??=[]).push({...active,region,upper:copiaFinitura(finiture[1])})
    return result
  }
  const scale=Math.min(892/L,568/H)
  const x0=(canvas.width-L*scale)/2,z0=(canvas.height+H*scale)/2
  const pos=p=>[x0+p.x*scale,z0-p.z*scale]
  let mode='free',cut=old?old.line?{line:{...old.line}}:{height:old.height}:null
  let points=cut?contorni(L,H,cut).taglio:[],start=null,drag=null,ghost=null
  function buttons(){
    const labels=cut?nomiParti(cut):['Prima parte','Seconda parte']
    for(const [j,item] of finiture.entries()){
      const b=el('[data-part="'+j+'"]')
      b.innerHTML='<i style="background:'+item.color+'"></i><span><b>'+labels[j]+'</b>'+nome(item)+'</span><strong>Modifica</strong>'
    }
  }
  function paint(){
    const W=canvas.width,T=canvas.height
    ctx.clearRect(0,0,W,T)
    const preview=ghost||cut
    const parts=preview?contorni(L,H,preview):null
    ctx.save()
    ctx.translate(x0,z0);ctx.scale(scale,-scale)
    function riempi(poly,material){
      ctx.save()
      ctx.beginPath();poly.forEach(({x,z},j)=>{if(j)ctx.lineTo(x,z);else ctx.moveTo(x,z)})
      ctx.closePath();ctx.clip()
      ctx.fillStyle=material.color;ctx.fillRect(0,0,L,H)
      const m=finituraDi(material)
      disegnaFinitura(ctx,scale,campionePosa(m.material,m.finish),0,L,0,H)
      ctx.restore()
    }
    const labels=[]
    if(base){
      const result=composizione(preview)
      for(const {points,finish,key} of facciaCompleta(L,H,result)){
        riempi(points,finish)
        ctx.lineWidth=(key===region?4:2)/scale
        ctx.strokeStyle=key===region?'#0c5ead':'#42586e'
        ctx.stroke()
        const sum=points.reduce((a,p)=>({x:a.x+p.x,z:a.z+p.z}),{x:0,z:0})
        labels.push(pos({x:sum.x/points.length,z:sum.z/points.length}))
      }
      if(preview&&parts){
        const {nx,nz,d}=pianoDi(preview)
        const polygon=facciaCompleta(L,H,result).find(p=>p.key===region)
        parts.taglio=polygon?.points.filter(p=>Math.abs(p.x*nx+p.z*nz-d)<1e-8)||[]
      }
    }else if(parts){riempi(parts.sotto,finiture[0]);riempi(parts.sopra,finiture[1])}
    else riempi([{x:0,z:0},{x:L,z:0},{x:L,z:H},{x:0,z:H}],w.coatings?.[side]||w)
    ctx.lineWidth=2/scale;ctx.strokeStyle='#42586e';ctx.strokeRect(0,0,L,H)
    ctx.fillStyle='#f9fbfe'
    for(const o of w.openings){
      const x=o.at-o.w/2
      ctx.fillRect(x,o.sill,o.w,o.h)
      ctx.strokeRect(x,o.sill,o.w,o.h)
      if(o.kind==='window')ctx.strokeRect(x+.02,o.sill+.02,o.w-.04,o.h-.04)
    }
    ctx.restore()
    ctx.fillStyle='#344e69';ctx.font='600 25px sans-serif';ctx.textBaseline='middle'
    ctx.textAlign='center'
    for(const [i,[x,y]] of labels.entries()){
      ctx.fillStyle='#135bb8';ctx.beginPath();ctx.arc(x,y,20,0,Math.PI*2);ctx.fill()
      ctx.fillStyle='white';ctx.fillText(String(i+1),x,y)
    }
    ctx.fillStyle='#344e69'
    ctx.fillText('A',x0-23,z0);ctx.fillText('B',W-x0+23,z0)
    ctx.fillText(lengthText(L),W/2,z0+30);ctx.fillText('H '+lengthText(H),W/2,T-z0-28)
    if(parts?.taglio.length===2){
      ctx.beginPath();ctx.moveTo(...pos(parts.taglio[0]));ctx.lineTo(...pos(parts.taglio[1]))
      ctx.strokeStyle='#fff';ctx.lineWidth=9;ctx.stroke()
      ctx.strokeStyle='#cc4e00';ctx.lineWidth=5;ctx.stroke()
    }
    const marks=start?[start,...(drag?.end?[drag.end]:[])]:points
    for(const p of marks){
      ctx.beginPath();ctx.arc(...pos(p),10,0,Math.PI*2);ctx.fillStyle='#095cab';ctx.fill()
      ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke()
    }
  }
  function direzione(next){
    mode=next
    for(const b of dialog.querySelectorAll('[data-dir]'))b.setAttribute('aria-pressed',String(b.dataset.dir===mode))
  }
  function fields(){
    const horizontal=cut?.height!==undefined,vertical=cut?.line?.nz===0
    const v=(id,label,n)=>'<label>'+label+'<input id="'+id+'" inputmode="decimal" autocomplete="off" maxlength="24" value="'+formatLength(n)+'"></label>'
    el('.q3attesa').hidden=!!cut;form.hidden=!cut
    form.innerHTML=!cut?'':horizontal?v('divQuota','Quota dalla base',cut.height):vertical?v('divDist','Distanza da A',points[0].x):
      points.map((p,j)=>v('divX'+j,'Punto '+(j+1)+' · da A',p.x)+v('divZ'+j,'Quota '+(j+1),p.z)).join('')
    form.classList.toggle('q3sola',!!(horizontal||vertical))
    ok.disabled=!cut;next.disabled=!cut||(base?.band?.cuts?.length||0)>=14
  }
  function set(a,b,numeric=false){
    try{
      const k=divisione(L,H,a,b)
      if(base&&facciaCompleta(L,H,composizione(k)).length!==zone.options.length+1)
        throw Error('La linea deve attraversare la zona selezionata.')
      cut=k;points=[a,b];ghost=start=drag=null
      warn.textContent='';ok.disabled=false;next.disabled=(base?.band?.cuts?.length||0)>=14
      if(!numeric)fields()
      hint.textContent='Per dividere ancora, premi Altra divisione e scegli la zona.'
      buttons();paint()
    }catch(error){warn.textContent=error.message;ok.disabled=next.disabled=true;paint()}
  }
  function parse(){
    const n=id=>parseLength(el('#'+id).value)
    if(el('#divQuota')){
      const z=n('divQuota')
      set({x:0,z},{x:L,z},true)
    }else if(el('#divDist')){
      const x=n('divDist')
      set({x,z:0},{x,z:H},true)
    }else set({x:n('divX0'),z:n('divZ0')},{x:n('divX1'),z:n('divZ1')},true)
  }
  function coord(e){
    const r=canvas.getBoundingClientRect()
    const clamp=(n,max)=>Math.max(0,Math.min(max,Math.round(n*1000)/1000))
    return {x:clamp(((e.clientX-r.left)*canvas.width/r.width-x0)/scale,L),
      z:clamp((z0-(e.clientY-r.top)*canvas.height/r.height)/scale,H)}
  }
  const endPoint=e=>orientaLinea(start,coord(e),e.shiftKey?'ortho':mode)
  canvas.onpointerdown=e=>{
    if(e.button!==0||drag)return
    canvas.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,second:!!start}
    start??=coord(e)
    hint.textContent='Indica il secondo punto della linea.'
    paint()
  }
  canvas.onpointermove=e=>{
    if(!start||drag&&drag.id!==e.pointerId)return
    const end=endPoint(e)
    if(drag)drag.end=end
    try{ghost=divisione(L,H,start,end)}catch{ghost=null}
    paint()
  }
  canvas.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return
    const ready=drag.second||Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4
    drag=null
    if(!ready)return
    const a=start,b=endPoint(e)
    start=ghost=null
    set(a,b)
  }
  canvas.onpointercancel=()=>{start=drag=ghost=null;paint()}
  for(const btn of dialog.querySelectorAll('[data-dir]'))btn.onclick=()=>{
    direzione(btn.dataset.dir)
    if(!cut||mode==='free')return
    const [a,b]=contorni(L,H,cut).taglio
    const x=(a.x+b.x)/2,z=(a.z+b.z)/2
    if(mode==='horizontal')set({x:0,z},{x:L,z})
    else set({x,z:0},{x,z:H})
  }
  el('[data-preset]').hidden=H<1.201
  el('[data-preset]').onclick=()=>{direzione('horizontal');set({x:0,z:1.2},{x:L,z:1.2})}
  form.oninput=parse
  form.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();ok.click()}}
  for(const btn of dialog.querySelectorAll('[data-part]'))btn.onclick=()=>{
    const j=Number(btn.dataset.part)
    proprietaMateriale(finiture[j],{
      descrizione:'La finitura sarà applicata alla parte indicata del muro.',
      conferma:'Usa questa finitura',
      applica:value=>{finiture[j]=value;buttons();paint()}
    })
  }
  el('[data-swap]').onclick=()=>{finiture.reverse();buttons();paint()}
  function cambiaZona(){
    region=zone.value
    finiture[0]=copiaFinitura(zonaDi(base,region))
    cut=start=drag=ghost=null;points=[]
    hint.textContent='Traccia una linea nella zona '+(zone.selectedIndex+1)+'.'
    warn.textContent=''
    direzione('free');buttons();fields();paint()
  }
  zone.onchange=cambiaZona
  next.onclick=()=>{
    if(!cut||next.disabled)return
    base=composizione(cut)
    region=base.band.cuts?'r'+(base.band.cuts.length-1):'upper'
    el('[data-unite]').hidden=true
    el('.q3divKeep')?.remove()
    aggiornaZone();cambiaZona()
  }
  aggiornaZone()
  el('[data-unite]').hidden=!old
  if(base)el('[data-unite]').textContent='Rimuovi ultima linea'
  el('[data-unite]').onclick=()=>{
    const btn=el('[data-unite]')
    btn.hidden=true
    const keep=document.createElement('div')
    keep.className='q3divKeep'
    keep.textContent='Mantieni '
    for(const [j,label] of nomiParti(old).entries()){
      const button=document.createElement('button')
      button.textContent=label
      button.onclick=()=>save(j)
      keep.append(button)
    }
    btn.after(keep)
  }
  function save(unite){
    try{
      const result=composizione(unite===undefined?cut:null,unite)
      if(applica(copiaFinitura(result),result.band?.upper,result.band||null)!==false)dialog.close()
      else warn.textContent='Controlla la posizione della linea e le dimensioni della parete.'
    }catch(error){warn.textContent=error.message}
  }
  ok.onclick=()=>{if(cut&&!ok.disabled)save()}
  dialog.onclose=()=>dialog.remove()
  el('[data-cancel]').onclick=el('.q3close').onclick=()=>dialog.close()
  hint.textContent='Trascina sulla parete oppure tocca due punti. A e B sono gli estremi del muro.'
  direzione(cut?.height?'horizontal':cut?.line?.nz===0?'vertical':mode);fields();buttons()
  if(inizio)set(...inizio)
  if(inizio&&cut?.height)direzione('horizontal')
  document.body.append(dialog)
  dialog.showModal();paint()
  return dialog
}
