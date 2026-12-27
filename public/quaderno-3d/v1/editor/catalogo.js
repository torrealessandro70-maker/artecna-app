import { unit, parseLength, formatLength, lengthText, areaText } from '../units.js'
import { id } from './geometry.js'

// Misure locali in metri, centro in pianta all'origine. Ogni anteprima usa
// esattamente i volumi che verranno consegnati al modellatore.
const modelli = [
  ['scala','Scala rettilinea','Edilizia',1.1,4.2,2.8,[.4,6],[1,16],[.5,8],['n','Gradini',16,3,36]],
  ['balcone','Balcone con ringhiera','Edilizia',3.6,1.2,1.1,[1,14],[.5,5],[.5,2],['s','Spessore soletta',.18,.06,.6]],
  ['tetto','Tetto a due falde','Edilizia',6,4.4,1.2,[1,30],[1,30],[.1,8],['s','Spessore verticale',.16,.05,1]],
  ['soffitto','Controsoffitto','Edilizia',4,3.3,.12,[.4,18],[.4,18],[.03,.8]],
  ['pilastro','Pilastro','Edilizia',.35,.35,2.8,[.08,4],[.08,4],[.2,14]],
  ['colonna','Colonna','Edilizia',.4,.4,2.8,[.08,4],[.08,4],[.2,14]],
  ['trave','Trave','Edilizia',4.2,.3,.45,[.3,18],[.05,2],[.05,2]],
  ['parapetto','Parapetto','Edilizia',2.4,.16,1.2,[.5,12],[.08,.7],[.3,2]],
  ['tavolo','Tavolo','Arredi',1.6,.9,.76,[.45,4],[.45,2],[.35,1.3]],
  ['sedia','Sedia','Arredi',.45,.49,.87,[.3,.9],[.3,.9],[.6,1.4]],
  ['divano','Divano','Arredi',2.1,.94,.84,[1.15,4],[.6,1.8],[.55,1.3],['n','Sedute',3,2,5]],
  ['letto','Letto','Arredi',1.72,2.1,1.04,[.8,2.8],[1.6,2.5],[.6,1.5]],
  ['armadio','Armadio','Arredi',1.8,.6,2.35,[.65,4],[.3,1],[1.25,3],['n','Ante',3,2,6]],
  ['libreria','Libreria','Arredi',1.2,.35,2.05,[.6,4],[.2,.9],[.75,3],['n','Ripiani',5,1,7]],
  ['lavabo','Lavabo','Bagno',.8,.5,.86,[.45,1.5],[.35,.8],[.6,1.2]],
  ['wc','Vaso WC','Bagno',.39,.67,.8,[.3,.6],[.5,.9],[.56,1.1]],
  ['doccia','Box doccia','Bagno',.9,.9,2.1,[.65,2.4],[.65,1.8],[1.6,2.5]],
]
const colors={legno:'#bc8860',rovere:'#d5b28a',ferro:'#424f5b',pietra:'#c5beb1',bianco:'#f1f0eb',calce:'#dedad1'}
const quota = {tetto:2.8,soffitto:2.6,trave:2.45}
export const catalogo = modelli.map(([key,name,cat,w,d,h,rw,rd,rh,optional])=>{
  const hName=({tetto:'Rialzo al colmo',balcone:'Ringhiera',soffitto:'Spessore'})[key]||'Altezza'
  const fields=[['w','Larghezza',w,...rw],['d','Profondità',d,...rd],['h',hName,h,...rh]]
  if(optional)fields.push(optional)
  fields.push(['z',key==='tetto'?'Quota alla gronda':'Quota di base',quota[key]||0,0,15])
  return {key,name,cat,fields}
})

export function creaOggetto(key,options={}){
  const model=catalogo.find(m=>m.key===key)
  if(!model)throw Error('Modello sconosciuto.')
  const params={}
  for(const [k,l,def,lo,hi] of model.fields){
    const value=options[k]===undefined?def:options[k]
    if(!Number.isFinite(value)||value<lo||value>hi||(k==='n'&&!Number.isInteger(value))){
      const range=k==='n'?lo+' e '+hi+' (numero intero)':formatLength(lo)+' e '+lengthText(hi)
      throw Error('Valore per «'+l+'» tra '+range+'.')
    }
    params[k]=value
  }
  const {w,d,h,z,n,s}=params,{legno,rovere,ferro,pietra,bianco,calce}=colors
  const items=[], label=model.name
  const X=w/2,Y=d/2
  function part(shape,color,material){
    items.push({id:id(),label,...shape,color,...(material?{material}:{})})
  }
  function box(x,y,base,width,depth,height,color,mat,count=0){
    const a=width/2,b=depth/2
    const points=count ? Array.from({length:count},(_,i)=>{
      const theta=Math.PI*2*i/count
      return {x:x+a*Math.cos(theta),y:y+b*Math.sin(theta)}
    }) : [{x:x-a,y:y-b},{x:x+a,y:y-b},{x:x+a,y:y+b},{x:x-a,y:y+b}]
    part({kind:'solid',points,h:height,z:z+base},color,mat)
  }
  function four(height,factor,leg,color,mat){
    for(const i of [-1,1])for(const j of [-1,1])box(i*X*factor,j*Y*factor,0,leg,leg,height,color,mat)
  }
  if(key==='scala'){
    const rise=h/n,tread=d/n
    if(rise<.02)throw Error('Riduci il numero di gradini o aumenta l’altezza.')
    for(let i=0;i<n;i++)box(0,Y-(i+.5)*tread,0,w,tread,rise*(i+1),i%2?pietra:calce,'pietra')
  }
  if(key==='balcone'){
    box(0,0,0,w,d,s,pietra,'cemento')
    const rail=(ax,ay,bx,by,count)=>{
      const u=Math.abs(ax-bx),v=Math.abs(ay-by)
      for(let i=0;i<=count;i++){
        if(v&&i===count)continue
        box(ax+(bx-ax)*i/count,ay+(by-ay)*i/count,s,.034,.034,h-.05,ferro,'metallo')
      }
      box((ax+bx)/2,(ay+by)/2,s+h-.05,u+.05,v+.05,.05,ferro,'metallo')
    }
    rail(.055-X,Y-.055,X-.055,Y-.055,Math.min(16,Math.ceil(w/.21)))
    for(const i of [-1,1])rail(i*(X-.055),.055-Y,i*(X-.055),Y-.055,Math.min(7,Math.ceil(d/.21)))
  }
  if(key==='tetto'){
    // Due prismi a sezione inclinata con i vertici in ordine antiorario
    // dall'esterno. Il piano di colmo è condiviso, senza sovrapposizioni.
    for(const side of [-1,1]){
      const vertices=[]
      for(const lift of [0,s])for(const [x,y] of [[-X,-Y],[X,-Y],[X,Y],[-X,Y]]){
        const py=side<0?Math.min(y,0):Math.max(y,0)
        vertices.push({x,y:py,z:z+lift+(py===0?h:0)})
      }
      part({kind:'mesh',vertices,faces:[[3,2,1,0],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]},'#b8684d','tegole')
    }
  }
  if(key==='soffitto')box(0,0,0,w,d,h,bianco,'intonaco')
  if(['pilastro','trave','colonna'].includes(key))box(0,0,0,w,d,h,'#bdc1c2','cemento',key==='colonna'?32:0)
  if(key==='parapetto'){
    box(0,0,0,w,d,h-.05,calce,'intonaco')
    box(0,0,h-.05,w+.04,d+.045,.05,bianco,'marmo')
  }
  if(key==='tavolo'){
    four(h-.055,.83,.065,ferro,'metallo')
    box(0,0,h-.055,w,d,.055,rovere,'rovere')
  }
  if(key==='sedia'){
    four(h*.46,.8,.036,ferro,'metallo')
    box(0,0,h*.46,w,d,h*.086,legno,'noce')
    box(0,.026-Y,h*.546,w,.052,h*.454,legno,'noce')
  }
  if(key==='divano'){
    const arm=Math.min(.18,w*.12),cushion=(w-2*arm)/n
    four(.09,.82,.055,ferro,'metallo')
    box(0,0,.09,w,d,.32*h-.09,'#436463')
    for(const side of [-1,1])box(side*(X-arm/2),0,.32*h,arm,d,.39*h,'#628b83')
    for(let i=0;i<n;i++){
      const x=-X+arm+cushion*(i+.5)
      box(x,d*.11,h*.32,cushion-.012,d*.78,h*.23,'#8eaca4')
      box(x,-d*.39,h*.32,cushion-.012,d*.22,h*.68,'#72988e')
    }
  }
  if(key==='letto'){
    box(0,.04,0,w,d-.08,h*.29,legno,'rovere')
    box(0,-Y+.04,0,w,.08,h,legno,'rovere')
    box(0,.04,h*.29,w-.04,d-.12,h*.2,bianco)
    box(0,d*.155,h*.49,w-.03,d*.66,.042,'#839ba8')
    for(const side of [-1,1])box(side*w*.24,-d*.3,h*.49,w*.43,d*.19,.095,bianco)
  }
  if(key==='armadio'){
    box(0,-.024,0,w,d-.048,h,legno,'rovere')
    for(let i=0;i<n;i++){
      const x=-X+(i+.5)*w/n
      box(x,Y-.035,0,w/n-.006,.026,h,calce,'rovere')
      box(x+(i%2?-1:1)*w/n*.32,Y-.011,h*.4,.014,.022,.21,ferro,'metallo')
    }
  }
  if(key==='libreria'){
    for(const side of [-1,1])box(side*(X-.018),0,0,.036,d,h,legno,'rovere')
    for(let i=0;i<n+2;i++)box(0,0,i*(h-.034)/(n+1),w-.072,d,.034,rovere,'rovere')
  }
  if(key==='lavabo'){
    box(0,0,.19,w-.06,d-.04,h-.35,legno,'rovere')
    box(0,0,h-.16,w,d,.045,bianco,'marmo')
    for(const sign of [-1,1]){
      box(sign*(X-.03),0,h-.115,.06,d,.115,bianco)
      box(0,sign*(Y-.031),h-.115,w-.12,.062,.115,bianco)
    }
    box(0,.033-Y,h,.034,.034,.14,ferro,'metallo')
    box(0,.097-Y,h+.14,.034,.156,.03,ferro,'metallo')
  }
  if(key==='wc'){
    box(0,-d*.38,0,w,d*.24,h,bianco)
    box(0,d*.1,0,w*.7,d*.5,h*.38,calce,undefined,24)
    box(0,d*.12,h*.38,w,d*.76,h*.13,bianco,undefined,24)
    box(0,d*.12,h*.51,w*.94,d*.71,.035,'#c7cfd2',undefined,24)
    box(0,d*.12,h*.51+.035,w*.94,d*.71,.025,bianco,undefined,24)
  }
  if(key==='doccia'){
    box(0,0,0,w,d,.07,bianco,'marmo')
    for(const i of [-1,1])for(const j of [-1,1])box(i*(X-.016),j*(Y-.016),.07,.032,.032,h-.07,ferro,'metallo')
    for(const i of [-1,1]){
      box(i*(X-.016),0,.07,.012,d-.064,h-.07,'#b4d7db','vetro')
      box(0,i*(Y-.016),.07,w-.064,.012,h-.07,'#b4d7db','vetro')
    }
  }
  return {name:label,items}
}

function preview(items){
  // Piccola proiezione assonometrica ottenuta dagli elementi generati.
  const surfaces=[],all=[]
  for(const item of items){
    let {vertices,faces}=item
    if(item.kind==='solid'){
      const n=item.points.length,bottom=item.points.map((_,i)=>i),upper=bottom.map(i=>i+n)
      vertices=[item.z,item.z+item.h].flatMap(z=>item.points.map(p=>({...p,z})))
      faces=[upper,...bottom.map(i=>[i,(i+1)%n,n+(i+1)%n,n+i])]
    }
    const projected=vertices.map(({x,y,z})=>[.83*x-.56*y,.28*x+.415*y-.866*z,.485*x+.719*y+.5*z])
    all.push(...projected)
    for(const face of faces){
      const ps=face.map(i=>projected[i])
      const signed=ps.reduce((a,[x,y],i)=>{const [u,v]=ps[(i+1)%ps.length];return a+x*v-y*u},0)
      if(signed<=0)continue
      const [a,b,c]=face.map(i=>vertices[i])
      const tone=a.z===b.z&&b.z===c.z?1:Math.abs(a.x-b.x)>Math.abs(a.y-b.y)?.87:.72
      const fill=item.color.replace(/[\da-f]{2}/gi,x=>Math.min(255,Math.round(parseInt(x,16)*tone+4)).toString(16).padStart(2,'0'))
      surfaces.push({ps,fill,depth:ps.reduce((s,p)=>s+p[2],0)/ps.length})
    }
  }
  const span=i=>[Math.min(...all.map(p=>p[i])),Math.max(...all.map(p=>p[i]))]
  const [x,X]=span(0),[y,Y]=span(1),scale=Math.min(168/(X-x),111/(Y-y))
  return '<svg viewBox="0 0 192 130" aria-hidden="true">'+surfaces.sort((a,b)=>a.depth-b.depth).map(({ps,fill})=>{
    const xy=ps.map(([u,v])=>(96+(u-(x+X)/2)*scale).toFixed(2)+','+(65+(v-(y+Y)/2)*scale).toFixed(2)).join(' ')
    return '<polygon points="'+xy+'" stroke="#2b405b" stroke-opacity=".66" stroke-width=".66" fill="'+fill+'"/>'
  }).join('')+'</svg>'
}

const fmt=n=>n.toLocaleString('it-IT',{maximumFractionDigits:3})
export function apriCatalogo(onPlace){
  const dialog=document.createElement('dialog')
  dialog.className='q3dialog q3catalog'
  dialog.setAttribute('aria-labelledby','q3catTitle')
  dialog.innerHTML='<header><div><h2 id="q3catTitle">Libreria oggetti</h2><p>Configura il modello, poi indica il punto di posa.</p></div><button class="q3close" aria-label="Chiudi">×</button></header>'+
   '<div class="q3cats"><div class="q3finder"><input type="search" placeholder="Cerca nella libreria" aria-label="Cerca oggetti"><div class="q3filter">'+
   ['Tutti','Edilizia','Arredi','Bagno'].map(cat=>'<button data-cat="'+cat+'" aria-pressed="'+(cat==='Tutti')+'">'+cat+'</button>').join('')+
   '</div><div class="q3assets"><p hidden>Nessun oggetto trovato.</p>'+catalogo.map(m=>'<button data-asset="'+m.key+'">'+preview(creaOggetto(m.key).items)+'<span>'+m.name+'</span></button>').join('')+
   '</div></div><div class="q3settings"><div class="q3focus"></div><h3></h3><div class="q3params"></div><p class="q3details"></p><p class="q3warn" role="alert"></p></div></div>'+
   '<footer><button class="q3cancel plain">Annulla</button><button class="q3add primary">Posiziona nel disegno</button></footer>'
  const el=k=>dialog.querySelector(k),all=k=>dialog.querySelectorAll(k)
  let current,object,category='Tutti'
  function close(){dialog.close()}
  function refresh(){
    try{
      const data={}
      for(const field of all('[data-param]')){
        const key=field.dataset.param
        data[key]=key==='n'?Number(field.value.trim().replace(',','.')):parseLength(field.value)
      }
      object=creaOggetto(current.key,data)
      el('.q3add').disabled=false
      el('.q3warn').textContent=''
      el('.q3focus').innerHTML=preview(object.items)
      el('.q3details').textContent=current.key==='scala'?'Alzata '+lengthText(data.h/data.n)+' · Pedata '+lengthText(data.d/data.n):
        current.key==='tetto'?'Pendenza '+fmt(200*data.h/data.d)+'% · Superficie '+areaText(2*data.w*Math.hypot(data.d/2,data.h)):
        'Ingombro in pianta '+formatLength(data.w)+' × '+lengthText(data.d)
    }catch(e){
      object=null;el('.q3warn').textContent=e.message;el('.q3add').disabled=true
      el('.q3details').textContent=''
    }
  }
  function select(key){
    current=catalogo.find(m=>m.key===key)
    for(const b of all('[data-asset]'))b.setAttribute('aria-pressed',String(b.dataset.asset===key))
    el('.q3settings h3').textContent=current.name
    el('.q3params').innerHTML=current.fields.map(([k,label,value])=>'<label>'+label+(k==='n'?'':' ('+unit()+')')+'<input autocomplete="off" inputmode="'+(k==='n'?'numeric':'text')+'" type="text" maxlength="24" value="'+(k==='n'?String(value):formatLength(value))+'" data-param="'+k+'"></label>').join('')
    refresh()
  }
  function filter(){
    const term=el('input[type=search]').value.toLowerCase().trim()
    let found=null,selected=false
    for(const [index,b] of [...all('[data-asset]')].entries()){
      const m=catalogo[index]
      b.hidden=!m.name.toLowerCase().includes(term)||(category!=='Tutti'&&category!==m.cat)
      if(!b.hidden){
        if(!found)found=m
        if(m===current)selected=true
      }
    }
    el('.q3assets p').hidden=!!found
    el('.q3settings').hidden=!found
    if(!found)el('.q3add').disabled=true
    else if(!selected)select(found.key)
    else refresh()
  }
  el('.q3close').onclick=el('.q3cancel').onclick=close
  el('.q3params').oninput=refresh
  el('input[type=search]').oninput=filter
  for(const b of all('[data-cat]'))b.onclick=()=>{
    category=b.dataset.cat
    for(const v of all('[data-cat]'))v.setAttribute('aria-pressed',String(v===b))
    filter()
  }
  for(const b of all('[data-asset]'))b.onclick=()=>select(b.dataset.asset)
  el('.q3add').onclick=()=>{
    if(!object)return
    try{if(onPlace(object)!==false)close()}catch(e){el('.q3warn').textContent=e.message}
  }
  dialog.onclose=()=>dialog.remove()
  select(catalogo[0].key)
  document.body.append(dialog)
  dialog.showModal()
  return dialog
}
