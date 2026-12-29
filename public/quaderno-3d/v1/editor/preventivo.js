import {esc,save,toast} from '../ui.js'
import {fontiQuantita,lavorazioni,unitaMateriali} from './preventivo-dati.js'
import {basiPreventivo,aggiungiVoci,analisiPreventivo,confrontoPreventivo,applicaPreventivo,voceDaListino} from './preventivo-misure.js'
import {misura,euro,totale,testoPreventivo,csvPreventivo,stampaPreventivo} from './preventivo-export.js'

const options=(data,value)=>Object.entries(data).map(([k,v])=>'<option value="'+esc(k)+'"'+(k===value?' selected':'')+'>'+esc(v)+'</option>').join('')
const value=n=>n===null?'':String(n).replace('.',',')
const numero=(s,d=4)=>{
  if(!s.trim())return 0
  if(!new RegExp('^(?:[0-9]+|[0-9]*[.,][0-9]{1,'+d+'})$').test(s.trim()))
    throw Error('Usa un valore positivo con al massimo '+d+' decimali, senza separatori delle migliaia.')
  return Number(s.trim().replace(',','.'))
}
const sum=data=>euro(data.total)+(data.unpriced?' · '+data.unpriced+' da prezzare':'')

function lista(d,i){
  return d.rows.map((r,j)=>'<button type="button" class="q5-line" data-id="'+j+'" aria-pressed="'+(j===i)+
    '"><span>'+(j+1)+'. '+esc(r.description)+'<small>'+esc(r.source+' '+r.code)+'</small></span><span>'+
    misura(r.quantity)+' '+r.unit+'<small>'+euro(r.price)+'</small></span><b>'+(r.amount===null?'—':euro(r.amount))+'</b></button>').join('')
}

function distinta(d){
  return '<h3>Distinta materiali e manodopera</h3>'+
    (d.materials.length?d.materials.map(m=>'<div class="q5-material"><span>'+esc(m.name)+'</span><span>'+
      misura(m.quantity)+' '+m.unit+'</span><strong>'+euro(m.amount)+'</strong></div>').join(''):
      '<p>Seleziona una voce e indica il consumo di materiale per unità.</p>')+
    '<p>Materiali '+euro(d.supplies)+' · Manodopera '+misura(d.hours)+' h · '+euro(d.labor)+'</p>'+
    '<strong>Costi inseriti '+euro(d.expenses)+'</strong>'+
    (d.balance===null?'':'<p>Differenza tra ricavi e costi inseriti '+euro(d.balance)+'</p>')+
    '<p>I costi includono solo i dati compilati e restano nella distinta interna.</p>'
}

function scheda(row,index,search){
  const searchTerm=row.task==='base'?(row.description.match(/pavimento|pavimentazione|pareti|soffitto|battiscopa|muratura|spallette|porta|finestra/i)?.[0]||
    row.description.split(' · ').filter(t=>!t.startsWith('#')).at(-1)||''):lavorazioni[row.task]
  const field=(k,title,mode='decimal')=>'<label>'+title+'<input data-field="'+k+'" inputmode="'+mode+
    '" value="'+esc(mode==='text'?row[k]:value(row[k]))+'"'+(k==='price'?' id="q5Price" placeholder="Da prezzare"':'')+'></label>'
  return '<div class="spread"><h3>Voce '+(index+1)+' · '+misura(row.quantity)+' '+row.unit+'</h3>'+
    '<button type="button" class="plain" id="q5Remove">Rimuovi</button></div>'+
    '<label>Descrizione<textarea rows="2" maxlength="650" data-field="description">'+esc(row.description)+'</textarea></label>'+
    '<div class="q5-pair">'+field('price','Prezzo € / '+row.unit)+'<p id="q5Ref">'+esc(row.source+' '+row.code)+'</p></div>'+
    (search?'<details><summary>Listino ARTECNA e prezzario Sicilia</summary>'+
      '<label>Fonte<select id="q5Source"><option>ARTECNA</option><option>SIC24</option></select></label>'+
      '<label id="q5Plus" hidden><input type="checkbox"> Applica +25% al prezzo SIC24</label>'+
      '<div class="q5-search"><input type="search" aria-label="Codice o descrizione" id="q5Query" maxlength="180" value="'+
      esc(searchTerm.slice(0,90))+'">'+
      '<button class="soft" type="button" id="q5Find">Cerca</button></div><div id="q5Matches" role="status"></div></details>':
      '<p>Per cercare nel listino ARTECNA e nel prezzario SIC24 apri il 3D dal sopralluogo. Puoi indicare il prezzo a mano.</p>')+
    '<details><summary>Materiali, sfrido e manodopera</summary>'+field('material','Materiale da ordinare','text')+
    '<div class="q5-pair"><label>UM materiale<select data-field="mu">'+options(Object.fromEntries(unitaMateriali.map(u=>[u,u])),row.mu)+'</select></label>'+
    field('usage','Consumo per '+row.unit)+field('waste','Sfrido %')+field('cost','Costo per UM (€)')+
    field('hours','Ore per '+row.unit)+field('rate','Costo orario (€)')+'</div>'+
    '<p>Lo sfrido incide sul materiale da acquistare. La quantità del cliente resta quella misurata.</p></details>'
}

export function apriPreventivo(scene,{view='after',onApply,cercaPrezzi,trasferisci}){
  const previous=scene.meta?.estimate
  let scope=previous?.scope||'ambienti:'+(view==='before'?'before':'after')
  let bases=basiPreventivo(scene,scope)
  if(!previous&&!bases.length){
    scope='computo:'+(view==='before'?'before':scene.items.some(i=>i.phase)?'work':'after')
    bases=basiPreventivo(scene,scope)
  }
  let estimate=previous?structuredClone(previous):{scope,type:'preventivo',rows:[]}
  const before=analisiPreventivo(estimate)
  let diff=confrontoPreventivo(estimate,bases),index=estimate.rows.length?0:-1
  let changed=false,reviewed='',pending=false
  const d=document.createElement('dialog')
  d.className='q3dialog q5-estimate'
  d.setAttribute('aria-labelledby','q5Title')
  d.innerHTML='<header><div><h2 id="q5Title">Lavorazioni e preventivo</h2><p>'+esc(scene.name)+'</p></div>'+
    '<button type="button" class="q3close" aria-label="Chiudi">×</button></header>'+
    '<div class="q5-body"><aside><label>Quantità dal modello<select id="q5Scope">'+options(fontiQuantita,scope)+
    '</select></label><p>Scegli una sola fonte per evitare di contare le stesse superfici due volte.</p>'+
    '<div id="q5Changes"></div><div id="q5Edit"><label>Lavorazione<select id="q5Task">'+options(lavorazioni,'base')+
    '</select></label><label>Misura<select id="q5Base"></select></label>'+
    '<div class="q5-pair"><button type="button" class="primary" id="q5Add">Aggiungi</button>'+
    '<button type="button" class="soft" id="q5All">Tutte le misure</button></div><section id="q5Form"></section></div></aside>'+
    '<section class="q5-costs"><div class="q5-pair"><label>Destinazione<select id="q5Type">'+
    options({preventivo:'Preventivo',variante:'Variante di cantiere'},estimate.type)+'</select></label>'+
    '<div id="q5Total" aria-live="polite"></div></div><div id="q5List"></div>'+
    '<div id="q5Materials"></div><p id="q5Info"></p></section></div>'+
    '<footer><div class="q3warn" role="alert"></div><div class="q5-actions">'+
    '<button type="button" class="plain" id="q5Print">Stampa</button><button type="button" class="plain" id="q5Csv">CSV</button>'+
    '<button type="button" class="plain" id="q5Stock">Distinta CSV</button><button type="button" class="plain" id="q5Copy">Copia testo</button>'+
    (trasferisci?'<button type="button" class="soft" id="q5Send">Invia agli appunti</button>':'')+
    '<button type="button" id="q5Apply" class="primary">Applica al modello</button></div></footer>'
  const el=k=>d.querySelector(k),warn=message=>{el('.q3warn').textContent=message}
  function info(){
    el('#q5Info').textContent=!trasferisci?'Copia il testo nelle note del preventivo o della variante.':
      estimate.type==='preventivo'?'Con la tua conferma il testo si aggiunge agli appunti del sopralluogo.':
      'Dopo l’invio, nella variante in bozza del cantiere, apri Modifica appunti → Importa da 3D nella stessa scheda e conferma.'
  }
  function showBases(){
    const t=el('#q5Task').value
    const list=bases.map((b,i)=>[i,misura(b.quantity)+' '+b.unit+' · '+b.description])
      .filter(([i])=>t==='base'||bases[i].tasks.includes(t))
    el('#q5Base').innerHTML=list.length?options(Object.fromEntries(list)):'<option>Nessuna misura compatibile</option>'
    el('#q5Add').disabled=el('#q5All').disabled=!list.length
    el('#q5All').textContent='Tutte le misure ('+list.length+')'
  }
  function summary(){
    const data=analisiPreventivo(estimate)
    el('#q5Total').innerHTML='<small>'+totale(data)+'</small><strong>'+sum(data)+'</strong>'
    el('#q5List').innerHTML=lista(data,index)||'<p>Scegli una lavorazione e premi Aggiungi. Puoi aggiungere tutte le misure compatibili in un solo passaggio.</p>'
    el('#q5Materials').innerHTML=distinta(data)
    for(const b of d.querySelectorAll('.q5-actions button'))b.disabled=!!diff.changes.length||(!data.rows.length&&(b.id!=='q5Apply'||!previous))
  }
  function refresh(){
    warn('')
    showBases()
    info()
    el('#q5Edit').hidden=!!diff.changes.length
    el('#q5List').inert=!!diff.changes.length
    el('#q5Changes').innerHTML=''
    if(diff.changes.length){
      const next=analisiPreventivo(diff.next)
      el('#q5Changes').innerHTML='<h3>Il modello è cambiato</h3><p>Confronta le quantità prima di aggiornare gli importi.</p>'+
        diff.changes.map(({old,next})=>'<p>'+esc(old.description)+'<br><b>'+misura(old.quantity)+' → '+
          (next?misura(next.quantity)+' '+next.unit:'Voce da togliere')+'</b></p>').join('')+
        '<strong>'+sum(before)+' → '+sum(next)+'</strong><p>Le nuove lavorazioni vanno scelte dall’elenco.</p>'+
        '<button type="button" id="q5Update" class="primary">Aggiorna la bozza</button>'
      el('#q5Update').onclick=()=>{
        if(!window.confirm('Aggiornare le quantità della bozza, rimuovendo le misure non più presenti?\n'+sum(before)+' → '+sum(next)))return
        estimate=diff.next
        changed=true
        index=estimate.rows.length?0:-1
        diff={changes:[]}
        refresh()
      }
    }
    const row=estimate.rows[index]
    el('#q5Form').innerHTML=row?scheda(row,index,cercaPrezzi):''
    if(row){
      el('#q5Remove').onclick=()=>{
        estimate.rows.splice(index,1)
        changed=true
        index=Math.min(index,estimate.rows.length-1)
        refresh()
      }
      if(cercaPrezzi)listino(row)
    }
    summary()
  }
  function listino(row){
    const find=el('#q5Find'),source=el('#q5Source'),plus=el('#q5Plus'),matches=el('#q5Matches')
    let request=0
    source.onchange=()=>{
      plus.hidden=source.value!=='SIC24'
      matches.textContent=''
      request++
    }
    find.onclick=async()=>{
      const text=el('#q5Query').value.trim(),origin=source.value,token=++request
      if(!text)return warn('Indica un codice o una descrizione.')
      matches.textContent='Ricerca in corso…'
      try{
        const items=await cercaPrezzi(text,origin)
        if(token!==request||!matches.isConnected)return
        matches.textContent=items.length?'':'Nessuna voce trovata.'
        for(const entry of items.slice(0,40)){
          const b=document.createElement('button')
          b.type='button'
          b.textContent=[entry.codice,entry.descrizione,entry.prezzo_unitario+' € / '+entry.unita_misura].filter(Boolean).join(' · ')
          b.onclick=()=>{
            try{
              const next=voceDaListino(row,entry,origin,plus.querySelector('input').checked)
              el('#q5Price').value=value(next.price)
              Object.assign(row,next)
              changed=true
              el('#q5Ref').textContent=row.source+' '+row.code
              warn('')
              summary()
            }catch(e){warn(e.message)}
          }
          matches.append(b)
        }
      }catch(e){matches.textContent=e.message||'Ricerca non disponibile.'}
    }
    el('#q5Query').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();find.click()}}
  }
  function read(){
    if(index<0||diff.changes.length)return
    const row=estimate.rows[index],next={...row}
    for(const input of d.querySelectorAll('[data-field]')){
      const k=input.dataset.field,s=input.value.trim()
      if(k==='price')next.price=s===''?null:numero(s,2)
      else if(k==='description'||k==='material'||k==='mu')next[k]=s
      else next[k]=numero(s)
    }
    const rows=[...estimate.rows]
    rows[index]=next
    analisiPreventivo({...estimate,rows})
    Object.assign(row,next)
    warn('')
  }
  function run(fn){
    if(pending)return
    try{read();fn()}catch(e){warn(e.message)}
  }
  el('#q5Form').oninput=e=>{
    if(!e.target.dataset.field)return
    changed=true
    if(e.target.dataset.field==='price'){
      Object.assign(estimate.rows[index],{source:'Manuale',code:''})
      el('#q5Ref').textContent='Manuale'
    }
    run(summary)
  }
  el('#q5List').onclick=e=>{
    const row=e.target.closest('[data-id]')
    if(row)run(()=>{
      index=Number(row.dataset.id)
      refresh()
      el('#q5Form').scrollIntoView({block:'nearest'})
    })
  }
  el('#q5Type').onchange=e=>{estimate.type=e.target.value;changed=true;info()}
  el('#q5Scope').onchange=e=>{
    const requested=e.target.value
    e.target.value=scope
    run(()=>{
      if(estimate.rows.length&&!window.confirm('Cambiare fonte azzera le voci di questa bozza. Il modello salvato resta invariato fino alla conferma. Continuare?'))return
      bases=basiPreventivo(scene,requested)
      scope=requested
      e.target.value=scope
      estimate={...estimate,scope,rows:[]}
      index=-1
      changed=true
      diff={changes:[]}
      refresh()
    })
  }
  el('#q5Task').onchange=showBases
  function add(all){
    run(()=>{
      const old=estimate.rows.length
      estimate=aggiungiVoci(estimate,all?bases:[bases[Number(el('#q5Base').value)]],el('#q5Task').value)
      index=old
      changed=true
      refresh()
      el('#q5Price').focus()
    })
  }
  el('#q5Add').onclick=()=>add(false)
  el('#q5All').onclick=()=>add(true)
  function output(fn){
    run(()=>{
      if(diff.changes.length)throw Error('Confronta prima le modifiche.')
      const data=analisiPreventivo(estimate),signature=JSON.stringify(estimate)
      if(previous&&signature!==reviewed&&signature!==JSON.stringify(previous)){
        if(!window.confirm('Confermi la variazione della bozza economica?\nPrima '+sum(before)+'\nAdesso '+sum(data)+'\nLe lavorazioni salvate in azienda restano invariate.'))return
        reviewed=signature
      }
      fn(data)
    })
  }
  el('#q5Print').onclick=()=>output(data=>stampaPreventivo(scene.name,data))
  for(const [id,stock] of [['#q5Csv',false],['#q5Stock',true]])el(id).onclick=()=>output(data=>{
    save(new Blob([csvPreventivo(data,stock)],{type:'text/csv;charset=utf-8'}),'ARTECNA-'+(stock?'distinta-interna':data.type)+'.csv')
  })
  el('#q5Copy').onclick=()=>output(data=>{
    const text=testoPreventivo(scene.name,data)
    function fallback(){
      const a=document.createElement('textarea')
      a.value=text
      a.setAttribute('aria-label','Testo da copiare')
      el('#q5Info').replaceChildren('Seleziona e copia il testo.',a)
      a.focus()
      a.select()
    }
    if(!navigator.clipboard)return fallback()
    navigator.clipboard.writeText(text).then(()=>{el('#q5Info').textContent='Testo copiato.'},fallback)
  })
  if(trasferisci)el('#q5Send').onclick=()=>output(data=>{
    pending=true
    el('#q5Send').disabled=true
    el('.q5-body').inert=true
    Promise.resolve().then(()=>trasferisci(data.type,testoPreventivo(scene.name,data))).then(result=>{
      if(result===false)throw Error('Trasferimento non completato.')
      el('#q5Info').textContent=data.type==='variante'?'Testo pronto. Nella variante del cantiere apri Modifica appunti → Importa da 3D e conferma nella stessa scheda.':'Testo trasmesso agli appunti del sopralluogo.'
    }).catch(e=>warn(e.message||'Trasferimento non riuscito.')).finally(()=>{
      pending=false
      el('#q5Send').disabled=false
      el('.q5-body').inert=false
    })
  })
  el('#q5Apply').onclick=()=>output(()=>{
    if(onApply(applicaPreventivo(scene,estimate))===false)throw Error('Controlla i dati del modello.')
    d.close()
    toast('Bozza applicata. Salva il modello per conservarla.')
  })
  d.oncancel=e=>{
    if(pending||changed&&!window.confirm('Chiudere senza applicare le modifiche economiche al modello?'))e.preventDefault()
  }
  el('.q3close').onclick=()=>{if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close()}
  d.onclose=()=>d.remove()
  refresh()
  document.body.append(d)
  d.showModal()
  return d
}
