import { unit, parseLength, formatLength, lengthText, areaText } from '../units.js'
import { id } from './geometry.js'
import { localLibrary } from './libreria.js'
import { camera, fit, overlays } from './view.js'
import { render } from './render.js'
import { porte,portaNelMuro,infissoColori } from './porte.js'
import { finishes } from './project.js'
import { modelliScale,creaScala } from './scale.js'
import { modelliCoperture,creaCopertura } from './coperture.js'
import { modelliSuperfici,creaSuperficie,campioni } from './superfici.js'
import { proprietaMateriale,descriviFinitura,finituraDi } from './proprieta-materiale.js'
import { compattaModulo } from './pannello-finitura.js'
import { controlloMuro } from './destinazione-muro.js'
import { modelliInterni,creaInterno } from './interni.js'
import { modelliStrutture,creaStruttura } from './strutture.js'
import { finestre,finestraNelMuro } from './finestre.js'
import { personalLayout,resizedCopy } from './oggetto-esterno.js'
import { dimensionFields,importPanel } from './pannello-importa.js'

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
}).concat(modelliInterni,modelliStrutture,modelliScale,modelliCoperture,modelliSuperfici)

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
  if(key.startsWith('sc-'))return creaScala(key,{...params,mirror:!!options.mirror})
  if(key.startsWith('cp-'))return creaCopertura(key,params)
  if(key.startsWith('pv-'))return creaSuperficie(key,params)
  if(key.startsWith('in-'))return creaInterno(key,params)
  if(key.startsWith('ed-'))return creaStruttura(key,{...params,glazing:options.glazing})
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
const mine='I miei oggetti',stars='Preferiti'
const categories=['Tutti',stars,mine,...[...new Set(catalogo.map(m=>m.cat))].sort((a,b)=>a.localeCompare(b,'it'))]
const searchText=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()
const count=n=>n===1?'1 elemento':n+' elementi'

// Per le selezioni personali usiamo il disegnatore completo. La proiezione
// dei modelli predefiniti non comprende muri, fori, facce e linee in quota.
function drawSelection(canvas,items,large=false,standard=false){
  const scene={items},v={plan:false,az:standard ? .47 : .59,el:standard ? .44 : .55}
  const w=540,h=330
  canvas.width=large?w:w/2;canvas.height=large?h:h/2
  const ctx=canvas.getContext('2d')
  if(!large)ctx.scale(.5,.5)
  fit(v,scene,w,h)
  if(standard){
    const base=camera(w,h,{...v,unit:1,center:{x:0,y:0,z:0},dx:0,dy:0})
    const cloud=items.flatMap(i=>i.vertices||i.points.flatMap(p=>[p,p].map((q,k)=>({...q,z:i.z+k*i.h}))))
    const ps=cloud.map(p=>base.project(p.x,p.y,p.z))
    const limits=k=>[Math.min(...ps.map(p=>p[k])),Math.max(...ps.map(p=>p[k]))]
    const [x,X]=limits('x'),[y,Y]=limits('y')
    v.center={x:0,y:0,z:0}
    v.unit=.87*Math.min(w/Math.max(.001,X-x),h/Math.max(.001,Y-y))
    v.dx=(w-x-X)*v.unit/2;v.dy=(h-y-Y)*v.unit/2
  }
  const cam=camera(w,h,v)
  render(ctx,scene,cam,{grid:false,cut:false})
  if(!standard)overlays(ctx,cam,{draft:[],scene,showAxis:false})
}

export function apriCatalogo(onPlace,{selection=[],name='',onWindow,onSurface,sides}={}){
  const dialog=document.createElement('dialog')
  dialog.className='q3dialog q3catalog'
  dialog.setAttribute('aria-labelledby','q3catTitle')
  dialog.innerHTML=`
    <header><div><h2 id="q3catTitle">Libreria oggetti</h2><p>${catalogo.length} modelli · Modifica le misure e scegli dove posarli.</p></div><button class="q3close" aria-label="Chiudi">×</button></header>
    <div class="q3cats"><div class="q3finder">
      <div class="q3search"><input type="search" placeholder="Cerca nella libreria" aria-label="Cerca oggetti">
        <button class="q3import primary">Importa modello</button>
        <input hidden type="file" class="q3importFile" accept=".dwg,.ifc,.ifczip,.bim,.obj,.stl,.glb,.gltf,.dxf">
        <button class="q3save soft">Salva selezione</button></div>
      <p class="q3formats">DWG · BIM (IFC, IFCZIP, .bim) fino a 32 MB<br>OBJ · STL · GLB · glTF incorporato · DXF ASCII fino a 12 MB</p>
      <div class="q3filter">${categories.map(cat=>'<button data-cat="'+cat+'">'+cat+'</button>').join('')}</div>
      <label class="q3category">Categoria<select aria-label="Categoria"></select></label>
      <p class="q3local" role="status"></p><p class="q3warn q3storage" role="alert"></p>
      <div class="q3assets"><p hidden></p></div>
    </div><div class="q3settings"><div class="q3focus"></div><h3></h3>
      <div class="cadFinish" hidden><button type="button" class="soft">Proprietà materiale</button><small></small></div>
      <div class="q3params"></div>
      <div class="q3custom q3params"></div><p class="q3details"></p>
      <button class="q3applySurface soft" hidden>Applica finitura alla selezione</button>
      <div class="q3manage"><button class="q3rename plain">Rinomina</button><button class="q3remove plain">Rimuovi</button></div>
      <p class="q3warn" role="alert"></p>
    </div></div>
    <form class="q3edit" hidden>
      <h3></h3><div class="q3focus"></div><p class="q3summary"></p>
      <label>Nome dell’oggetto<input id="q3objectName" maxlength="70" autocomplete="off"></label>
      <p class="q3warn" role="alert"></p>
      <div class="q3manage"><button type="button" class="q3back plain">Annulla</button><button class="q3confirm primary" type="submit"></button></div>
    </form>
    <footer><button class="q3cancel plain">Annulla</button>
      <button class="q3free soft" hidden title="Posiziona come oggetto indipendente, senza foro">Posa libera</button>
      <button class="q3add primary">Posiziona nel disegno</button></footer>`
  const el=k=>dialog.querySelector(k),all=k=>dialog.querySelectorAll(k)
  const list=el('.q3assets'),search=el('input[type=search]'),error=el('.q3storage'),editor=el('.q3edit')
  const input=el('#q3objectName'),focus=el('.q3settings .q3focus'),warn=el('.q3settings .q3warn')
  const saveButton=el('.q3save')
  const free=el('.q3free'),add=el('.q3add')
  const custom=el('.q3custom'),apply=el('.q3applySurface')
  const control=el('.cadFinish')
  if(sides?.wall)controlloMuro(control,sides,()=>{warn.textContent=''},true)
  let posa=null
  function valore(){
    const material=el('#q3Material').value||current.key.replaceAll('-','_')
    return {material,color:el('#q3CustomColor').value,finish:posa}
  }
  control.querySelector('button').onclick=()=>{
    proprietaMateriale(valore(),{
      descrizione:'Imposta la singola piastrella. Nella Libreria puoi regolare le dimensioni totali del pannello.',
      conferma:'Usa nel campione',
      applica:({material,color,finish})=>{
        posa=finish
        const tint=el('#q3CustomColor')
        tint.value=color;tint.dataset.changed='yes'
        el('#q3Material').value=material===current.key.replaceAll('-','_')?'':material
        refresh()
      }
    })
  }
  const selectCategory=el('.q3category select')
  for(const cat of categories)selectCategory.add(new Option(cat,cat))
  selectCategory.onchange=()=>setCategory(selectCategory.value)
  const file=el('.q3importFile'),importButton=el('.q3import')
  importButton.onclick=()=>file.click()
  file.onchange=async()=>{
    const source=file.files[0]
    file.value=''
    if(!source)return
    importButton.disabled=true
    error.textContent=''
    try{
      await importPanel(source,drawSelection,store&&((name,items)=>{
        const key=store.save(name,items)
        search.value=''
        build();setCategory(mine);select(key)
      }),(name,items)=>{
        if(onPlace({name,items})===false)return false
        close()
      })
    }catch(e){error.textContent=e.message}
    finally{importButton.disabled=false}
  }
  let store,assets,current,object,opening,category='Tutti',returnTo
  try{store=localLibrary(catalogo.map(model=>model.key))}catch(e){error.textContent=e.message}
  saveButton.disabled=!store||!selection.length
  saveButton.title=selection.length?'Salva '+count(selection.length)+' su questo dispositivo':'Seleziona prima gli elementi nel disegno'
  function close(){dialog.close()}
  function configure(model){
    const key=model.key
    const door=porte.get(key),frame=door||finestre.get(key)
    const {items}=creaOggetto(key)
    const bands=new Set(items.map(i=>i.material||'plain'))
    const options=(keys,labels)=>keys.map(k=>'<option value="'+k+'">'+labels(k)+'</option>').join('')
    const palette=frame?['rovere','noce','metallo','intonaco','pietra','marmo']:
      ['rovere','noce','metallo','intonaco','cemento','pietra','marmo','mattone','tegole','vetro']
    const color=(frame&&infissoColori[frame.mat])||campioni.get(key)?.color||items[0].color
    custom.innerHTML=(!frame&&bands.size>1?
      '<label>Parti da modificare<select id="q3Part"><option value="all">Tutte le parti</option>'+
      options([...bands],k=>finishes[k]?.[0]||'Senza materiale')+'</select></label>':'')+
      '<label>'+(frame?'Materiale telaio':'Materiale')+'<select id="q3Material"><option value="">Originale</option>'+
      options(campioni.has(key)?Object.keys(finishes).filter(k=>k!==key.replaceAll('-','_')):palette,k=>finishes[k][0].split(' · ')[0])+'</select></label>'+
      '<label>Colore<input type="color" id="q3CustomColor" value="'+color+'"></label>'+
      (frame&&door?.style!=='roller'?'<label>'+(door?'Anta':'Vetro')+'<select id="q3Glass">'+
        (door?'<option value="solid">Piena</option>':'')+
        '<option value="clear">Vetro trasparente</option><option value="frosted">Vetro satinato</option></select></label>':'')+
      (key.startsWith('sc-')?'<label class="q3ratio"><input id="q3Mirror" type="checkbox">Inverti lato della scala</label>':'')
    if(el('#q3Glass'))el('#q3Glass').value=door?door.glazing||'solid':'clear'
  }
  function refresh(){
    try{
      if(!control.hidden)control.querySelector('small').textContent='Modulo · '+descriviFinitura(valore())
      const data={}
      for(const field of all('[data-param]')){
        const key=field.dataset.param
        data[key]=key==='n'?Number(field.value.trim().replace(',','.')):parseLength(field.value)
      }
      data.mirror=!!el('#q3Mirror')?.checked
      data.glazing=el('#q3Glass')?.value
      object=creaOggetto(current.key,data)
      if(posa){
        object=compattaModulo(object)
        const i=object.items[0]
        Object.assign(i,valore())
      }
      if(el('#q3Part'))el('#q3Part').disabled=!!posa
      opening=free.hidden?null:porte.has(current.key)?portaNelMuro(current.key,data):finestraNelMuro(current.key,data)
      const mat=el('#q3Material')?.value
      const color=el('#q3CustomColor')?.dataset.changed?el('#q3CustomColor').value:mat?finishes[mat][1]:null
      const target=el('#q3Part')?.value
      const pane=el('#q3Glass')?.value
      if(opening){
        if(color)opening.frameColor=color
        if(mat)opening.frameFinish=mat
        if(opening.doorType&&pane){
          if(pane==='solid')delete opening.glazing
          else opening.glazing=pane
        }
        if(opening.windowType&&pane==='frosted')opening.paneTone=pane
      }
      for(const i of object.items){
        if(i.material==='vetro'&&pane!=='solid'){
          i.color=pane==='frosted'?'#dce8e7':i.color
          i.display={mode:'transparent',opacity:pane==='frosted'?74:36}
          if(opening)continue
        }
        if(!posa&&target&&target!=='all'&&(i.material||'plain')!==target)continue
        if(color)i.color=color
        if(mat){
          i.material=mat
          if(mat==='vetro')i.display={mode:'transparent',opacity:38}
          else if(i.display?.mode==='transparent')delete i.display
        }
      }
      apply.disabled=false
      add.disabled=free.disabled=false
      warn.textContent=''
      const canvas=document.createElement('canvas')
      focus.replaceChildren(canvas)
      drawSelection(canvas,object.items,true,true)
      el('.q3details').textContent=opening?.doorType?'Tocca il muro per creare il vano. La quota di base vale solo per la posa libera.':
        campioni.has(current.key)?'Modulo '+areaText(data.w*(current.cat==='Rivestimenti'?data.h:data.d))+'. Per applicare la finitura a una superficie esistente, selezionala prima di aprire la Libreria.':
        current.key.startsWith('sc-')?'Alzata '+lengthText(data.h/data.n)+' · '+data.n+' alzate. Modello indicativo, verifica le misure di progetto.':
        opening?'Il davanzale si misura dalla base del muro. Posa libera lascia il muro intatto.':
        ['ed-oblo','ed-finestra-arco'].includes(current.key)?'Solo posa libera. Il muro accetta aperture rettangolari.':
        current.key==='scala'?'Alzata '+lengthText(data.h/data.n)+' · Pedata '+lengthText(data.d/data.n):
        current.key==='tetto'?'Pendenza '+fmt(200*data.h/data.d)+'% · Superficie '+areaText(2*data.w*Math.hypot(data.d/2,data.h)):
        'Ingombro in pianta '+formatLength(data.w)+' × '+lengthText(data.d)
    }catch(e){
      object=opening=null;warn.textContent=e.message;apply.disabled=add.disabled=free.disabled=true
      el('.q3details').textContent=''
    }
  }
  function select(key){
    current=assets.get(key)
    control.hidden=!campioni.has(key)
    posa=null
    opening=null
    custom.replaceChildren()
    apply.hidden=!campioni.has(key)||!onSurface||!selection.some(i=>i.kind!=='path')
    free.hidden=!onWindow||!!current.items||!finestre.has(key)&&!porte.has(key)
    add.textContent=free.hidden?'Posiziona nel disegno':'Inserisci nel muro'
    for(const b of all('[data-asset]'))b.setAttribute('aria-pressed',String(b.dataset.asset===key))
    el('.q3settings h3').textContent=current.name
    el('.q3settings').scrollTop=0
    el('.q3manage').hidden=!current.items
    warn.textContent=''
    if(current.items){
      el('.q3params').replaceChildren()
      const canvas=document.createElement('canvas')
      focus.replaceChildren(canvas)
      object=null;el('.q3add').disabled=false
      const base=personalLayout(current.items)
      if(base)dimensionFields(el('.q3params'),base,(sizes,z)=>{
        try{
          object={name:current.name,items:resizedCopy(current.items,base,sizes,z)}
          drawSelection(canvas,object.items,true)
          warn.textContent='';el('.q3add').disabled=false
        }catch(e){
          object=null;warn.textContent=e.message;el('.q3add').disabled=true
        }
      })
      else drawSelection(canvas,current.items,true)
      el('.q3details').textContent=count(current.items.length)+' · '+(base?'Le misure valgono per la copia.':'Muri e aperture mantengono le misure salvate.')
    }else{
      el('.q3params').innerHTML=current.fields.map(([k,label,value])=>'<label>'+(!free.hidden&&finestre.has(key)&&k==='z'?'Davanzale':label)+(k==='n'?'':' ('+unit()+')')+'<input autocomplete="off" inputmode="'+(k==='n'?'numeric':'text')+'" type="text" maxlength="24" value="'+(k==='n'?String(value):formatLength(value))+'" data-param="'+k+'"></label>').join('')
      configure(current)
      refresh()
    }
  }
  function filter(){
    const term=searchText(search.value)
    let found=null,selected=false
    for(const b of all('[data-asset]')){
      const m=assets.get(b.dataset.asset)
      const favorite=!!store?.favorite(m.key),star=b.nextElementSibling
      star.textContent=favorite?'★':'☆'
      star.setAttribute('aria-pressed',String(favorite))
      star.title=(favorite?'Togli dai preferiti':'Aggiungi ai preferiti')+' · '+m.name
      star.setAttribute('aria-label',star.title)
      const match=category==='Tutti'||category===m.cat||category===stars&&favorite
      const aliases=m.key==='sc-fazzoletti'?'fazzoletti ventaglio':m.key==='sc-rettilinea'?'dritta diritta':
        m.key.startsWith('sc-')?'scala':porte.has(m.key)?'porte serramenti infissi':finestre.has(m.key)?'finestre serramenti infissi':''
      const keywords=searchText(m.name+' '+m.cat+' '+aliases)
      b.parentElement.hidden=b.hidden=!match||!term.split(/\s+/).every(t=>keywords.includes(t))
      if(!b.hidden){
        if(!found)found=m
        if(m===current)selected=true
      }
    }
    const empty=el('.q3assets p')
    empty.hidden=!!found
    empty.textContent=term?'Nessun oggetto trovato.':category===stars?'Tocca la stella su un oggetto per ritrovarlo qui.':
      selection.length?'Usa «Salva selezione» per creare il primo oggetto.':'Seleziona uno o più elementi nel disegno, poi torna in Libreria e premi «Salva selezione».'
    el('.q3local').textContent=category===mine?'Gli oggetti sono salvati solo in questo browser.':
      category===stars?'I preferiti sono salvati solo in questo browser.':''
    el('.q3settings').hidden=!found
    if(!found){
      add.disabled=free.hidden=apply.hidden=true
      add.textContent='Posiziona nel disegno'
      current=object=opening=null
    }
    else if(!selected)select(found.key)
  }
  function setCategory(cat){
    category=cat
    selectCategory.value=category
    for(const b of all('[data-cat]'))b.setAttribute('aria-pressed',String(b.dataset.cat===cat))
    list.scrollTop=list.scrollLeft=0
    filter()
  }
  function thumbnail(button){
    const m=assets.get(button.dataset.asset)
    if(m.items)drawSelection(button.firstElementChild,m.items)
    else if(/^(in-|ed-|cp-|sc-|pv-)/.test(m.key))drawSelection(button.firstElementChild,creaOggetto(m.key).items,false,true)
    else button.firstElementChild.outerHTML=preview(creaOggetto(m.key).items)
  }
  const lazy=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
    for(const {isIntersecting,target} of entries)if(isIntersecting&&target.isConnected){
      lazy.unobserve(target)
      thumbnail(target)
    }
  },{root:list,rootMargin:'140px'})
  function build(){
    lazy?.disconnect()
    list.replaceChildren(el('.q3assets p'))
    const personal=(store?.entries()||[]).map(m=>({...m,cat:mine}))
    assets=new Map([...catalogo,...personal].map(m=>[m.key,m]))
    for(const m of assets.values()){
      const card=document.createElement('div'),b=document.createElement('button'),star=document.createElement('button')
      card.className='q3card'
      b.dataset.asset=m.key
      b.append(document.createElement('canvas'))
      if(lazy)lazy.observe(b)
      else thumbnail(b)
      const label=document.createElement('span')
      label.textContent=m.name;b.append(label);b.title=m.name
      b.onclick=()=>select(m.key)
      star.dataset.favorite=m.key;star.disabled=!store
      star.onclick=()=>{
        try{store.toggle(m.key);error.textContent='';filter()}
        catch(e){error.textContent=e.message}
      }
      card.append(b,star);list.append(card)
    }
  }
  function editing(on){
    editor.hidden=!on
    el('.q3cats').hidden=el('footer').hidden=on
    if(!on&&returnTo?.isConnected)returnTo.focus()
  }
  function edit(mode){
    const adding=mode==='add',removing=mode==='remove'
    const items=adding?selection:current.items
    returnTo=document.activeElement
    const action=adding?'Salva':removing?'Rimuovi':'Rinomina'
    el('.q3edit h3').textContent=adding?'Salva in «I miei oggetti»':removing?'Rimuovere l’oggetto?':'Rinomina oggetto'
    const canvas=document.createElement('canvas')
    el('.q3edit .q3focus').replaceChildren(canvas)
    drawSelection(canvas,items,true)
    el('.q3summary').textContent=removing?'«'+current.name+'» verrà rimosso dalla libreria e dai preferiti. Le copie nei disegni resteranno invariate.':
      count(items.length)+' · Salvati in questo browser. Se cancelli i dati del sito, perderai la libreria locale.'
    el('.q3edit label').hidden=removing
    input.value=adding?(name||items[0]?.label||'Nuovo oggetto'):current.name
    el('.q3confirm').textContent=action
    editor.classList.toggle('q3deleting',removing)
    el('.q3edit .q3warn').textContent=''
    editing(true)
    if(removing)el('.q3back').focus()
    else{input.focus();input.select()}
    editor.onsubmit=e=>{
      e.preventDefault()
      let key
      try{
        if(adding)key=store.save(input.value,items)
        else if(removing)store.remove(current.key)
        else{key=current.key;store.rename(key,input.value)}
      }catch(err){el('.q3edit .q3warn').textContent=err.message;return}
      error.textContent=''
      editing(false)
      if(!removing)search.value=''
      build();setCategory(adding?mine:category)
      if(key){
        select(key)
        const button=el('[data-asset][aria-pressed=true]')
        button.scrollIntoView({block:'nearest',inline:'nearest'})
        button.focus({preventScroll:true})
      }else search.focus()
    }
  }
  el('.q3close').onclick=el('.q3cancel').onclick=close
  saveButton.onclick=()=>edit('add')
  el('.q3rename').onclick=()=>edit('rename')
  el('.q3remove').onclick=()=>edit('remove')
  el('.q3back').onclick=()=>editing(false)
  dialog.oncancel=e=>{if(!editor.hidden){e.preventDefault();editing(false)}}
  el('.q3params').oninput=e=>{if(e.target.dataset.param)refresh()}
  custom.oninput=e=>{
    const tint=el('#q3CustomColor')
    if(e.target===tint)tint.dataset.changed='yes'
    if(e.target.id==='q3Material'){
      const tutto=(el('#q3Part')?.value||'all')==='all'
      posa=!control.hidden&&tutto&&e.target.value?finituraDi({material:e.target.value}).finish:null
      delete tint.dataset.changed
      tint.value=finishes[e.target.value]?.[1]||tint.defaultValue
    }
    refresh()
  }
  apply.onclick=()=>{
    if(!object)return
    const {material,color,finish}=valore()
    try{
      if(onSurface(material,color,finish)!==false)close()
    }catch(error){warn.textContent=error.message}
  }
  search.oninput=filter
  for(const b of all('[data-cat]'))b.onclick=()=>setCategory(b.dataset.cat)
  add.onclick=free.onclick=event=>{
    if(!current)return
    try{
      if(event.currentTarget===add&&opening){
        if(onWindow(opening)!==false)close()
        return
      }
      const model=object||(current.items?store.place(current.key):null)
      if(model&&onPlace(model)!==false)close()
    }catch(e){warn.textContent=e.message}
  }
  dialog.onclose=()=>{lazy?.disconnect();dialog.remove()}
  build();setCategory('Tutti')
  document.body.append(dialog)
  dialog.showModal()
  return dialog
}
