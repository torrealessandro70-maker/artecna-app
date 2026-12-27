import {area,dist} from './geometry.js'
import {lineLength} from './project.js'
import {meshStats,planeArea} from './kernel.js'
import {catalogo} from './catalogo.js'
import {excel} from './computo-xlsx.js'

const euro = n=>n.toLocaleString('it-IT',{style:'currency',currency:'EUR'})
const fmt = n=>n.toLocaleString('it-IT',{maximumFractionDigits:4})
const round = n=>Math.round((n+Number.EPSILON)*1e4)/1e4
const valid = n=>Number.isFinite(n)&&n>=0&&n<=9999999.99
const columns=['Codice','Descrizione','U.M.','Quantità','Prezzo unitario','Importo']
const materials=new Set(['rovere','noce','pietra','marmo','cemento','mattone','intonaco','metallo','vetro','tegole','erba'])
const descrizione = i=>materials.has(i.material)?' · '+i.material:''

export function compute(scene,prices={},{byMaterial=false}={}){
  const registry=new Map()
  const stats={walls:0,length:0,gross:0,openings:0,doors:0,windows:0,net:0,volume:0,floors:0,paths:0,faces:0,solids:0,objects:0}
  const indices=new Map(scene.items.map(i=>[i.id,i])),counted=new Set()
  function add(code,title,unit,value,item){
    if(value<=0||!Number.isFinite(value))return
    const suffix=descrizione(item||{})
    const id=code+(suffix?'_'+item.material:'')
    if(!registry.has(id))registry.set(id,{id,description:title+suffix,unit,quantity:0})
    registry.get(id).quantity+=value
  }
  for(const g of scene.meta?.groups||[]){
    const first=indices.get(g.ids[0])
    const asset=catalogo.find(m=>m.name===first?.label)
    if(!asset||g.ids.some(id=>indices.get(id)?.label!==asset.name||counted.has(id)))continue
    stats.objects++
    if(!byMaterial){
      add('oggetto_'+asset.key,asset.name+' · fornitura a pezzo','cad',1)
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
      add('pareti','Finitura netta delle pareti, entrambe le facce','m²',net*2,i)
      add('muratura','Volume di muratura al netto dei vani','m³',net*i.t,i)
      add('battiscopa','Battiscopa su entrambi i lati, escluse le porte','m',Math.max(0,length-i.openings.reduce((n,o)=>n+(o.kind==='door'?o.w:0),0))*2)
      for(const o of i.openings){
        const door=o.kind==='door'
        stats[door?'doors':'windows']++
        const w=Math.round(o.w*1000),h=Math.round(o.h*1000)
        add((door?'porta':'finestra')+'_'+w+'_'+h,(door?'Porta':'Finestra')+' da '+w+' × '+h+' mm','cad',1)
      }
    }else if(i.kind==='floor'){
      const a=area(i.points)
      stats.floors+=a
      add('pavimento','Pavimentazione in pianta','m²',a,i)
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
      add('rivestimento','Superficie dei solidi, tutte le facce','m²',metrics.area,i)
    }
  }
  const rows=[]
  let total=0,quoted=0
  for(const r of registry.values()){
    const quantity=round(r.quantity)
    if(!quantity)continue
    const price=Object.hasOwn(prices,r.id)&&valid(prices[r.id])?Math.round(prices[r.id]*100)/100:null
    // Round at line level. Multiplying the integer measure by cents avoids
    // binary half-cent errors on common three-decimal quantities.
    const cents=price===null?null:Math.round(Math.round(quantity*10000)*Math.round(price*100)/10000)
    if(cents!==null){quoted++;total+=cents}
    rows.push({...r,quantity,price,amount:cents===null?null:cents/100})
  }
  return {rows,stats,total:total/100,quoted}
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

function download(data,type,ext){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([data],{type}));a.download='ARTECNA-computo-3D.'+ext
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000)
}
function printReport(scene,data,notes){
  const out=document.createElement('article')
  out.className='q3print'
  const heading=document.createElement('h1'),title=document.createElement('h2')
  title.textContent='ARTECNA Lavori edili · '+(data.quoted?'Preventivo':'Computo metrico')
  heading.textContent=scene.name;out.append(title,heading)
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

export function apriComputo(scene,{prices={},onPrices=()=>{}}={}){
  let byMaterial=false,data,stored={...prices}
  const current={...prices}
  const d=document.createElement('dialog')
  d.className='q3dialog q3compute'
  d.setAttribute('aria-labelledby','q3ctitle')
  d.innerHTML='<header><div><h2 id="q3ctitle">Computo e preventivo</h2><p></p></div><button class="q3close" aria-label="Chiudi">×</button></header>'+
   '<div class="q3body"><div class="q3metrics"></div><div class="q3options"><label><input type="checkbox"> Scomponi gli oggetti di libreria per materiale</label></div>'+
   '<p class="q3hint">Inserisci il prezzo solo sulle lavorazioni da offrire. Le caselle vuote sono escluse dal totale.</p>'+
   '<div class="q3table"><table><thead><tr>'+columns.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody></tbody></table></div>'+
   '<p class="q3empty" hidden>Nessun elemento misurabile. Disegna un muro, una stanza o un solido.</p>'+
   '<details><summary>Criteri di misura</summary><p></p></details></div>'+
   '<footer><div class="q3total" aria-live="polite"></div><div class="q3export"><button class="plain" data-out="csv">CSV</button><button class="plain" data-out="xlsx">Excel</button><button class="plain" data-out="print">Stampa / PDF</button><button class="primary" data-out="save">Applica prezzi</button></div><span class="q3warn" role="alert"></span></footer>'
  const el=k=>d.querySelector(k),all=k=>d.querySelectorAll(k)
  el('header p').textContent=scene.name+' · '+(scene.meta?.storeys?'Piani accesi · ':'')+'Categorie nascoste escluse'
  const note='Sviluppo dei muri in asse. La finitura riguarda le due facce e detrae i vani. Il volume di muratura usa lo spessore di ciascun muro. Gli oggetti di libreria raggruppati sono conteggiati a pezzo oppure per materiale. Le somme geometriche includono le superfici a contatto e le eventuali sovrapposizioni. Verifica le quantità e applica un prezzo solo alle voci da includere.'
  el('details p').textContent=note
  function pricesChanged(){
    const invalid=el('input[aria-invalid=true]')
    const overflow=Object.keys(current).length>512
    el('.q3warn').textContent=invalid?'Inserisci un prezzo da 0 a 9.999.999,99 € con al massimo due decimali.':overflow?'Troppe tariffe. Svuota le caselle dei prezzi che non usi.':''
    el('.q3options input').disabled=!!invalid||overflow
    for(const b of all('[data-out]'))b.disabled=!!invalid||overflow||!data.rows.length
    el('.q3total').innerHTML=invalid?'<strong>Correggi i prezzi</strong>':
      '<small>Voci prezzate '+data.quoted+' su '+data.rows.length+' · IVA esclusa</small><strong>'+(data.quoted?(data.quoted===data.rows.length?'Totale ':'Parziale ')+euro(data.total):'Da prezzare')+'</strong>'
  }
  function refresh(){
    data=compute(scene,current,{byMaterial})
    const s=data.stats
    const metrics=[['Pavimenti',s.floors,'m²'],['Muri in asse',s.length,'m'],['Vani detratti',s.openings,'m²'],['Netto per lato',s.net,'m²'],['Muratura',s.volume,'m³'],['Facce piane',s.faces,'m²'],['Solidi',s.solids,'m³'],['Percorsi',s.paths,'m'],['Oggetti',s.objects,'cad']]
    el('.q3metrics').innerHTML=metrics.filter(([,v])=>v).map(([label,v,u])=>'<div><small>'+label+'</small><b>'+fmt(round(v))+' '+u+'</b></div>').join('')
    el('.q3options').hidden=!s.objects
    el('.q3table').hidden=!data.rows.length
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
        data=compute(scene,current,{byMaterial})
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
    if(JSON.stringify(stored)!==JSON.stringify(current)){
      if(onPrices({...current})===false)return false
      stored={...current}
    }
    return true
  }
  function askExit(){
    if(el('input[aria-invalid=true]')||JSON.stringify(stored)!==JSON.stringify(current)){
      if(!window.confirm('Chiudere senza applicare le modifiche ai prezzi?'))return
    }
    d.close()
  }
  el('.q3close').onclick=askExit
  d.oncancel=e=>{e.preventDefault();askExit()}
  d.onclose=()=>d.remove()
  el('.q3options input').onchange=e=>{byMaterial=e.target.checked;refresh()}
  for(const b of all('[data-out]'))b.onclick=()=>{
    try{
      const k=b.dataset.out
      if(k==='save'){if(apply())d.close();return}
      if(k==='print')printReport(scene,data,note)
      if(k==='csv')download(csvComputo(data),'text/csv;charset=utf-8','csv')
      if(k==='xlsx')download(excel(tabellaComputo(data)),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','xlsx')
    }catch{el('.q3warn').textContent='Operazione non riuscita. Controlla il modello e riprova.'}
  }
  refresh()
  document.body.append(d);d.showModal()
  return d
}
