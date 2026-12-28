import {unit,formatLength,lengthText,parseLength} from '../units.js'
import {finishes} from './project.js'
import {campionePosa,disegnaFinitura} from './texture-superfici.js'
import {modelliSuperfici} from './superfici.js'
import {controlloMuro} from './destinazione-muro.js'

const schemi={original:'Come da campione',straight:'Dritta',half:'Sfalsata a metà',third:'Sfalsata a un terzo',herringbone:'A spina'}
const categorie=new Map(modelliSuperfici.map(m=>[m.key.replaceAll('-','_'),m.cat]))
const nome=k=>finishes[k][0].split(' · ')[0]
const formato=f=>formatLength(f.width)+' × '+lengthText(f.height)
export function finituraDi(i){
  const color=i.color||finishes[i.material]?.[1]||'#efede4'
  const material=i.material||Object.keys(finishes).find(k=>finishes[k][1]===color)||
    (i.kind==='floor'?'rovere':'intonaco')
  const mat=campionePosa(material)
  const continua=['intonaco','cemento','erba','vetro','metallo','pv_microcemento'].includes(material)
  const finish=i.finish||{width:mat.width,height:mat.height,joint:continua?0:.0025,grout:'#8a8076',angle:0,layout:'original'}
  return {material,color,finish}
}
export function descriviFinitura(i){
  const {material,finish}=finituraDi(i)
  return nome(material)+(campionePosa(material,finish).layout==='plain'?'':' · '+formato(finish))
}
function listaMateriali(){
  const groups=new Map()
  for(const key of Object.keys(finishes)){
    const cat=categorie.get(key)||'Materiali di base'
    if(!groups.has(cat))groups.set(cat,[])
    groups.get(cat).push('<option value="'+key+'">'+nome(key)+'</option>')
  }
  return [...groups].map(([cat,options])=>'<optgroup label="'+cat+'">'+options.join('')+'</optgroup>').join('')
}
function campione(canvas,{material,color,finish}){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  // Mantieni fisso il campo sui formati comuni, così raddoppiando il
  // formato si vede subito il diverso numero di moduli sulla stessa area.
  const scale=Math.min(w/3,h/(finish.height*1.65),w/(finish.width*1.65))
  c.fillStyle=color;c.fillRect(0,0,w,h)
  c.save()
  c.translate(w*.08,h*.92)
  c.scale(scale,-scale)
  disegnaFinitura(c,scale,campionePosa(material,finish),-w*.08/scale,w*.92/scale,-h*.08/scale,h*.92/scale)
  c.restore()
  return w/scale
}
const decimali=n=>Number(n.toFixed(5)).toString().replace('.',',')
const misure=[[.3,.6],[.6,.6],[.6,1.2],[1.2,1.2]]
const tinta=(id,label)=>'<label>'+label+'<span class="q3tinta"><input type="color" id="'+id+'"><span></span></span></label>'
export function proprietaMateriale(initial,{descrizione,conferma,applica,sides}){
  const dialog=document.createElement('dialog')
  dialog.className='q3dialog q3finitura'
  dialog.setAttribute('aria-labelledby','q3titoloMateriale')
  dialog.innerHTML=`
    <header><div><h2 id="q3titoloMateriale">Proprietà materiale</h2><p>Modifica la finitura mantenendo l’ingombro e lo spessore.</p></div>
      <button class="q3close" aria-label="Chiudi">×</button></header>
    <div class="q3contenuto">
      <section><canvas width="840" height="680" aria-label="Anteprima della posa"></canvas>
        <small></small><h3></h3><div class="q3risultato"></div>
        <p class="q3destinazione"></p>
      </section>
      <form id="q3posa" class="q3params">
        <label class="riga">Materiale<select id="q3tipo">${listaMateriali()}</select></label>
        <h3 class="riga">Formato del modulo · ${unit()}</h3>
        <label>Larghezza<input type="text" inputmode="decimal" id="q3larghezza" maxlength="24" required></label>
        <label>Lunghezza<input type="text" inputmode="decimal" id="q3lunghezza" maxlength="24" required></label>
        <div class="riga q3scelte">${misure.map(([x,y],i)=>'<button type="button" data-size="'+i+'">'+formatLength(x)+' × '+formatLength(y)+'</button>').join('')}</div>
        <p class="riga">La misura del modulo comprende la fuga.</p>
        ${tinta('q3colore','Colore materiale')}${tinta('q3stucco','Colore fuga')}
        <label>Fuga (mm)<input type="text" id="q3fuga" inputmode="decimal" maxlength="18" required></label>
        <label>Verso (°)<input type="text" id="q3verso" inputmode="decimal" maxlength="18" required></label>
        <div class="riga q3scelte">${[0,45,90,135].map(n=>'<button type="button" data-angle="'+n+'">'+n+'°</button>').join('')}</div>
        <label class="riga">Schema di posa<select id="q3schema">${Object.entries(schemi).map(([v,k])=>'<option value="'+v+'">'+k+'</option>').join('')}</select></label>
        <p class="q3warn riga" role="alert"></p>
      </form>
    </div>
    <footer><button class="plain q3reset">Ripristina campione</button><button class="plain q3annulla">Annulla</button>
      <button class="primary" type="submit" form="q3posa"></button></footer>`
  const el=k=>dialog.querySelector(k)
  const campo=id=>el('#q3'+id)
  const tipo=campo('tipo'),larghezza=campo('larghezza'),lunghezza=campo('lunghezza')
  const colore=campo('colore'),stucco=campo('stucco'),fuga=campo('fuga'),verso=campo('verso'),schema=campo('schema')
  const messaggio=el('.q3warn'),ok=el('.primary')
  if(sides)controlloMuro(el('section'),sides,aggiorna,true)
  el('.q3destinazione').textContent=descrizione
  ok.textContent=conferma
  function carica({material,color,finish}){
    tipo.value=material
    larghezza.value=formatLength(finish.width)
    lunghezza.value=formatLength(finish.height)
    colore.value=color
    stucco.value=finish.grout
    fuga.value=decimali(finish.joint*1000)
    verso.value=decimali(finish.angle)
    schema.value=finish.layout
    aggiorna()
  }
  function aggiorna(){
    const width=parseLength(larghezza.value),height=parseLength(lunghezza.value),joint=parseLength(fuga.value,'mm')
    const degrees=verso.value.trim().replace(',','.')
    const raw=/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(degrees)?Number(degrees):NaN
    const angle=Math.round(((raw%360+360)%360)*1e5)/1e5%360
    const material=tipo.value,layout=schema.value
    for(const input of [colore,stucco])input.nextElementSibling.textContent=input.value.toUpperCase()
    for(const b of dialog.querySelectorAll('[data-size]')){
      const [x,y]=misure[b.dataset.size]
      b.setAttribute('aria-pressed',String(x===width&&y===height))
    }
    for(const b of dialog.querySelectorAll('[data-angle]'))b.setAttribute('aria-pressed',String(angle===Number(b.dataset.angle)))
    const incompleta=sides&&['inside','outside'].includes(sides.scope)&&!sides.manual&&[...sides.lati.values()].some(v=>!v.interno)
    const errore=incompleta?'Indica il lato interno del muro.':![width,height].every(x=>x>=.01&&x<=20)?'Inserisci due misure tra '+lengthText(.01)+' e '+lengthText(20)+'.':
      !(joint>=0&&joint<=.05&&joint<Math.min(width,height))?'La fuga deve essere da 0 a 50 mm e inferiore al lato più corto.':
      !Number.isFinite(angle)?'Inserisci il verso in gradi.':''
    messaggio.textContent=errore
    ok.disabled=!!errore
    if(errore)return
    const value={material,color:colore.value,finish:{width,height,joint,angle,layout,grout:stucco.value}}
    const span=campione(el('canvas'),value)
    el('section small').textContent='Larghezza in anteprima · '+lengthText(span)
    el('section h3').textContent=nome(material)
    el('.q3risultato').textContent=formato(value.finish)+' · '+decimali(angle)+'° · '+(joint?'Fuga '+decimali(joint*1000)+' mm':'Senza fuga')
    return value
  }
  function reset(){carica(finituraDi({material:tipo.value}))}
  const form=campo('posa')
  function attivaPosa(){
    if(parseLength(fuga.value,'mm')===0&&schema.value==='original')schema.value='straight'
  }
  form.oninput=e=>{
    if(e.target===tipo)return reset()
    if(e.target===larghezza||e.target===lunghezza)attivaPosa()
    aggiorna()
  }
  form.onclick=e=>{
    const d=e.target.dataset
    if(d.angle!==undefined)verso.value=d.angle
    else if(d.size!==undefined){
      const [x,y]=misure[d.size]
      larghezza.value=formatLength(x)
      lunghezza.value=formatLength(y)
      attivaPosa()
    }else return
    aggiorna()
  }
  form.onsubmit=e=>{
    e.preventDefault()
    const value=aggiorna()
    if(!value)return
    try{
      if(applica(value)!==false)dialog.close()
      else messaggio.textContent='Non è stato possibile applicare la finitura alla selezione.'
    }catch(error){messaggio.textContent=error.message}
  }
  el('.q3reset').onclick=reset
  el('.q3annulla').onclick=el('.q3close').onclick=()=>dialog.close()
  dialog.onclose=()=>dialog.remove()
  carica(finituraDi(initial))
  document.body.append(dialog)
  dialog.showModal()
  return dialog
}
