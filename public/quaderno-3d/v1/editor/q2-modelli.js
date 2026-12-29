import {dist,id} from './geometry.js'
import {check,copy,finishes,fresh,group} from './project.js'
import {formatLength,lengthText,parseLength,unit} from '../units.js'
import {camera,fit} from './view.js'
import {render} from './render.js'
import {stratigrafia,muroCurvo,muroSagomato,veletta,controsoffitto,tetto,specchia,raccordo,rifila,daTraccia} from './q2-geometrie.js'

const nomi={strati:'Muro o solaio a strati',curvo:'Muro curvo',inclina:'Parete inclinata o ad altezza variabile',
  nicchia:'Nicchia',arco:'Vano ad arco',soffitto:'Controsoffitto',veletta:'Veletta',tetto:'Tetto dal perimetro',
  specchia:'Specchia',raccorda:'Raccorda',smussa:'Smussa',estendi:'Estendi',taglia:'Taglia'}
const fail=message=>{throw Error(message)}
const stretti=['estendi','taglia']
const angoli=['raccorda','smussa']
const nomeTipo={wall:'Muro',path:'Linea',floor:'Pavimento',face:'Faccia',solid:'Solido',mesh:'Solido'}

function tracce(a,b){
  if([a,b].some(i=>i.kind!=='path'||i.points.length!==2))fail('Usa due segmenti consecutivi.')
  const [v,w]=a.points
  for(const [x,y] of [[v,w],[w,v]])for(const [p,q] of [b.points,[...b.points].reverse()]){
    if(dist(y,p)<1e-7&&Math.abs((y.z||0)-(p.z||0))<1e-7)return {...a,points:[x,y,q]}
  }
  fail('I due segmenti devono avere un estremo in comune.')
}
function specchiaAttacchi(next,items){
  const walls=new Set(items.filter(i=>i.kind==='wall').flatMap(w=>[w.id,...w.openings.map(o=>o.id)]))
  for(const m of next.meta?.marks||[]){
    if(walls.has(m.source?.id)){
      if(m.source.face==='side+')m.source.face='side-'
      else if(m.source.face==='side-')m.source.face='side+'
    }
    for(const a of m.anchors||[])if(a&&walls.has(a.id)){
      for(const k of ['i','j'])if(a[k]<4)a[k]=3-a[k]
    }
  }
}

// Il documento viene modificato soltanto alla conferma, in un passaggio.
// Tutti gli elementi derivati restano sul piano e nelle categorie d'origine.
export function modellazione(scene,keys,data){
  const {tipo}=data
  if(!Object.hasOwn(nomi,tipo))fail('Scegli una lavorazione.')
  const next=copy(scene),items=keys.map(k=>next.items.find(i=>i.id===k))
  if(!keys.length||keys.length!==new Set(keys).size||items.some(i=>!i||i.hidden))
    fail('Seleziona gli elementi visibili nel disegno. Per un vano scegli il muro che lo contiene.')
  if(stretti.includes(tipo)&&items.length!==2)fail('Seleziona due linee o due muri da usare come riferimento.')
  if(items.length>1&&!stretti.includes(tipo)&&tipo!=='specchia'&&!(angoli.includes(tipo)&&items.length===2))
    fail('Seleziona un solo elemento.')
  const source=items[data.reverse&&stretti.includes(tipo)?1:0]
  const add=['tetto','veletta','soffitto'].includes(tipo)||(tipo==='specchia'&&data.duplicate)
  const groups=next.meta?.groups.filter(g=>g.ids.some(k=>keys.includes(k)))||[]
  if(!add&&groups.some(g=>g.component||g.ids.some(k=>!keys.includes(k))))
    fail('Separa il gruppo o il componente prima di questa modifica.')
  let result,replace=[source],description=nomi[tipo]
  if(tipo==='specchia'){
    result=specchia(scene,add?fresh(items):items,data)
    replace=items
    if(!add)specchiaAttacchi(next,items)
  }else if(tipo==='strati'){
    result=[stratigrafia(source,data.layers)]
    description+=' · '+lengthText(result[0].kind==='wall'?result[0].t:result[0].h)
  }else if(tipo==='curvo'){
    result=muroCurvo(daTraccia(source,data),data)
    description+=' · '+result.length+' tratti'
  }else if(['nicchia','arco','inclina'].includes(tipo)){
    result=[{...muroSagomato(source,data),id:id()}]
  }else if(tipo==='tetto')result=[tetto(source,data)]
  else if(tipo==='veletta')result=[veletta(source,data)]
  else if(tipo==='soffitto')result=[controsoffitto(source,data)]
  else if(angoli.includes(tipo)){
    replace=items
    const base=items.length===1?source:tracce(...items)
    result=[{...raccordo(base,items.length===1?data:{...data,vertex:2}),id:id()}]
  }else result=[rifila(source,items.find(i=>i!==source),data)]
  const ids=result.map(i=>i.id)
  if(add){
    next.items.push(...result)
  }else{
    next.items=next.items.flatMap(i=>i===replace[0]?result:replace.includes(i)?[]:[i])
  }
  for(const layer of [...(next.meta?.tags||[]),...(next.meta?.storeys||[]),...(add?[]:groups)]){
    const connected=layer.ids.filter(k=>replace.some(i=>i.id===k))
    if(!connected.length)continue
    const selected=tipo==='specchia'?ids.filter((_,k)=>connected.includes(items[k].id)):ids
    if(!add)layer.ids=layer.ids.filter(k=>!connected.includes(k))
    layer.ids.push(...selected)
  }
  if(tipo==='curvo')group(next,ids,'Muro curvo')
  if(tipo==='specchia'&&add)for(const g of groups){
    if(g.ids.every(k=>keys.includes(k)))group(next,g.ids.map(k=>ids[keys.indexOf(k)]),g.name)
  }
  const problem=check(next)
  if(problem)fail(problem)
  const missing=new Set(add?[]:replace.filter(i=>!ids.includes(i.id)).map(i=>i.id))
  const lost=next.meta?.marks.filter(m=>missing.has(m.source?.id)||m.anchors?.some(a=>missing.has(a?.id))).length||0
  return {next,ids,result,description,lost,preserve:!add}
}

const options=(pairs,active)=>pairs.map(([key,label])=>
  '<option value="'+key+'"'+(key===active?' selected':'')+'>'+label+'</option>').join('')
const select=(key,label,pairs,active)=>'<label>'+label+'<select name="'+key+'">'+options(pairs,active)+'</select></label>'
const input=(key,label,value,kind='length')=>'<label>'+label+(kind==='length'?' · '+unit():'')+
  '<input autocomplete="off" maxlength="24" inputmode="decimal" name="'+key+'" data-kind="'+kind+'" value="'+
  (kind==='length'?formatLength(value):String(value))+'"></label>'
const checkBox=(key,label)=>'<label class="q3ratio"><input type="checkbox" name="'+key+'">'+label+'</label>'
const campoZ=(z,t='Quota inferiore')=>input('z',t,z)
const spessore=t=>input('thickness','Spessore',t)
const altezza=h=>input('height','Altezza',h)
const larghezza=w=>input('width','Larghezza',w)
const direzione=angle=>input('angle','Angolo da X · °',angle,'number')
const speciale='Il muro diventa un solido. Scegli una parete senza vani, strati o rivestimenti per faccia. '
function strumenti(tipo,i,n){
  const wall=i.kind==='wall',a=wall?i.a:i.points?.[0],b=wall?i.b:i.points?.[1],L=a&&b?dist(a,b):3
  const w=Math.min(1,L*.4),h=i.h||2.8,z=i.z??a?.z??0
  switch(tipo){
    case 'strati':return ['<div data-layers style="grid-column:1/-1"></div>',
      (wall?'Ordine da sinistra a destra, guardando da A verso B. L’asse e i vani restano fermi.':'Ordine dall’alto al basso. La superficie finita rimane alla stessa quota.')+
        ' La somma aggiorna lo spessore. Se lo stiri, gli strati cambiano in proporzione.']
    case 'curvo':return [input('sag','Freccia con segno',Math.min(L/4,.5))+input('segments','Segmenti',Math.max(2,Math.min(16,Math.floor(L/.14))),'number')+
      (wall?'':altezza(2.8)+input('width','Spessore',.15)),
    'Da una linea o un muro semplice. Freccia positiva verso destra da A a B. L’arco viene suddiviso in muri rettilinei collegati.']
    case 'inclina':return [input('hA','Altezza in A',h)+input('hB','Altezza in B',h*.75)+input('slope','Inclinazione laterale · %',0,'percent'),
      speciale+'Con il 10% la testa si sposta verso destra di 10 cm per ogni metro di altezza.']
    case 'arco':
    case 'nicchia':{
      const arch=tipo==='arco',H=arch?Math.min(h*.85,2.2):h*.3
      return [input('at','Centro da A',L/2)+larghezza(w)+altezza(H)+input('sill','Base del vano',arch?0:h*.35)+
        (arch?input('rise','Freccia dell’arco',Math.min(w/2,H/2)):input('depth','Profondità',(i.t||.15)*.6)+
          select('side','Faccia da A a B',[['1','Destra'],['-1','Sinistra']])),
        speciale+(arch?'L’altezza include la parte curva. Usa metà della larghezza come freccia per il tutto sesto.':'La nicchia lascia un fondo pieno.')]
    }
    case 'soffitto':return [campoZ(z+2.7)+spessore(.05),'Scegli il pavimento o il perimetro chiuso. Il controsoffitto viene aggiunto sopra la quota indicata.']
    case 'veletta':return [campoZ(z+2.5)+larghezza(.1)+altezza(.2),'La veletta segue il percorso scelto o l’asse del muro.']
    case 'tetto':return [select('shape','Falde',[['una','Una'],['due','Due'],['quattro','Quattro']],'due')+direzione(0)+campoZ(z+2.8,'Quota di gronda')+
      input('rise','Rialzo al colmo',1)+spessore(.16)+input('overhang','Sporto',.25),
      'Seleziona un contorno chiuso o un pavimento. Le falde sono riferite al rettangolo di ingombro orientato. Lo spessore è verticale.']
    case 'specchia':return [direzione(90)+input('distance','Scarto asse dal centro',0)+checkBox('duplicate','Conserva anche gli originali'),
      'L’asse passa per il centro della selezione. Con 90° lo scarto positivo sposta l’asse verso +X.']
    case 'smussa':
    case 'raccorda':return [(n===2?'':input('vertex','Numero del vertice',i.kind==='path'?2:1,'number'))+
      input('radius',tipo==='smussa'?'Arretramento':'Raggio',.1),'Scegli un contorno, una spezzata o due linee unite. I vertici sono numerati da 1 nel verso del disegno.']
    default:return [select('end','Estremità da muovere',[['a','A · inizio'],['b','B · fine']],'b')+checkBox('reverse','Scambia i due elementi'),
      'Il primo tratto selezionato incontra la retta del secondo. Cambia l’estremità o scambia i tratti per scegliere il risultato.']
  }
}

function pannelloStrati(root,item,update){
  const wall=item.kind==='wall',size=wall?item.t:item.kind==='floor'?item.h:.24
  const materiali=Object.entries(finishes).map(([k,[nome]])=>[k,nome])
  const list=item.strata||[wall?'intonaco':'pietra',wall?'mattone':'cemento','intonaco'].map((material,i)=>({ratio:i===1?.8:.1,material,color:finishes[material][1]}))
  const table=document.createElement('div')
  root.append(table)
  const add=document.createElement('button')
  add.className='soft';add.textContent='+ Aggiungi strato'
  root.append(add)
  function aggiungi(material,color,width){
    const row=document.createElement('div')
    row.style.cssText='display:grid;grid-template-columns:1fr minmax(68px,28%) 40px 32px;align-items:end;gap:4px;padding-bottom:10px'
    row.innerHTML='<label>Materiale<select>'+options(materiali,material)+'</select></label>'+
      '<label>'+unit()+'<input inputmode="decimal" maxlength="24" value="'+formatLength(width)+'"></label>'+
      '<input type="color" aria-label="Colore dello strato" style="padding:3px" value="'+color+'"><button class="plain" aria-label="Rimuovi strato">×</button>'
    row.querySelector('select').oninput=e=>{row.querySelector('[type=color]').value=finishes[e.target.value][1]}
    row.querySelector('button').onclick=()=>{row.remove();add.disabled=table.children.length>=12;update()}
    table.append(row);add.disabled=table.children.length>=12
  }
  for(const l of list)aggiungi(l.material,l.color,l.ratio*size)
  add.onclick=()=>{if(table.children.length<12)aggiungi('intonaco',finishes.intonaco[1],.01);update()}
  return ()=>[...table.children].map(row=>({width:parseLength(row.querySelector('input').value),
    material:row.querySelector('select').value,color:row.querySelector('[type=color]').value}))
}

export function apriModelli({scene,keys,commit,toast}){
  const selected=keys.map(k=>scene.items.find(i=>i.id===k))
  if(!selected.length||selected.some(i=>!i)){
    toast('Seleziona un muro, un contorno o una linea, poi riapri Modellazione.')
    return
  }
  const i=selected[0],pair=selected.length===2
  const active=selected.length>1?pair&&selected.every(it=>it.kind==='path')?'taglia':'specchia':
    i.kind==='path'?(i.points.length===2?'curvo':'raccorda'):i.kind==='mesh'?'specchia':i.kind==='solid'&&i.h?'smussa':'strati'
  const dialog=document.createElement('dialog')
  dialog.className='q3dialog q3divisione'
  dialog.setAttribute('aria-label','Modellazione')
  dialog.innerHTML='<header><div><h2>Modellazione</h2><p>Selezione · '+(keys.length===1?nomeTipo[i.kind]:keys.length+' elementi')+'</p></div>'+
    '<button class="q3close" aria-label="Chiudi">×</button></header>'+
    '<div class="q3divBody"><section>'+select('tipo','Comando',Object.entries(nomi),active)+
    '<p data-hint></p><canvas width="840" height="490" style="cursor:default" aria-label="Anteprima del risultato"></canvas>'+
    '<div class="row"><button class="soft" data-turn>Ruota</button><button class="soft" data-plan>Pianta</button></div><p data-info></p></section>'+
    '<section><h3>Misure e materiali</h3><div class="q3params"></div></section></div>'+
    '<footer><p class="q3warn" role="alert"></p><button class="plain" data-cancel>Annulla</button><button class="primary" data-save>Applica</button></footer>'
  const el=q=>dialog.querySelector(q),form=el('.q3params'),ok=el('[data-save]'),operation=el('select')
  const canvas=el('canvas'),ctx=canvas.getContext('2d')
  const v={az:.48,el:.52,plan:false}
  let layers,preview
  function paint(){
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
    if(!preview)return
    const {result}=preview
    const items=result.slice()
    if(stretti.includes(operation.value))items.push(selected[el('[name=reverse]').checked?0:1])
    if(operation.value==='specchia'&&el('[name=duplicate]').checked)items.push(...selected)
    fit(v,{items},canvas.width,canvas.height)
    const cam=camera(canvas.width,canvas.height,v)
    render(ctx,{items},cam,{grid:false,cut:false})
    for(const path of items)if(path.kind==='path'){
      ctx.beginPath()
      for(const [k,p] of path.points.entries()){
        const {x,y}=cam.project(p.x,p.y,p.z||0)
        if(k)ctx.lineTo(x,y)
        else ctx.moveTo(x,y)
      }
      ctx.strokeStyle=path===items[0]?'#0c5ead':'#ac4e18';ctx.lineWidth=4;ctx.stroke()
    }
    if(angoli.includes(operation.value)&&selected.length===1&&i.points.length<=60){
      ctx.font='bold 22px sans-serif';ctx.fillStyle='#155fae'
      i.points.forEach((p,k)=>{
        const {x,y}=cam.project(p.x,p.y,p.z??i.z??0)
        ctx.fillText(k+1,x+5,y-7)
      })
    }
  }
  function update(){
    ok.disabled=true
    el('[data-info]').textContent=''
    try{
      const data={tipo:operation.value}
      for(const f of form.querySelectorAll('[name]')){
        let value=f.type==='checkbox'?f.checked:f.value
        if(f.dataset.kind==='length')value=parseLength(value)
        if(f.dataset.kind==='number'||f.dataset.kind==='percent'){
          if(!value.trim()||!Number.isFinite(Number(value.replace(',','.'))))fail('Inserisci un valore numerico.')
          value=Number(value.replace(',','.'))/(f.dataset.kind==='percent'?100:1)
        }
        data[f.name]=f.name==='side'?Number(value):value
      }
      if(layers)data.layers=layers()
      preview=modellazione(scene,keys,data)
      paint()
      el('.q3warn').textContent=preview.lost?'La forma sostituisce la geometria iniziale. Quote collegate da rifare · '+preview.lost:''
      el('[data-info]').textContent=preview.description+' · Ctrl+Z per annullare.'
      ok.disabled=false
    }catch(error){
      preview=null;paint()
      el('.q3warn').textContent=error.message
    }
  }
  function setup(){
    const [html,help]=strumenti(operation.value,i,keys.length)
    form.innerHTML=html;el('[data-hint]').textContent=help
    layers=operation.value==='strati'?pannelloStrati(el('[data-layers]'),i,update):null
    update()
  }
  operation.onchange=setup
  form.oninput=update
  el('[data-turn]').onclick=()=>{v.plan=false;v.az+=Math.PI/4;el('[data-plan]').textContent='Pianta';paint()}
  el('[data-plan]').onclick=e=>{v.plan=!v.plan;e.currentTarget.textContent=v.plan?'Vista 3D':'Pianta';paint()}
  el('.q3close').onclick=el('[data-cancel]').onclick=()=>dialog.close()
  ok.onclick=()=>{
    if(!preview||ok.disabled)return
    const {next,ids,preserve,description}=preview
    if(commit(next,ids,preserve)){dialog.close();toast(description+' · Ctrl+Z per annullare.')}
  }
  dialog.onclose=()=>dialog.remove()
  document.body.append(dialog);dialog.showModal();setup()
  return dialog
}
