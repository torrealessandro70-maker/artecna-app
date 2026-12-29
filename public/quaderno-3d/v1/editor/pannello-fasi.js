import {compute} from './computo.js'
import {fasi,viste} from './fasi.js'
import {finestraLivelli} from './finestra-livelli.js'
import {activeStorey} from './livelli.js'
import {glyph} from './panel.js'
import {lengthText} from '../units.js'

const columns=[['before','Prima'],['demo','Demol.'],['new','Nuovo'],['after','Dopo']]
const rows=[
  ['length','Muri in asse','m'],['net','Netto in asse','m²'],['volume','Muratura','m³'],
  ['finishes','Finiture pareti','m²'],['jambs','Spallette','m²'],['heads','Intradossi architravi','m²'],
  ['sills','Davanzali','m²'],['gross','Lordo in asse','m²'],['openings','Vani','m²'],['doors','Porte','cad'],
  ['windows','Finestre','cad'],['floors','Pavimenti','m²'],['paths','Percorsi','m'],
  ['faces','Superfici','m²'],['solids','Solidi','m³'],['objects','Oggetti','cad']
]
const number=new Intl.NumberFormat('it-IT',{maximumFractionDigits:4})

function quantities(scene){
  const data=columns.map(([phaseView])=>compute(scene,{},{phaseView}).stats)
  const visible=rows.filter(([key])=>data.some(d=>d[key]>0))
  if(!visible.length)return '<p>Disegna sul piano attivo per vedere le quantità.</p>'
  const heads=columns.map(([key,label])=>
    `<th scope="col" data-phase="${key}" title="${viste[key]}" aria-label="${viste[key]}">${label}</th>`).join('')
  const body=visible.map(([key,label,unit])=>{
    const cells=data.map(d=>`<td>${d[key]?number.format(d[key]):'–'}</td>`).join('')
    return `<tr data-phase-stat="${key}"><th scope="row">${label} <small>${unit}</small></th>${cells}</tr>`
  }).join('')
  return `<table aria-label="Quantità per fase"><thead><tr><th scope="col">Voce</th>${heads}</tr></thead><tbody>${body}</tbody></table>`
}

// In verticale il modello occupa la metà inferiore dello schermo.
// Lascia liberi il muro da selezionare e il campo delle distanze da A.
function posizioneFasi(width,height){
  if(width<=800&&height>=width){
    const w=Math.min(400,width-12)
    const top=document.querySelector('#cadCanvas')?.getBoundingClientRect().top||0
    return {x:(width-w)/2,y:6,w,h:Math.max(320,Math.min(400,top-12))}
  }
  if(width<=1024){
    const w=Math.max(295,Math.round(width*.35))
    return {x:width-w-6,y:6,w,h:Math.min(480,height-12)}
  }
}

export function apriFasi(options){
  const dialog=document.createElement('dialog')
  dialog.id='cadPhases'
  dialog.setAttribute('aria-labelledby','phaseTitle')
  dialog.innerHTML=`
    <header tabindex="0" title="Trascina per spostare o usa le frecce" aria-label="Sposta Fasi con le frecce">
      <h2 id="phaseTitle">${glyph('Layers2',22)}Fasi di lavoro</h2><i></i>
      <button id="phaseClose" aria-label="Chiudi" title="Chiudi">${glyph('X',19)}</button>
    </header>
    <section id="phasePicking" hidden>
      <h3 aria-live="polite"></h3>
      <p>Per ogni punto, clicca sul muro o digita la distanza. Entrambe le distanze si misurano da A.</p>
      <div><strong id="phaseReading"></strong><button id="phaseCancel">Annulla</button></div>
    </section>
    <div id="phasePanel">
      <div class="phaseChoices">
        <label>Vista
          <select id="phaseView">${Object.entries(viste).map(([v,label])=>`<option value="${v}">${label}</option>`).join('')}</select>
        </label>
        <label>Disegna come
          <select id="phaseMode">
            <option value="existing">${fasi.existing}</option>
            <option value="new">${fasi.new}</option>
          </select>
        </label>
      </div>
      <section>
        <h3 id="phaseSelection" aria-live="polite"></h3>
        <div class="phaseActions" role="group" aria-label="Assegna fase alla selezione">
          <button data-phase-assign="existing" disabled>${fasi.existing}</button>
          <button data-phase-assign="demo" title="In Confronto le demolizioni sono gialle" disabled>${fasi.demo}</button>
          <button data-phase-assign="new" title="In Confronto le nuove costruzioni sono rosse" disabled>${fasi.new}</button>
        </div>
        <button id="phasePartial" disabled>${glyph('BrickWall',18)}Demolisci un tratto tra due punti</button>
        <p id="phaseHint">Per un tratto, seleziona un solo muro esistente.</p>
        <p>Porte e finestre seguono la fase del muro.</p>
      </section>
      <section>
        <h3>Quantità · <span id="phaseStorey"></span></h3>
        <div id="phaseMetrics"></div>
        <p>Prima include le parti da demolire. Dopo include le nuove costruzioni. Il calcolo considera solo le categorie visibili.</p>
      </section>
    </div>
    <footer>
      <button id="phaseJump" aria-controls="phasePanel">${glyph('ChevronDown',16)}<span>Quantità</span></button>
      <button id="phaseBill" aria-label="Apri computo completo">${glyph('Calculator',18)}<span>Apri computo completo</span><span>Computo</span></button>
    </footer>
    <span id="phaseResize" tabindex="0" title="Trascina per ridimensionare o usa le frecce" aria-label="Ridimensiona Fasi con le frecce"></span>`

  const q=selector=>dialog.querySelector(selector)
  const view=q('#phaseView'),mode=q('#phaseMode'),partial=q('#phasePartial')
  const panel=q('#phasePanel'),jump=q('#phaseJump')
  const assign=dialog.querySelectorAll('[data-phase-assign]')
  let previous,picking=false
  view.onchange=()=>options.setView(view.value)
  mode.onchange=()=>options.setMode(mode.value)
  for(const button of assign)button.onclick=()=>options.assign(button.dataset.phaseAssign)
  partial.onclick=()=>options.startPartial()
  q('#phaseCancel').onclick=()=>options.cancelPartial()
  q('#phaseBill').onclick=()=>options.bill()
  jump.onclick=()=>{
    const section=q('#phaseMetrics').parentElement
    panel.scrollTop=panel.scrollTop>1?0:section.offsetTop-panel.offsetTop
  }
  panel.onscroll=()=>{
    const back=panel.scrollTop>1
    if(back===jump.classList.contains('phaseBack'))return
    jump.classList.toggle('phaseBack',back)
    jump.querySelector('span').textContent=back?'Selezione':'Quantità'
  }
  q('#phaseClose').onclick=()=>dialog.close()
  dialog.onkeydown=e=>{
    if(e.key==='Escape'){
      e.preventDefault()
      e.stopPropagation()
      if(picking)options.cancelPartial()
      else dialog.close()
    }else if(e.target.matches('select')||['Enter',' ','Delete','Backspace'].includes(e.key))e.stopPropagation()
  }
  dialog.onclose=()=>{
    dialog.remove()
    options.closed(dialog)
    if(picking)options.cancelPartial()
  }

  dialog.refresh=state=>{
    const {scene,ids,partial:cut}=state
    const entering=!!cut&&!picking
    picking=!!cut
    dialog.classList.toggle('isPicking',picking)
    q('#phasePicking').hidden=!picking
    q('#phasePanel').hidden=q('footer').hidden=q('#phaseResize').hidden=picking
    if(cut){
      const step=cut.step===1?'Primo':'Secondo'
      const heading=step+' punto · muro di '+lengthText(cut.length)
      const title=q('#phasePicking h3')
      if(title.textContent!==heading)title.textContent=heading
      const at=Number.isFinite(cut.at)?'Da A '+lengthText(cut.at):''
      const first=Number.isFinite(cut.from)?'Primo punto a '+lengthText(cut.from)+' da A':''
      const span=first&&at?' · Tratto '+lengthText(Math.abs(cut.at-cut.from)):''
      q('#phaseReading').textContent=at?at+span:first
      if(entering&&window.innerWidth<=800)document.querySelector('#cadValue')?.scrollIntoView({block:'nearest'})
      return
    }

    view.value=state.view
    dialog.classList.toggle('isComparing',state.view==='compare')
    mode.value=state.mode
    const selected=new Set(ids)
    const items=scene.items.filter(i=>selected.has(i.id))
    const n=items.length
    const label=n===1?'Assegna a 1 elemento':n?'Assegna a '+n+' elementi':'Seleziona gli elementi sul disegno'
    if(q('#phaseSelection').textContent!==label)q('#phaseSelection').textContent=label
    for(const button of assign){
      button.disabled=!n
      button.setAttribute('aria-pressed',!!n&&items.every(i=>(i.phase||'existing')===button.dataset.phaseAssign))
    }
    partial.disabled=n!==1||items[0].kind!=='wall'||!!items[0].phase
    q('#phaseHint').hidden=!partial.disabled

    // Il filtro dei livelli può creare un nuovo array anche quando cambiano
    // soltanto la selezione o la vista. Le modifiche sostituiscono gli oggetti.
    q('#phaseStorey').textContent=activeStorey(scene)?.name||'Piano attivo'
    if(previous&&previous.meta?.groups===scene.meta?.groups&&previous.meta?.measureRules===scene.meta?.measureRules&&previous.items.length===scene.items.length&&
       previous.items.every((item,i)=>item===scene.items[i]))return
    q('#phaseMetrics').innerHTML=quantities(scene)
    previous=scene
  }
  document.body.append(dialog)
  dialog.show()
  finestraLivelli(dialog,'#phaseResize',posizioneFasi)
  return dialog
}
