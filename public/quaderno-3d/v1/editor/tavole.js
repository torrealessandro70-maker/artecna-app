import {tracceIniziali,preparaTavole,proiezione} from './tavole-geometria.js'
import {impagina,disegnaTavola,mappaTracce} from './tavole-carta.js'
import {storeys} from './livelli.js'
import {viste} from './fasi.js'
import {formatLength,parseLength,unit} from '../units.js'
import {dist} from './geometry.js'
import {planPDF} from './stampa.js'
import {esc,save} from '../ui.js'

const direzioni=['nord','est','sud','ovest']
const elenco={
  '':'Nessuna vista',pianta:'Pianta',A:'Sezione A–A',B:'Sezione B–B',
  ...Object.fromEntries(direzioni.map(d=>[d,'Prospetto '+d])),
  ...Object.fromEntries(direzioni.map(d=>['i-'+d,'Interno verso '+d])),
}
const schemi={
  rilievo:['pianta','A','B','sud'],
  prospetti:direzioni,
  interni:direzioni.map(d=>'i-'+d),
  singola:['pianta','','',''],
}
const preferenze=new WeakMap()
const opzione=(k,v)=>'<option value="'+esc(k)+'">'+esc(v)+'</option>'
const opzioni=values=>Object.entries(values).map(([k,v])=>opzione(k,v)).join('')
const campo=(id,label,size)=>'<label>'+label+'<input autocomplete="off" data-'+id+' maxlength="'+size+'"></label>'
const selettore=(id,label,options)=>'<label>'+label+'<select data-'+id+'>'+options+'</select></label>'
function markup(piani){
  return `<header><h2 id="cadTavoleTitolo">Sezioni, prospetti e tavole</h2><button class="plain" data-close>Chiudi</button></header>
  <div class="tav-corpo">
    <aside aria-label="Composizione della tavola">
      <div class="tav-coppia">
        ${selettore('fase','Fase',opzioni(viste))}
        ${selettore('piano','Piano',piani.map(p=>opzione(p.id,p.name)).join(''))}
      </div>
      <p>La pianta e gli interni seguono il piano scelto. Sezioni e prospetti comprendono tutti i piani accesi.</p>
      <div class="tav-schemi">
        <button data-layout="rilievo">Rilievo</button><button data-layout="prospetti">Prospetti</button>
        <button data-layout="interni">Interni</button><button data-layout="singola">Vista unica</button>
      </div>
      <div class="tav-coppia">${[1,2,3,4].map(n=>selettore('vista','Vista '+n,opzioni(elenco))).join('')}</div>
      <details open><summary>Tracce e punto di vista</summary>
        <div class="tav-coppia">
          ${selettore('traccia','Disegna',opzioni({A:'A–A',B:'B–B',interno:'Punto interno'}))}
          <button data-inverti class="soft">Inverti verso</button>
        </div>
        <p data-hint role="status"></p>
        <canvas data-mappa aria-label="Pianta per il tracciamento delle sezioni e la posizione interna"></canvas>
        <button data-reset>Ripristina tracce</button>
        <details><summary>Coordinate esatte (${unit()})</summary>
          <div class="tav-coppia">${['x1','y1','x2','y2'].map(k=>campo(k,k.toUpperCase(),18)).join('')}</div>
          <button class="soft" data-coordinate>Applica coordinate</button><p class="tav-errore" role="alert" data-coorderr></p>
        </details>
      </details>
      <details open><summary>Foglio e scala</summary>
        <div class="tav-coppia">
          ${selettore('formato','Formato',opzioni({A3:'A3',A4:'A4'}))}
          ${selettore('verso','Orientamento',opzioni({h:'Orizzontale',v:'Verticale'}))}
          ${selettore('scala','Scala',opzione('0','Auto')+[1,10,20,25,50,75,100,150,200,500].map(k=>opzione(k,'1:'+k)).join(''))}
          <div><label><input data-quote type="checkbox" checked> Quote</label><label><input data-retini type="checkbox" checked> Retini</label></div>
        </div>
      </details>
      <details open><summary>Cartiglio</summary>
        ${campo('impresa','Impresa',60)+campo('titolo','Titolo',90)+campo('cantiere','Cantiere',90)+campo('tecnico','Tecnico',75)}
        <div class="tav-coppia">${campo('numero','Tavola',20)+campo('data','Data',26)}</div>
      </details>
    </aside>
    <div class="tav-esito">
      <div class="tav-foglio"><canvas data-anteprima aria-label="Anteprima di stampa"></canvas></div>
      <div class="tav-stato"><p data-stato role="status"></p><button class="plain" data-zoom aria-pressed="false">Ingrandisci</button></div>
    </div>
  </div>
  <footer><span>Stampa al 100% e controlla la barra da 50 mm.</span><button class="plain" data-stampa>Stampa</button><button class="primary" data-pdf>Esporta PDF</button></footer>`
}

const iniziali=(scene,piani,fase)=>({
  fase:Object.hasOwn(viste,fase)?fase:'compare',
  piano:piani.find(p=>p.id===scene.meta?.activeStorey)?.id??piani[0].id,
  impresa:'ARTECNA',titolo:scene.name||'Rilievo',cantiere:'',tecnico:'',numero:'T.01',
  data:new Date().toLocaleDateString('it-IT'),formato:'A3',verso:'h',scala:0,
})
function stile(){
  if(document.getElementById('tavoleQ4Css'))return
  const css=document.createElement('link')
  css.id='tavoleQ4Css';css.rel='stylesheet';css.href=new URL('./tavole.css',import.meta.url).href
  document.head.append(css)
}
export function apriTavole(scene,{fase='compare'}={}){
  if(document.getElementById('cadTavole'))return
  const piani=storeys(scene).filter(p=>!p.hidden)
  if(!piani.length)throw Error('Accendi almeno un piano in Livelli.')
  const base=iniziali(scene,piani,fase),key=scene.items[0]
  if(!key)throw Error('Disegna prima una parete, una linea o un solido.')
  const memoria=preferenze.get(key)
  const pianoIniziale=piani.find(p=>p.id===base.piano)
  const ids=new Set(pianoIniziale.ids)
  const pianoAttivo={items:scene.items.filter(i=>ids.has(i.id))}
  const iniziale=tracceIniziali(pianoAttivo.items.length?pianoAttivo:scene)
  let tracce=memoria?.tracce||iniziale
  stile()
  const dialog=document.createElement('dialog')
  dialog.id='cadTavole';dialog.setAttribute('aria-labelledby','cadTavoleTitolo')
  dialog.innerHTML=markup(piani)
  const $=nome=>dialog.querySelector('[data-'+nome+']')
  const visteMenu=[...dialog.querySelectorAll('[data-vista]')]
  const schema=chiavi=>visteMenu.forEach((s,j)=>{s.value=chiavi[j]})
  schema(memoria?.viste||schemi.rilievo)
  for(const [k,v] of Object.entries(base)){
    $(k).value=['piano','fase'].includes(k)?v:memoria?.campi[k]??v
  }
  const canvas=$('anteprima'),mappa=$('mappa'),stato=$('stato'),pdf=$('pdf'),stampa=$('stampa')
  const marchio=document.querySelector('#top .brand img')
  const page=document.createElement('style')
  document.head.append(page);document.body.append(dialog)
  let primo=null,punto=null,foglio=null,modello=null,pianta=null,inCorso=false,ultimo=''
  const cache=new Map()
  const campi=()=>Object.fromEntries(Object.keys(base).map(k=>[k,$(k).value]))
  const scelte=()=>visteMenu.map(m=>m.value)
  const cod=()=>$('traccia').value
  const interno=()=>cod()==='interno'
  const aggiornaMappa=()=>{
    mappa.hidden=!pianta?.r
    punto=mappa.hidden?null:mappaTracce(mappa,pianta,modello,tracce,primo)
    $('hint').textContent=!punto?'Scegli un piano con elementi visibili.':interno()?
      'Tocca un punto nella stanza. Il pallino verde indica la posizione dei prospetti interni.':
      primo?'Tocca il secondo punto della linea.':'Tocca due punti sulla pianta. Le frecce indicano il verso dello sguardo.'
  }
  function coordinate(){
    $('coorderr').textContent=''
    $('inverti').disabled=interno()
    const [a,b]=interno()?[tracce.interno]:tracce[cod()]
    for(const k of ['x','y']){
      $(k+1).value=formatLength(a[k])
      $(k+2).parentElement.hidden=!b
      $(k+2).value=b?formatLength(b[k]):''
    }
  }
  function errore(msg){
    foglio=null;canvas.hidden=pdf.disabled=stampa.disabled=true
    page.textContent=''
    stato.classList.add('tav-errore');stato.textContent=msg
  }
  function disegna(){
    try{
      const opt=campi(),viste=scelte().filter(Boolean)
      const nome=JSON.stringify([opt.fase,opt.piano])
      if(nome!==ultimo){
        pianta=null;cache.clear()
        modello=preparaTavole(scene,opt.fase,opt.piano)
        ultimo=nome
      }
      function vista(s){
        if(!cache.has(s))cache.set(s,proiezione(modello,s,tracce))
        return cache.get(s)
      }
      pianta=vista('pianta');aggiornaMappa()
      const elenco=viste.map(vista)
      foglio=impagina(elenco,{formato:opt.formato,verticale:opt.verso==='v',scala:Number(opt.scala)})
      const vuote=elenco.filter(v=>!v.r)
      if(vuote.length===elenco.length)throw Error('Nessuna vista disegnabile. Cambia fase, piano o posizione delle tracce.')
      disegnaTavola(canvas,foglio,modello,tracce,{...opt,viste,quote:$('quote').checked,retini:$('retini').checked},marchio)
      const {width:w,height:h}=foglio
      page.textContent='@page{size:'+w+'mm '+h+'mm;margin:0}@media print{body.tavole-stampa #tavoleFoglio{width:'+w+'mm;height:'+h+'mm}}'
      canvas.hidden=false
      const fuori=elenco.filter(v=>['A','B'].includes(v.codice)&&!v.forme.some(f=>f.cut))
      pdf.disabled=stampa.disabled=inCorso||!!vuote.length
      stato.classList.toggle('tav-errore',!!vuote.length||!!fuori.length)
      stato.textContent=vuote.length?'Sostituisci le viste vuote o scegli «Nessuna vista».':
        fuori.length?fuori.map(v=>v.nome).join(' · ')+' · La traccia non taglia elementi pieni.':
        opt.formato+' · '+w+' × '+h+' mm · Scala 1:'+foglio.scala+' · '+elenco.length+(elenco.length===1?' vista':' viste')
    }catch(error){
      if(!pianta)aggiornaMappa()
      errore(error.message)
    }
  }
  function aggiornaTraccia(a,b){
    if(!interno()&&dist(a,b)<.001){
      $('coorderr').textContent=$('hint').textContent='Distanzia i due punti di almeno 1 mm.'
      return
    }
    tracce={...tracce,[cod()]:interno()?a:[a,b]}
    if(interno())for(const k of direzioni)cache.delete('i-'+k)
    else cache.delete(cod())
    primo=null;coordinate();disegna()
  }
  mappa.onclick=e=>{
    if(!punto)return
    const r=mappa.getBoundingClientRect(),p=punto((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)
    if(interno())aggiornaTraccia(p)
    else if(primo)aggiornaTraccia(primo,p)
    else{primo=p;aggiornaMappa()}
  }
  $('coordinate').onclick=()=>{
    const pt=n=>({x:parseLength($('x'+n).value),y:parseLength($('y'+n).value)})
    const ps=interno()?[pt(1)]:[pt(1),pt(2)]
    if(ps.some(p=>![p.x,p.y].every(n=>Number.isFinite(n)&&Math.abs(n)<=1000))){
      $('coorderr').textContent='Usa coordinate fra −1000 e 1000 m.'
      return
    }
    aggiornaTraccia(...ps)
  }
  $('inverti').onclick=()=>{const [a,b]=tracce[cod()];aggiornaTraccia(b,a)}
  $('reset').onclick=()=>{
    tracce=tracceIniziali(modello?.livelloAttivo.items.length?modello.livelloAttivo:scene)
    primo=null;cache.clear();coordinate();disegna()
  }
  for(const b of dialog.querySelectorAll('[data-layout]'))b.onclick=()=>{
    const k=b.dataset.layout
    schema(schemi[k]);$('traccia').value=k==='interni'?'interno':'A'
    primo=null;coordinate();disegna()
  }
  dialog.onchange=e=>{
    if(e.target.matches('input:not([type=checkbox])'))return
    if(e.target===$('traccia')){primo=null;coordinate();aggiornaMappa();return}
    if(e.target===$('piano')||e.target===$('fase'))primo=null
    disegna()
  }
  dialog.oninput=e=>{
    if(e.target.matches('input:not([type=checkbox])')&&!e.target.closest('details details'))disegna()
  }
  $('zoom').onclick=()=>{
    const grande=canvas.classList.toggle('tav-grande')
    $('zoom').textContent=grande?'Adatta':'Ingrandisci'
    $('zoom').setAttribute('aria-pressed',String(grande))
  }
  pdf.onclick=async()=>{
    if(!foglio||inCorso||pdf.disabled)return
    inCorso=true;pdf.disabled=true
    const origine=foglio
    try{
      const file=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.98))
      if(!file)throw Error('PDF non disponibile. Usa Stampa.')
      const data=planPDF([new Uint8Array(await file.arrayBuffer())],origine)
      if(dialog.open)save(data,'ARTECNA-Tavola-1-'+origine.scala+'.pdf')
    }catch(e){stato.textContent=e.message}
    finally{inCorso=false;pdf.disabled=stampa.disabled=!foglio||foglio.celle.some(c=>!c.vista.r)}
  }
  stampa.onclick=()=>window.print()
  function prima(){
    if(!foglio||stampa.disabled||!dialog.open)return
    canvas.id='tavoleFoglio'
    document.body.append(canvas);document.body.classList.add('tavole-stampa')
  }
  function dopo(){
    canvas.removeAttribute('id')
    dialog.querySelector('.tav-foglio').append(canvas)
    document.body.classList.remove('tavole-stampa')
  }
  window.addEventListener('beforeprint',prima);window.addEventListener('afterprint',dopo)
  $('close').onclick=()=>dialog.close()
  dialog.onclose=()=>{
    preferenze.set(key,{campi:campi(),viste:scelte(),tracce})
    window.removeEventListener('beforeprint',prima);window.removeEventListener('afterprint',dopo)
    dopo();page.remove();dialog.remove()
  }
  dialog.showModal();coordinate();disegna()
}
