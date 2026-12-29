import {formatLength,parseLength,unit} from '../units.js'
import {creaMotore} from './visore-ray.js'

const memorie=new WeakMap()
const sorgenti=6,materiali=8
const intervallo=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b
export function parametriVisore(v){
  return (v.fase===undefined||['current','before','after','split'].includes(v.fase))&&
    (v.separatore===undefined||intervallo(v.separatore,.01,.99))&&
    (v.morbidezza===undefined||intervallo(v.morbidezza,0,.2))&&
    (v.luci===undefined||Array.isArray(v.luci)&&v.luci.length<=sorgenti&&v.luci.every(l=>
      l&&Array.isArray(l.p)&&l.p.length===3&&l.p.every(x=>intervallo(x,-500,500))&&
      intervallo(l.kelvin,2700,6500)&&intervallo(l.potenza,0,20)&&intervallo(l.raggio,.01,1)))
}
// Le vecchie scene non contengono questi campi. Mantieni i valori di
// partenza e scarta eventuali attributi ulteriori dei JSON importati.
export function luciVista(v={}){
  return {fase:v.fase??'current',separatore:v.separatore??.5,morbidezza:v.morbidezza??.045,
    luci:(v.luci||[]).map(({p,potenza,kelvin,raggio})=>({p:[...p],potenza,kelvin,raggio}))}
}
const controllo=(k,n,min,max,step,v)=>`<label class="v-range">${n} <output data-val="${k}"></output><input data-q="${k}" type="range" min="${min}" max="${max}" step="${step}" value="${v}"></label>`
const pulsante=(k,s)=>`<button type="button" data-q="${k}">${s}</button>`
const campo=(k,n,v='')=>`<label>${n} (${unit()})<input data-q="${k}" type="text" inputmode="decimal" value="${v}" maxlength="18"></label>`
export function pannelloLuci(){
  return `<section><h2>Prima e dopo</h2>
    <label>Fasi del lavoro<select data-q="fase">
      <option value="current">Come nel disegno</option><option value="before">Stato di fatto</option>
      <option value="after">Progetto</option><option value="split">Confronto prima / dopo</option>
    </select></label>
    <div data-q="divisore">${controllo('separatore','Posizione del confronto',1,99,1,50)}
      <p>Prima a sinistra, dopo a destra. Il PNG mantiene la stessa divisione.</p>
    </div>
  </section>
  <section><h2>Luci artificiali</h2>
    <p>Aggiungi fino a sei punti luce. Posali con un clic o indica le coordinate.</p>
    <div class="v-buttons">${pulsante('aggiungi','Nuova luce')}${pulsante('posa','Posa luce')}</div>
    <div data-q="lampada" class="v-campi">
      <label>Punto luce<select data-q="attiva"></select></label>
      <div class="v-coordinate">${['x','y','z'].map(k=>campo(k,k.toUpperCase())).join('')}</div>
      ${controllo('potenza','Intensità',0,2000,5,200)}
      ${controllo('kelvin','Temperatura',2700,6500,100,3000)}
      ${controllo('raggio','Raggio sorgente',1,100,1,10)}
      ${pulsante('togli','Rimuovi luce')}
    </div>
    ${controllo('morbidezza','Morbidezza ombre solari',0,100,1,30)}
  </section>
  <section><h2>Materiale da foto</h2>
    <p>Seleziona un campione JPG, PNG o WebP. La foto resta su questo dispositivo durante la sessione e appare nel PNG.</p>
    <input data-q="file" type="file" accept="image/jpeg,image/png,image/webp" hidden>
    ${pulsante('scegli','Scegli foto')}
    <div data-q="campione" class="v-campi" hidden>
      <img alt="Campione della finitura">
      <label>Applica a<select data-q="ambito">
        <option value="faccia">Faccia cliccata</option><option value="elemento">Elemento</option>
        <option value="materiale">Tutto il materiale</option></select></label>
      <div class="v-coordinate">${campo('larghezza','Larghezza',formatLength(1))}${campo('altezza','Altezza',formatLength(1))}</div>
      ${controllo('angolo','Rotazione',0,360,5,0)}
      ${controllo('ruvida','Rugosità',5,100,1,60)}
      ${pulsante('applica','Applica con un clic')}
    </div>
    ${pulsante('annulla','Rimuovi ultima foto')}
    <p data-q="esito" role="status"></p>
  </section>`
}

async function campione(file){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>15*1024*1024)
    throw Error('Scegli un file JPG, PNG o WebP entro 15 MB.')
  const img=await createImageBitmap(file)
  try{
    const c=document.createElement('canvas'),s=Math.min(1,512/Math.max(img.width,img.height))
    const w=c.width=Math.max(1,Math.round(img.width*s)),h=c.height=Math.max(1,Math.round(img.height*s))
    const ctx=c.getContext('2d')
    ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h)
    return {w,h,pixel:ctx.getImageData(0,0,w,h).data,anteprima:c.toDataURL('image/jpeg',.84)}
  }finally{img.close()}
}
export function strumentiVisore(dialog,chiave,scene,box,vista,camera,redraw){
  const q=k=>dialog.querySelector('[data-q="'+k+'"]')
  const canvas=dialog.querySelector('canvas'),stage=dialog.querySelector('.v-stage')
  const indicatore=document.createElement('div')
  indicatore.className='v-confronto';indicatore.innerHTML='<span>Prima</span><span>Dopo</span>'
  const avviso=document.createElement('button')
  avviso.className='v-azione';avviso.hidden=true
  stage.append(indicatore,avviso)
  let attiva=0,immagine=null,azione='',foto=memorie.get(chiave)||[],serial=0
  const attesa=modo=>{
    azione=modo
    avviso.hidden=!modo
    avviso.textContent=(modo==='applica'?'Tocca una superficie opaca':'Tocca il punto per la luce')+' · Annulla ×'
    canvas.style.cursor=modo?'crosshair':''
    for(const k of ['posa','applica'])q(k).setAttribute('aria-pressed',String(modo===k))
    if(modo)stage.scrollIntoView({block:'center'})
  }
  avviso.onclick=()=>attesa('')
  const valore=(k,n,u)=>{
    q(k).value=Math.round(n)
    const s=Math.round(n)+' '+u
    dialog.querySelector('[data-val="'+k+'"]').textContent=s
    q(k).setAttribute('aria-valuetext',s)
  }
  const luce=()=>vista().luci[attiva]
  function sync(){
    const v=vista()
    q('fase').value=v.fase
    indicatore.hidden=q('divisore').hidden=v.fase!=='split'
    indicatore.style.left=100*v.separatore+'%'
    valore('separatore',v.separatore*100,'%')
    valore('morbidezza',v.morbidezza/.0015,'%')
    q('lampada').hidden=!v.luci.length
    q('aggiungi').disabled=v.luci.length>=sorgenti
    attiva=Math.max(0,Math.min(v.luci.length-1,attiva))
    if(q('attiva').options.length!==v.luci.length)
      q('attiva').innerHTML=v.luci.map((l,i)=>'<option value="'+i+'">Luce '+(i+1)+'</option>').join('')
    const l=luce()
    if(l){
      q('attiva').value=attiva
      for(const [j,k] of ['x','y','z'].entries())q(k).value=formatLength(l.p[j])
      valore('potenza',l.potenza*100,'%');valore('kelvin',l.kelvin,'K');valore('raggio',l.raggio*100,'cm')
    }
    q('annulla').hidden=!foto.length
    q('annulla').textContent='Rimuovi ultima foto ('+foto.length+')'
    valore('angolo',+q('angolo').value,'°');valore('ruvida',+q('ruvida').value,'%')
  }
  function nuova(p){
    const v=vista()
    if(v.luci.length>=sorgenti)return
    attiva=v.luci.length
    v.luci.push({p,potenza:2,kelvin:3000,raggio:.12})
  }
  q('aggiungi').onclick=()=>{
    nuova([box.interno[0],box.interno[1],Math.max(box.lo[2]+.1,Math.min(box.hi[2]-.16,box.interno[2]+2.4))])
    sync();redraw()
  }
  q('posa').onclick=()=>attesa(azione==='posa'?'':'posa')
  q('togli').onclick=()=>{vista().luci.splice(attiva,1);attesa('');sync();redraw()}
  for(const [j,k] of ['x','y','z'].entries()){
    q(k).onchange=()=>{
      const v=parseLength(q(k).value)
      if(!intervallo(v,-500,500)){
        q(k).setCustomValidity('Indica una misura fra −500 e 500 m.');q(k).reportValidity()
        return
      }
      luce().p[j]=v;sync();redraw()
    }
    q(k).oninput=()=>q(k).setCustomValidity('')
  }
  q('attiva').onchange=()=>{attiva=+q('attiva').value;sync()}
  q('fase').onchange=()=>{vista().fase=q('fase').value;sync();redraw()}
  for(const [k,s] of Object.entries({potenza:.01,kelvin:1,raggio:.01,morbidezza:.0015,separatore:.01}))
    q(k).oninput=()=>{
      const target=['morbidezza','separatore'].includes(k)?vista():luce()
      target[k]=+q(k).value*s
      sync();redraw()
    }
  q('angolo').oninput=q('ruvida').oninput=sync
  q('scegli').onclick=()=>q('file').click()
  q('file').onchange=async e=>{
    const f=e.target.files[0];e.target.value=''
    if(!f)return
    const id=++serial
    try{
      const data=await campione(f)
      if(id!==serial||!dialog.open)return
      const {anteprima,...rest}=data
      immagine=rest
      q('campione').querySelector('img').src=anteprima
      q('campione').hidden=false
      q('altezza').value=formatLength(data.h/data.w)
      q('larghezza').value=formatLength(1)
      q('esito').textContent='Regola la misura del campione, poi premi Applica con un clic.'
    }catch{q('esito').textContent='Scegli una foto leggibile in JPG, PNG o WebP entro 15 MB.'}
  }
  q('applica').onclick=()=>{
    if(foto.length>=materiali){q('esito').textContent='Rimuovi una delle otto foto prima di aggiungerne un’altra.';return}
    attesa(azione==='applica'?'':'applica')
  }
  function cambiaFoto(nuove){
    foto=nuove;memorie.set(chiave,foto)
    q('esito').textContent='Campioni applicati · '+foto.length
    sync();redraw()
  }
  q('annulla').onclick=()=>cambiaFoto(foto.slice(0,-1))
  function clic(e){
    if(!azione)return false
    const r=canvas.getBoundingClientRect(),ratio=Math.min(3.8,Math.max(.4,r.width/r.height))
    const motore=creaMotore(scene,camera(ratio))
    const hit=motore.pick((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height,ratio)
    if(!hit||azione==='applica'&&hit.vetro){
      avviso.textContent='Scegli una superficie del modello · Annulla ×'
      return true
    }
    if(azione==='posa'){
      const p=hit.p.map((x,j)=>x+hit.normale[j]*.14)
      if(!luce())nuova(p)
      else luce().p=p
      sync();redraw()
    }else{
      const larghezza=parseLength(q('larghezza').value),altezza=parseLength(q('altezza').value)
      if(![larghezza,altezza].every(x=>intervallo(x,.001,500))){
        q('esito').textContent='Correggi le dimensioni del campione. Usa misure fra 1 mm e 500 m.'
        attesa('');return true
      }
      const {oggetto,faccia,codice}=hit,r=+q('angolo').value*Math.PI/180
      cambiaFoto([...foto,{...immagine,oggetto,faccia,codice,ambito:q('ambito').value,
        larghezza,altezza,cos:Math.cos(r),sin:Math.sin(r),rough:+q('ruvida').value*.01}])
    }
    attesa('');return true
  }
  dialog.addEventListener('cancel',e=>{if(azione){e.preventDefault();attesa('')}})
  return {sync,clic,foto:()=>foto}
}
