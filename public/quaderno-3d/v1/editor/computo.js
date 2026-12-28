import {area,dist} from './geometry.js'
import {lineLength,finishes} from './project.js'
import {rivestimenti} from './texture-superfici.js'
import {porte} from './porte.js'
import {vistaFasi} from './fasi.js'
import {meshStats,planeArea} from './kernel.js'
import {catalogo} from './catalogo.js'
import {excel} from './computo-xlsx.js'

const euro = n=>n.toLocaleString('it-IT',{style:'currency',currency:'EUR'})
const fmt = n=>n.toLocaleString('it-IT',{maximumFractionDigits:4})
const round = n=>Math.round((n+Number.EPSILON)*1e4)/1e4
const valid = n=>Number.isFinite(n)&&n>=0&&n<=9999999.99
const columns=['Codice','Descrizione','U.M.','Quantità','Prezzo unitario','Importo']
const materials=new Set(['rovere','noce','pietra','marmo','cemento','mattone','intonaco','metallo','vetro','tegole','erba'])
// Il codice della tariffa distingue i formati e le tinte. La precisione
// corrisponde a quella delle quote in cm, senza superare i 63 caratteri.
function finitura(i,coating){
  const name=rivestimenti.get(i?.material)?.name||(materials.has(i?.material)?i.material:'')
  if(coating&&!i.finish&&i.color.toLowerCase()!==finishes[i.material]?.[1]){
    const color=i.color.toLowerCase()
    return {id:'_'+(i.material||'tinta')+'_'+color.slice(1),text:' · '+(name||'Tinta')+' · '+color}
  }
  if(!i?.finish)return name?{id:'_'+i.material,text:' · '+name}:{id:'',text:''}
  const {width,height}=i.finish
  const n=m=>Math.round(m*1e5)
  const size=m=>(n(m)/1000).toLocaleString('it-IT',{useGrouping:false,maximumFractionDigits:3})
  const color=i.color.toLowerCase()
  const id='_'+(i.material||'tinta')+'_'+n(width).toString(36)+'_'+n(height).toString(36)+'_'+color.slice(1)
  const text=' · '+(name.split(' · ')[0]||'Tinta')+' · '+size(width)+' × '+size(height)+' cm · '+color
  return {id,text}
}

const views={work:'Interventi',before:'Stato di fatto',demo:'Demolizioni',new:'Nuove costruzioni',after:'Progetto'}
const scopes={
  work:'Solo demolizioni e nuove costruzioni, con quantità e prezzi separati.',
  before:'Elementi conservati e da demolire. Si applicano i prezzi del computo originale, condivisi con Progetto.',
  demo:'Solo gli elementi da demolire o rimuovere.',
  new:'Solo i nuovi elementi.',
  after:'Elementi conservati e nuovi. Si applicano i prezzi del computo originale, condivisi con Stato di fatto.'
}
const assigned=scene=>scene.items.some(i=>i.phase==='demo'||i.phase==='new')
const floorVoid=o=>o.kind==='void'&&o.sill===0

// Sul prospetto locale x parte da A e y è la quota dalla base. Il segno
// della distanza dalla retta vale anche per tagli verticali o invertiti.
function areaTagliata({nx,nz,d},x,y,w,h){
  const vertici=[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]
  const parte=[]
  const distanza=p=>nx*p.x+nz*p.y-d
  let a=vertici.at(-1),da=distanza(a)
  for(const b of vertici){
    const db=distanza(b)
    if((da<0&&db>0)||(da>0&&db<0)){
      const t=da/(da-db)
      parte.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})
    }
    if(db<=0)parte.push(b)
    a=b;da=db
  }
  return area(parte)
}

function superficieFascia(wall,length,net,band){
  const linea=band.line||{nx:0,nz:1,d:band.height}
  let misura=areaTagliata(linea,0,0,length,wall.h)
  for(const o of wall.openings)misura-=areaTagliata(linea,o.at-o.w/2,o.sill,o.w,o.h)
  return Math.max(0,Math.min(net,misura))
}

// Le voci a corpo dei gruppi e le voci per materiale sono alternative.
// La fase si filtra prima della misura, anche per i gruppi di libreria.
function measure(scene,{byMaterial=false,demoUnit='m3',phase}={}){
  const demo=phase==='demo',prefix=demo||phase==='new'?phase+'_':''
  const separate=scene.items.some(i=>i.coatings?.['side+']||i.coatings?.['side-'])
  const skirting=scene.items.some(i=>i.openings?.some(floorVoid))?
    'Battiscopa su entrambi i lati, escluse porte e aperture a pavimento':
    'Battiscopa su entrambi i lati, escluse le porte'
  const registry=new Map()
  const stats={walls:0,length:0,gross:0,openings:0,doors:0,windows:0,net:0,volume:0,floors:0,paths:0,faces:0,solids:0,objects:0}
  const indices=new Map(scene.items.map(i=>[i.id,i])),counted=new Set()
  function add(code,title,unit,value,item,coating=false){
    if(value<=0||!Number.isFinite(value))return
    const suffix=finitura(item,coating)
    const id=prefix+code.replaceAll('-','_')+suffix.id
    if(!registry.has(id)){
      const description=(phase?views[phase]+' · ':'')+title+suffix.text
      registry.set(id,{id,description,unit,quantity:0,...(phase?{phase}:{})})
    }
    registry.get(id).quantity+=value
  }
  for(const g of scene.meta?.groups||[]){
    const first=indices.get(g.ids[0])
    const asset=catalogo.find(m=>m.name===first?.label)
    if(!asset||g.ids.some(id=>indices.get(id)?.label!==asset.name||counted.has(id)))continue
    if(asset.key.startsWith('pv-')&&!byMaterial){
      // Il primo pezzo è il pannello intero, anche nei mosaici. Il bordo
      // esterno determina la superficie e i decori sovrapposti non si sommano.
      const a=first.kind==='mesh'?planeArea(first.vertices.slice(0,4)):area(first.points)
      stats[asset.cat==='Pavimenti'?'floors':'faces']+=a
      if(first.finish)add('superficie',demo?'Rimozione pannello':'Pannello','m²',a,first)
      else add('superficie_'+asset.key,(demo?'Rimozione · ':'')+asset.name,'m²',a)
      for(const id of g.ids)counted.add(id)
      continue
    }
    stats.objects++
    if(!byMaterial){
      add('oggetto_'+asset.key,demo?'Rimozione · '+asset.name:asset.name+' · fornitura a pezzo','cad',1)
      for(const id of g.ids)counted.add(id)
    }
  }
  for(const i of scene.items){
    if(counted.has(i.id))continue
    if(i.kind==='wall'){
      const length=dist(i.a,i.b)
      const openings=i.openings.reduce((n,o)=>n+o.w*o.h,0)
      const net=Math.max(0,length*i.h-openings)
      stats.walls++;stats.length+=length
      stats.gross+=length*i.h;stats.net+=net;stats.volume+=net*i.t;stats.openings+=openings
      if(demo){
        // Il tratto da demolire si misura una sola volta, al netto dei vani.
        if(demoUnit==='m2')add('muratura_m2','Muratura netta su un lato','m²',net,i)
        else add('muratura','Muratura al netto dei vani','m³',net*i.t,i)
      }else{
        if(separate){
          // Ogni lato contribuisce una volta, al netto degli stessi vani.
          for(const side of ['side+','side-']){
            const coating=i.coatings?.[side],band=coating?.band
            const lower=band?superficieFascia(i,length,net,band):net
            add('pareti','Finitura netta delle pareti','m²',lower,coating||i,!!coating)
            if(band)add('pareti','Finitura netta delle pareti','m²',net-lower,band.upper,true)
          }
        }else add('pareti','Finitura netta delle pareti, entrambe le facce','m²',net*2,i)
        add('muratura','Volume di muratura al netto dei vani','m³',net*i.t,i)
        const gaps=i.openings.reduce((n,o)=>n+(o.kind==='door'||floorVoid(o)?o.w:0),0)
        add('battiscopa',skirting,'m',Math.max(0,length-gaps)*2)
      }
      for(const o of i.openings){
        if(o.kind==='void')continue
        const door=o.kind==='door'
        stats[door?'doors':'windows']++
        const w=Math.round(o.w*1000),h=Math.round(o.h*1000)
        const label=demo?(door?'Rimozione porta':'Rimozione finestra'):(door?'Porta':'Finestra')
        const model=porte.get(o.doorType)
        const name=model?(demo?'Rimozione · ':'')+model.name:label
        add((model?.key||(door?'porta':'finestra'))+'_'+w+'_'+h,name+' da '+w+' × '+h+' mm','cad',1)
      }
    }else if(i.kind==='floor'){
      const a=area(i.points)
      stats.floors+=a
      add('pavimento',demo?'Rimozione pavimentazione':'Pavimentazione in pianta','m²',a,i)
    }else if(i.kind==='path'){
      const l=lineLength(i.points)
      stats.paths+=l
      add('tracciato','Sviluppo dei percorsi','m',l,i)
    }else if(i.kind==='face'||i.kind==='solid'&&i.h===0){
      const a=i.kind==='face'?planeArea(i.points):area(i.points);stats.faces+=a
      add('faccia','Superfici piane, una faccia','m²',a,i)
    }else if(i.kind==='mesh'||i.kind==='solid'){
      const metrics=i.kind==='mesh'?meshStats(i):{
        area:2*area(i.points)+lineLength([...i.points,i.points[0]])*i.h,volume:area(i.points)*i.h
      }
      stats.solids+=metrics.volume
      add('volume','Volume dei solidi','m³',metrics.volume,i)
      if(!demo||!metrics.volume)add('rivestimento','Superficie dei solidi, tutte le facce','m²',metrics.area,i)
    }
  }
  return {rows:[...registry.values()],stats}
}

function priceRows(measures,prices){
  const rows=[]
  let total=0,quoted=0
  for(const r of measures.rows){
    const quantity=round(r.quantity)
    if(!quantity)continue
    const price=Object.hasOwn(prices,r.id)&&valid(prices[r.id])?Math.round(prices[r.id]*100)/100:null
    // Round at line level. Multiplying the integer measure by cents avoids
    // binary half-cent errors on common three-decimal quantities.
    const cents=price===null?null:Math.round(Math.round(quantity*10000)*Math.round(price*100)/10000)
    if(cents!==null){quoted++;total+=cents}
    rows.push({...r,quantity,price,amount:cents===null?null:cents/100})
  }
  return {...measures,rows,total:total/100,quoted}
}

// Lo stato iniziale comprende i tratti che saranno demoliti, quello finale
// comprende i tratti nuovi. Soltanto i lavori entrano negli interventi.
export function computePhases(scene,prices={},{byMaterial=false,phaseView='work',demoUnit=scene.meta?.demoUnit}={}){
  if(!Object.hasOwn(views,phaseView))throw Error('Scegli una fase del computo.')
  const phaseData=phase=>{
    const data=measure(vistaFasi(scene,phase),{byMaterial,demoUnit,phase})
    return priceRows({...data,phaseView:phase},prices)
  }
  if(phaseView!=='work')return phaseData(phaseView)
  const demo=phaseData('demo'),added=phaseData('new')
  const stats={}
  for(const key of Object.keys(demo.stats))stats[key]=demo.stats[key]+added.stats[key]
  return {phaseView,phases:{demo,new:added},stats,rows:[...demo.rows,...added.rows],
    quoted:demo.quoted+added.quoted,total:(Math.round(demo.total*100)+Math.round(added.total*100))/100}
}

export function compute(scene,prices={},options={}){
  if(options.phaseView||assigned(scene))return computePhases(scene,prices,options)
  return priceRows(measure(scene,options),prices)
}

const titleFor=data=>data.quoted===data.rows.length&&data.quoted?'Totale preventivo, IVA esclusa':'Parziale delle voci prezzate, IVA esclusa'
export function tabellaComputo(data){
  return [columns,...data.rows.map((r,i)=>['Q3-'+String(i+1).padStart(3,'0'),r.description,r.unit,r.quantity,r.price,r.amount]),
    [null,titleFor(data),null,null,null,data.quoted?data.total:null]]
}
export function csvComputo(data){
  return '\ufeff'+tabellaComputo(data).map(row=>row.map(field=>{
    if(field===null)return ''
    if(typeof field==='number')return String(field).replace('.',',')
    return '"'+String(field).replaceAll('"','""')+'"'
  }).join(';')).join('\r\n')
}

function download(data,type,ext,phaseView){
  const a=document.createElement('a')
  const suffix=phaseView?'-'+views[phaseView].toLowerCase().replaceAll(' ','-'):''
  a.href=URL.createObjectURL(new Blob([data],{type}));a.download='ARTECNA-computo-3D'+suffix+'.'+ext
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
function printReport(scene,data,notes){
  const out=document.createElement('article')
  out.className='q3print'
  const heading=document.createElement('h1'),title=document.createElement('h2')
  title.textContent='ARTECNA Lavori edili · '+(data.quoted?'Preventivo':'Computo metrico')
  heading.textContent=scene.name+(data.phaseView?' · '+views[data.phaseView]:'');out.append(title,heading)
  const table=document.createElement('table')
  const header=table.createTHead(),body=table.createTBody()
  for(const [i,row] of tabellaComputo(data).entries()){
    const tr=(i===0?header:body).insertRow()
    for(const [k,v] of row.entries())tr.insertCell().textContent=v===null?'':typeof v==='number'?(k>3?euro(v):fmt(v)):v
  }
  const foot=document.createElement('p')
  foot.textContent=notes
  out.append(table,foot);document.body.append(out)
  document.body.classList.add('q3printing')
  try{window.print()}finally{out.remove();document.body.classList.remove('q3printing')}
}

function summary(stats,phase){
  const metrics=[
    ['Muri in asse',stats.length,'m'],['Lordo per lato',stats.gross,'m²'],['Vani detratti',stats.openings,'m²'],
    ['Netto per lato',stats.net,'m²'],['Muratura',stats.volume,'m³'],['Pavimenti',stats.floors,'m²'],
    ['Porte',stats.doors,'cad'],['Finestre',stats.windows,'cad'],['Facce piane',stats.faces,'m²'],
    ['Solidi',stats.solids,'m³'],['Percorsi',stats.paths,'m'],['Oggetti',stats.objects,'cad']
  ]
  const values=metrics.filter(([,v])=>v).map(([label,v,u])=>'<div><small>'+label+'</small><b>'+fmt(round(v))+' '+u+'</b></div>').join('')
  if(!values)return ''
  return '<section>'+(phase?'<h3 data-phase="'+phase+'">'+views[phase]+'</h3>':'')+'<div class="q3metrics">'+values+'</div></section>'
}

export function apriComputo(scene,{prices={},onPrices=()=>{},phaseView}={}){
  let byMaterial=false,data,stored={...prices}
  const hasPhases=assigned(scene)
  let view=phaseView??(hasPhases?'work':'before')
  let storedUnit=scene.meta?.demoUnit||'m3',demoUnit=storedUnit
  const current={...prices}
  const d=document.createElement('dialog')
  d.className='q3dialog q3compute'
  d.setAttribute('aria-labelledby','q3ctitle')
  d.innerHTML='<header><div><h2 id="q3ctitle">Computo e preventivo</h2><p></p></div><button class="q3close" aria-label="Chiudi">×</button></header>'+
   '<div class="q3body"><div class="q3phase"><label>Computo<select id="q3PhaseView">'+
   Object.entries(views).map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('')+'</select></label>'+
   '<label id="q3UnitLabel">Demolizione muri<select id="q3DemoUnit"><option value="m3">Volume netto (m³)</option><option value="m2">Superficie netta (m²)</option></select></label></div>'+
   '<p class="q3scope"></p><div class="q3breakdown"></div><div class="q3options"><label><input type="checkbox"> Scomponi gli oggetti di libreria per materiale</label></div>'+
   '<p class="q3hint">Inserisci il prezzo solo sulle lavorazioni da offrire. Le caselle vuote sono escluse dal totale.</p>'+
   '<div class="q3table"><table><thead><tr>'+columns.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody></tbody></table></div>'+
   '<p class="q3empty" hidden>Nessun elemento misurabile. Disegna un muro, una stanza o un solido.</p>'+
   '<details><summary>Criteri di misura</summary><p></p></details></div>'+
   '<footer><div class="q3total" aria-live="polite"></div><div class="q3export"><button class="plain" data-out="csv">CSV</button><button class="plain" data-out="xlsx">Excel</button><button class="plain" data-out="print">Stampa / PDF</button><button class="primary" data-out="save">Applica prezzi</button></div><span class="q3warn" role="alert"></span></footer>'
  const el=k=>d.querySelector(k),all=k=>d.querySelectorAll(k)
  el('header p').textContent=scene.name+' · '+(scene.meta?.storeys?'Piani accesi · ':'')+'Categorie nascoste escluse'
  const note='I muri si misurano in asse. Per il netto su un lato si sottraggono i vani dal lordo. Il volume netto usa lo spessore di ciascun muro. Porte e finestre seguono la fase del muro e si contano a pezzo. In demolizione si sceglie una sola unità per i muri, m³ oppure m² su un lato, senza aggiungere finiture o battiscopa. Nelle altre viste la finitura comprende entrambe le facce al netto dei vani. Gli oggetti di libreria raggruppati si contano a pezzo oppure per materiale. Le somme geometriche includono le superfici a contatto e le eventuali sovrapposizioni.'
  el('details p').textContent=note+(scene.items.some(i=>i.coatings)?
    ' Le finiture dei due lati sono ripartite per materiale. Testate, sommità e spallette sono escluse dal calcolo.':'')
  if(scene.items.some(i=>i.coatings?.['side+']?.band||i.coatings?.['side-']?.band))
    el('details p').textContent+=' Per ogni fascia si detrae solo la porzione di vano che la attraversa. Le fasce con la stessa tariffa si sommano.'
  el('#q3PhaseView').value=view
  el('#q3DemoUnit').value=demoUnit
  const changed=()=>storedUnit!==demoUnit||JSON.stringify(stored)!==JSON.stringify(current)
  function pricesChanged(){
    const invalid=el('input[aria-invalid=true]')
    const overflow=Object.keys(current).length>512
    el('.q3warn').textContent=invalid?'Inserisci un prezzo da 0 a 9.999.999,99 € con al massimo due decimali.':overflow?'Troppe tariffe. Svuota le caselle dei prezzi che non usi.':''
    for(const control of all('.q3options input,.q3phase select'))control.disabled=!!invalid||overflow
    for(const b of all('[data-out]'))b.disabled=!!invalid||overflow||(!data.rows.length&&!(b.dataset.out==='save'&&changed()))
    el('[data-out=save]').textContent=storedUnit!==demoUnit?'Applica modifiche':'Applica prezzi'
    el('.q3total').innerHTML=invalid?'<strong>Correggi i prezzi</strong>':
      !data.rows.length?'<strong>Nessuna voce</strong>':
      '<small>Voci prezzate '+data.quoted+' su '+data.rows.length+' · IVA esclusa</small><strong>'+(data.quoted?(data.quoted===data.rows.length?'Totale ':'Parziale ')+euro(data.total):'Da prezzare')+'</strong>'
  }
  function refresh(){
    // Un disegno senza fasi si apre ancora con le voci del computo originale.
    const legacy=!hasPhases&&view==='before'&&phaseView===undefined
    data=compute(scene,current,{byMaterial,phaseView:legacy?undefined:view,demoUnit})
    el('#q3UnitLabel').hidden=!(data.phases?.demo.stats.walls||view==='demo'&&data.stats.walls)
    el('.q3scope').textContent=legacy?'Tutti gli elementi visibili sono nello stato di fatto.':scopes[view]
    el('.q3breakdown').innerHTML=data.phases?
      summary(data.phases.demo.stats,'demo')+summary(data.phases.new.stats,'new'):summary(data.stats)
    el('.q3options').hidden=!data.stats.objects
    el('.q3table').hidden=!data.rows.length
    el('.q3hint').hidden=!data.rows.length
    el('.q3empty').textContent=['work','demo','new'].includes(view)?
      'Nessuna quantità in questa vista. Seleziona gli elementi nel disegno e assegna la fase dei lavori.':
      'Nessun elemento misurabile. Disegna un muro, una stanza o un solido.'
    el('.q3empty').hidden=!!data.rows.length
    el('tbody').replaceChildren()
    for(const [k,r] of data.rows.entries()){
      const tr=el('tbody').insertRow()
      const fields=['Q3-'+String(k+1).padStart(3,'0'),r.description,r.unit,fmt(r.quantity)]
      for(const v of fields)tr.insertCell().textContent=v
      const input=document.createElement('input')
      input.type='text';input.inputMode='decimal';input.maxLength=10;input.autocomplete='off'
      input.placeholder='—'
      input.setAttribute('aria-label','Prezzo unitario in euro · '+r.description)
      input.value=r.price===null?'':r.price.toFixed(2).replace('.',',')
      input.onfocus=()=>input.select()
      tr.insertCell().append(input)
      const amount=tr.insertCell()
      amount.textContent=r.amount===null?'—':euro(r.amount)
      input.oninput=()=>{
        const value=input.value.trim().replace(',','.')
        const ok=!value||(/^(?:\d{1,7}(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)&&valid(Number(value)))
        input.setAttribute('aria-invalid',String(!ok))
        if(ok&&value)current[r.id]=Number(value)
        else delete current[r.id]
        // Per una variazione del prezzo bastano le quantità già calcolate.
        data=priceRows(data,current)
        amount.textContent=data.rows[k].amount===null?'—':euro(data.rows[k].amount)
        pricesChanged()
      }
      input.onchange=()=>{
        if(input.value&&input.getAttribute('aria-invalid')!=='true'&&Object.hasOwn(current,r.id))input.value=current[r.id].toFixed(2).replace('.',',')
      }
    }
    pricesChanged()
  }
  function apply(){
    if(el('input[aria-invalid=true]')||Object.keys(current).length>512)return false
    if(changed()){
      if(onPrices({...current},demoUnit)===false)return false
      stored={...current};storedUnit=demoUnit
    }
    return true
  }
  function askExit(){
    if(el('input[aria-invalid=true]')||changed()){
      if(!window.confirm('Chiudere senza applicare le modifiche ai prezzi o alle unità di misura?'))return
    }
    d.close()
  }
  el('.q3close').onclick=askExit
  d.oncancel=e=>{e.preventDefault();askExit()}
  d.onclose=()=>d.remove()
  el('.q3options input').onchange=e=>{byMaterial=e.target.checked;refresh()}
  el('#q3PhaseView').onchange=e=>{view=e.target.value;refresh()}
  el('#q3DemoUnit').onchange=e=>{demoUnit=e.target.value;refresh()}
  for(const b of all('[data-out]'))b.onclick=()=>{
    try{
      const k=b.dataset.out
      if(k==='save'){if(apply())d.close();return}
      if(k==='print')printReport(scene,data,el('.q3scope').textContent+' '+el('details p').textContent)
      if(k==='csv')download(csvComputo(data),'text/csv;charset=utf-8','csv',data.phaseView)
      if(k==='xlsx')download(excel(tabellaComputo(data)),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','xlsx',data.phaseView)
    }catch{el('.q3warn').textContent='Operazione non riuscita. Controlla il modello e riprova.'}
  }
  refresh()
  document.body.append(d);d.showModal()
  return d
}
