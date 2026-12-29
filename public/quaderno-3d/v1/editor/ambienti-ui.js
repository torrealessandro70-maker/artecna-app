import {esc,save,toast} from '../ui.js'
import {areaText,unit,lengthText,parseLength,formatLength} from '../units.js'
import {riconosciAmbienti,aggiornaAmbienti} from './ambienti.js'

const fmt=n=>n.toLocaleString('it-IT',{maximumFractionDigits:3})
const euro=n=>n.toLocaleString('it-IT',{style:'currency',currency:'EUR'})
const value=n=>n===null?'':String(n).replace('.',',')
const option=(i,title,on)=>'<option value="'+i+'"'+(on?' selected':'')+'>'+esc(title)+'</option>'

function pianta(rooms,current){
  const active=rooms[current],list=[]
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
  rooms.forEach((r,i)=>{
    if(r.storey!==active.storey||r.z!==active.z)return
    list.push({r,i})
    for(const p of r.points){
      left=Math.min(left,p.x)
      top=Math.min(top,p.y)
      right=Math.max(right,p.x)
      bottom=Math.max(bottom,p.y)
    }
  })
  const scale=Math.min(280/(right-left),180/(bottom-top))
  const x=p=>150+(p.x-(left+right)/2)*scale
  const y=p=>100+(p.y-(top+bottom)/2)*scale
  const path=ps=>'M'+ps.map(p=>x(p)+','+y(p)).join('L')+'Z'
  const shapes=list.map(({r,i})=>'<path data-room="'+i+'" class="'+(current===i?'attivo':'')+
    '" d="'+[r.points,...r.holes].map(path).join('')+'"><title>'+esc(r.name)+' · '+areaText(r.floor)+'</title></path>').join('')
  const ids=list.map(({r,i})=>'<text x="'+x(r.anchor)+'" y="'+y(r.anchor)+'">'+(i+1)+'</text>').join('')
  const lati=active.walls.map(({a,b,length},i)=>{
    if(length*scale<23||active.walls.length>40)return ''
    return '<g transform="translate('+((x(a)+x(b))/2)+' '+((y(a)+y(b))/2)+')"><circle r="8"/><text>'+String(i+1)+'</text></g>'
  }).join('')
  return '<svg viewBox="0 0 300 200" role="img" aria-label="Ambienti sul piano. I cerchi indicano i numeri delle pareti">'+shapes+ids+lati+'</svg>'
}

function scheda(r){
  const misure=[['Pavimento',areaText(r.floor)],['Soffitto',areaText(r.ceiling)],
    ['Volume interno',fmt(r.volume)+' m³'],['Perimetro',lengthText(r.perimeter)],
    ['Battiscopa',lengthText(r.skirting)],['Pareti nette',areaText(r.net)]]
  const walls=r.walls.map((w,i)=>'<tr><th scope="row">'+(i+1)+(w.label?' · '+esc(w.label):'')+
    '</th><td>'+formatLength(w.length)+'</td><td>'+formatLength(w.height)+'</td><td>'+fmt(w.gross)+
    '</td><td>'+fmt(w.gross-w.net)+'</td><td>'+fmt(w.net)+'</td></tr>').join('')
  const jobs=r.rows.map((row,i)=>'<div class="q3-job"><div><strong>'+esc(row.description)+'</strong><br>'+
    fmt(row.quantity)+' '+row.unit+'</div>'+
    '<label>Finitura o lavoro<input data-finish="'+i+'" maxlength="90" value="'+esc(row.finish)+
    '" placeholder="'+esc(row.standard||'Da indicare')+'"></label><label>€ / '+row.unit+
    '<input data-price="'+i+'" inputmode="decimal" placeholder="Prezzo" value="'+value(row.price)+'"></label>'+
    '<output data-amount="'+i+'"></output></div>').join('')
  return '<div class="q3-room-title"><label>Nome ambiente<input id="ambNome" maxlength="70" value="'+esc(r.name)+
    '"></label><label>Altezza utile ('+unit()+')<input inputmode="decimal" id="ambAltezza" placeholder="'+
    formatLength(r.defaultHeight)+'" value="'+(r.override===null?'':formatLength(r.override))+'"></label>'+
    '<button type="button" class="soft" id="ambRefresh">Ricalcola</button></div>'+
    (r.variable?'<p class="warning">Altezze diverse. Verifica la quota del soffitto. Il calcolo usa quella prevalente se il campo è vuoto.</p>':'')+
    '<dl>'+misure.map(([nome,n])=>'<div><dt>'+nome+'</dt><dd>'+n+'</dd></div>').join('')+'</dl>'+
    '<details><summary>'+r.walls.length+' tratti di parete · misure e vani</summary><div class="q3-room-table">'+
    '<table><thead><tr><th>Parete</th><th>L ('+unit()+')</th><th>H ('+unit()+')</th><th>Lordo m²</th><th>Vani m²</th><th>Netto m²</th></tr></thead><tbody>'+
    walls+'</tbody></table></div><p>Le aperture a pavimento si sottraggono anche dal battiscopa.</p></details>'+
    '<h3>Lavorazioni dell’ambiente</h3>'+jobs+
    '<div class="q3-room-total" aria-live="polite"></div>'+
    '<p>Le finiture indicate qui descrivono le lavorazioni e non cambiano la grafica. I costi degli ambienti sono separati dal computo generale.</p>'
}

function scarica(rooms,view){
  const lines=[['Piano','Ambiente','Pavimento m²','Soffitto m²','Volume m³','Perimetro m','Battiscopa m','Pareti nette m²','Importo €','Voci da prezzare']]
  for(const r of rooms)lines.push([r.levelName,r.name,r.floor,r.ceiling,r.volume,r.perimeter,r.skirting,r.net,r.total,r.rows.filter(j=>j.price===null).length])
  lines.push([],['Piano','Ambiente','Lavorazione','Finitura','Quantità','UM','Prezzo €','Importo €'])
  for(const r of rooms)for(const j of r.rows)lines.push([r.levelName,r.name,j.description,j.finish,j.quantity,j.unit,j.price,j.amount])
  lines.push([],['Piano','Ambiente','Parete','Lunghezza m','Altezza m','Lordo m²','Vani m²','Netto m²'])
  for(const r of rooms)r.walls.forEach((w,i)=>lines.push([r.levelName,r.name,i+1,w.length,w.height,w.gross,w.gross-w.net,w.net]))
  const field=s=>typeof s==='number'?value(Number(s.toFixed(5))):'"'+String(s??'').replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"'
  const csv=lines.map(row=>row.map(field).join(';')).join('\r\n')
  save(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}),'ARTECNA-ambienti-'+(view==='before'?'stato-di-fatto':'progetto')+'.csv')
}

function prezzo(input){
  const raw=input.value.trim()
  if(raw==='')return null
  return /^\d{1,7}([.,]\d{1,2})?$/.test(raw)?Number(raw.replace(',','.')):NaN
}

export function apriAmbienti(scene,{view='after',onApply}){
  let mode=view==='before'?'before':'after',rooms=riconosciAmbienti(scene,mode)
  let current=Math.max(0,rooms.findIndex(r=>r.storey===scene.meta?.activeStorey))
  let draft=scene,edited=false
  const dialog=document.createElement('dialog')
  dialog.className='q3dialog q3-rooms'
  dialog.setAttribute('aria-labelledby','ambTitolo')
  dialog.innerHTML='<header><div><h2 id="ambTitolo">Ambienti</h2><p>'+esc(scene.name)+'</p></div>'+
    '<button type="button" class="q3close" aria-label="Chiudi">×</button></header>'+
    '<div class="q3-room-body"><aside><label>Fase<select id="ambVista">'+option('after','Progetto',mode==='after')+
    option('before','Stato di fatto',mode==='before')+'</select></label><div id="ambElenco"></div></aside>'+
    '<section id="ambScheda"></section></div><footer><div class="q3warn" role="alert"></div>'+
    '<button type="button" class="plain" id="ambScarica">Esporta CSV</button>'+
    '<button type="button" class="primary" id="ambApplica">Applica modifiche</button></footer>'
  const el=k=>dialog.querySelector(k)
  const warn=message=>{el('.q3warn').textContent=message}
  function importi(){
    const r=rooms[current]
    let total=0,missing=0
    r.rows.forEach((j,i)=>{
      const p=prezzo(el('[data-price="'+i+'"]'))
      const amount=p===null||!Number.isFinite(p)?null:Math.round((p*j.quantity+Number.EPSILON)*100)/100
      el('[data-amount="'+i+'"]').textContent=amount===null?'—':euro(amount)
      if(amount===null)missing++
      else total+=amount
    })
    el('.q3-room-total').textContent=(missing?missing+' da prezzare · Parziale ':'Totale ambiente ')+euro(total)
    el('#ambTotale').textContent=euro(rooms.reduce((s,x)=>x===r?s:s+x.total,total))
  }
  function mostra(){
    const r=rooms[current]
    el('#ambVista').value=mode
    el('#ambScarica').disabled=!r
    if(!r){
      el('#ambElenco').textContent=''
      el('#ambScheda').innerHTML='<h3>Nessun ambiente chiuso</h3><p>Usa Muro o Trasforma in muro. Unisci i lati alla stessa quota e accendi il piano e le categorie interessate. Porta e Finestra possono restare inserite nel muro.</p>'
      return
    }
    const names=rooms.map((x,i)=>option(i,(i+1)+' · '+x.levelName+' · '+x.name+(x.z?' · '+lengthText(x.z):''),current===i)).join('')
    const tot=rooms.reduce((s,x)=>s+x.floor,0)
    el('#ambElenco').innerHTML='<label>Ambiente<select id="ambLocale">'+names+'</select></label>'+
      pianta(rooms,current)+'<p>Seleziona un ambiente sulla pianta o nell’elenco. I numeri nei cerchi indicano le pareti.</p>'+
      '<strong>'+rooms.length+' '+(rooms.length===1?'ambiente':'ambienti')+' · '+areaText(tot)+'</strong>'+
      '<p>Importi inseriti su tutti i piani accesi<br><strong id="ambTotale"></strong></p>'+
      '<p>Premi Applica modifiche e salva il modello per conservare nomi e prezzi.</p>'
    el('#ambScheda').innerHTML=scheda(r)
    importi()
    el('#ambLocale').onchange=e=>azione(()=>{current=Number(e.target.value);mostra()})
    el('#ambRefresh').onclick=()=>azione(mostra)
  }
  function leggi(){
    if(!edited||!rooms[current])return
    const r=rooms[current],name=el('#ambNome').value.trim(),raw=el('#ambAltezza').value.trim()
    const height=raw?parseLength(raw):null
    if(!name)throw Error('Indica il nome dell’ambiente.')
    if(raw&&(!Number.isFinite(height)||height<.1||height>20))throw Error('Indica un’altezza da 10 cm a 20 m o lascia vuoto per il calcolo automatico.')
    const work=r.rows.map((j,i)=>{
      const price=prezzo(el('[data-price="'+i+'"]'))
      if(Number.isNaN(price))throw Error('Indica un prezzo da 0 a 9.999.999,99 con al massimo due decimali, oppure lascia il campo vuoto.')
      const finish=el('[data-finish="'+i+'"]').value.trim()
      return {key:j.key,price,finish:finish===j.standard?'':finish}
    }).filter(j=>j.finish||j.price!==null)
    const next=aggiornaAmbienti(draft,[{key:r.key,name,height,work}])
    rooms=riconosciAmbienti(next,mode)
    draft=next
    edited=false
  }
  function azione(fn){
    warn('')
    try{leggi();fn()}catch(e){
      el('#ambVista').value=mode
      if(el('#ambLocale'))el('#ambLocale').value=current
      warn(e.message)
    }
  }
  el('#ambScheda').oninput=e=>{
    edited=true
    warn('')
    if(e.target.matches('[data-price]'))importi()
    if(e.target.id==='ambAltezza')warn('Premi Ricalcola per aggiornare le misure e gli importi.')
  }
  el('#ambElenco').onclick=e=>{
    const p=e.target.closest('[data-room]')
    if(p)azione(()=>{current=Number(p.dataset.room);mostra()})
  }
  el('#ambVista').onchange=e=>azione(()=>{
    const next=e.target.value
    rooms=riconosciAmbienti(draft,next)
    mode=next
    current=Math.max(0,rooms.findIndex(r=>r.storey===scene.meta?.activeStorey))
    mostra()
  })
  el('.q3close').onclick=()=>{if(dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close()}
  dialog.oncancel=e=>{
    if((edited||draft!==scene)&&!window.confirm('Chiudere senza applicare le modifiche agli ambienti?'))e.preventDefault()
  }
  el('#ambScarica').onclick=()=>azione(()=>{scarica(rooms,mode);mostra()})
  el('#ambApplica').onclick=()=>azione(()=>{
    if(draft!==scene&&onApply(draft)===false)throw Error('Non è stato possibile aggiornare gli ambienti. Verifica il modello.')
    dialog.close()
    if(draft!==scene)toast('Ambienti aggiornati. Salva il modello per conservarli.')
  })
  dialog.onclose=()=>dialog.remove()
  mostra()
  document.body.append(dialog)
  dialog.showModal()
  return dialog
}
