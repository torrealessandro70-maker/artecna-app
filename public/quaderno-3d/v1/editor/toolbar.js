import {glyph,paletteMenu} from './panel.js'
import {esc,toast} from '../ui.js'

const preference='artecna.quaderno3d.barra.v2'
const previous='artecna.quaderno3d.barra.v1'
const code=b=>b.dataset.tool?'tool:'+b.dataset.tool:'action:'+b.dataset.act
const commands=el=>Array.from(el.querySelectorAll('button[data-act],button[data-tool]'))

// Si memorizzano solo le chiavi. Le icone, i testi e le azioni vengono
// sempre dai comandi disponibili nella versione corrente del Quaderno.
export function readOrder(data,allowed,defaults){
  try{
    const list=JSON.parse(data)
    if(Array.isArray(list)){
      const valid=[...new Set(list.filter(k=>allowed.has(k)))]
      if(valid.length||!list.length)return valid
    }
  }catch{ /* Preferenza mancante o danneggiata. */ }
  return defaults.slice()
}
export function moveTool(order,id,destination){
  const next=order.slice(),i=next.indexOf(id)
  if(i>=0&&Number.isInteger(destination)&&destination>=0&&destination<order.length){
    next.splice(i,1)
    next.splice(destination,0,id)
  }
  return next
}
// Solo la barra della versione precedente riceve il nuovo pulsante.
// La prima personalizzazione successiva conserva anche l'eventuale rimozione.
export function toolbarOrder(storage,allowed,defaults){
  try{
    const data=storage.getItem(preference)
    if(data!==null)return readOrder(data,allowed,defaults)
    const old=readOrder(storage.getItem(previous),allowed,defaults)
    const key='action:transparency',index=defaults.indexOf(key)
    if(index>=0&&!old.includes(key))old.splice(index,0,key)
    return old
  }catch{return defaults.slice()}
}

export function setupToolbar(rail,sync){
  const template=document.createElement('template')
  template.innerHTML=paletteMenu()
  const available=new Map(commands(template.content).map(b=>[code(b),b]))
  const palette=rail.querySelector('[data-act=palette]')
  const defaults=commands(rail).map(code).filter(k=>available.has(k))
  let order=defaults.slice()
  try{order=toolbarOrder(globalThis.localStorage,available,defaults)}catch{ /* Solo sessione. */ }
  const name=k=>available.get(k).textContent.trim()
  const icon=k=>available.get(k).querySelector('svg').outerHTML
  function display(){
    rail.replaceChildren(...order.map(k=>{
      const b=available.get(k).cloneNode(true)
      b.draggable=true
      return b
    }),palette)
    rail.classList.toggle('manyTools',order.length>18)
    rail.classList.toggle('fullRail',order.length===18)
    rail.classList.toggle('compactRail',order.length>=16&&order.length<=18)
    rail.classList.toggle('fewTools',order.length<9)
  }
  display()
  function apply(next){
    order=next.slice()
    try{globalThis.localStorage.setItem(preference,JSON.stringify(order))}
    catch{toast('Barra aggiornata per questa sessione. Il browser blocca le preferenze.')}
    display();sync()
  }
  // Anche la barra in uso si può riordinare col mouse.
  let moving
  const clear=()=>rail.querySelectorAll('.dropHere').forEach(b=>b.classList.remove('dropHere'))
  rail.ondragstart=e=>{
    const b=e.target.closest('button')
    if(!b||b===palette){e.preventDefault();return}
    moving=code(b)
    e.dataTransfer.effectAllowed='move'
    e.dataTransfer.setData('text/plain',name(moving))
  }
  rail.ondragover=e=>{
    if(!moving)return
    e.preventDefault();clear()
    e.target.closest('button')?.classList.add('dropHere')
  }
  rail.ondragend=()=>{clear();moving=null}
  rail.ondrop=e=>{
    if(!moving)return
    e.preventDefault()
    const b=e.target.closest('button'),i=!b||b===palette?order.length-1:order.indexOf(code(b))
    const next=moveTool(order,moving,i)
    clear();moving=null;apply(next)
  }

  return function customize(){
    const dlg=document.createElement('dialog')
    dlg.id='cadCustomize'
    dlg.setAttribute('aria-labelledby','toolsTitle')
    dlg.innerHTML='<header><h2 id="toolsTitle">Personalizza barra</h2><button class="iconbtn" data-cancel aria-label="Chiudi">'+glyph('X')+'</button></header>'+
      '<div class="toolsBody"><section><h3>Comandi</h3><input type="search" placeholder="Cerca un comando" aria-label="Cerca un comando"><div class="toolPicker"></div></section>'+
      '<section><div class="spread"><h3>Barra a vista</h3><output aria-live="polite"></output></div><p>Trascina per riordinare o usa le frecce.</p><div class="toolOrder"></div></section></div>'+
      '<footer><button id="resetTools" class="soft">'+glyph('RotateCcw',16)+'Ripristina</button><button data-cancel class="plain">Annulla</button><button id="saveTools" class="primary">Salva barra</button></footer>'
    const get=s=>dlg.querySelector(s),picker=get('.toolPicker'),list=get('.toolOrder')
    let draft=order.slice(),drag=null,frame=0
    const row=k=>Array.from(list.children).find(b=>b.dataset.entry===k)
    picker.innerHTML=Array.from(available.keys(),k=>
      '<button data-pin="'+k+'">'+icon(k)+'<span>'+esc(name(k))+'</span><i></i></button>').join('')+
      '<p hidden>Nessun comando trovato.</p>'
    get('input').oninput=e=>{
      const search=e.target.value.toLocaleLowerCase('it-IT').trim()
      let found=false
      for(const b of picker.querySelectorAll('button')){
        b.hidden=!name(b.dataset.pin).toLocaleLowerCase('it-IT').includes(search)
        if(!b.hidden)found=true
      }
      get('.toolPicker p').hidden=found
    }
    function refresh(focus){
      const ids=new Set(draft)
      for(const b of picker.querySelectorAll('button')){
        const on=ids.has(b.dataset.pin)
        b.setAttribute('aria-pressed',String(on))
        b.title=(on?'Rimuovi ':'Aggiungi ')+name(b.dataset.pin)
        b.querySelector('i').innerHTML=glyph(on?'Check':'Plus',16)
      }
      get('output').textContent=draft.length+' di '+available.size
      list.innerHTML=draft.map((k,i)=>{
        const title=esc(name(k))
        const step=n=>'<button data-step="'+n+'" aria-label="Sposta '+title+(n<0?' indietro':' avanti')+'"'+(i+n<0||i+n>=draft.length?' disabled':'')+'>'+glyph('ChevronDown',17)+'</button>'
        return '<div data-entry="'+k+'"><span data-handle title="Trascina per spostare"><i aria-hidden="true">⠿</i>'+icon(k)+'<span>'+title+'</span></span>'+
          step(-1)+step(1)+'<button data-remove aria-label="Rimuovi '+title+'">'+glyph('X',16)+'</button></div>'
      }).join('')+'<p class="fixedTool">'+glyph('LayoutGrid',16)+'Tutti rimane disponibile</p>'
      if(focus)row(focus)?.scrollIntoView({block:'nearest'})
    }
    function clearDrag(){
      cancelAnimationFrame(frame);frame=0
      if(!drag)return
      drag.clone.remove();drag.el.classList.remove('reorder')
      drag=null
      list.querySelector('.dropHere')?.classList.remove('dropHere')
    }
    function update(){
      if(!drag)return
      const {y,clone,offset}=drag,rect=list.getBoundingClientRect()
      const top=Math.max(rect.top,Math.min(rect.bottom-clone.offsetHeight,y-offset))
      clone.style.top=top+'px'
      const entries=list.querySelectorAll('[data-entry]')
      let index=0
      for(let j=0;j<entries.length;j++)if(y>=entries[j].getBoundingClientRect().top)index=j
      if(index!==drag.target){
        list.querySelector('.dropHere')?.classList.remove('dropHere')
        entries[index].classList.add('dropHere')
        drag.target=index
      }
      cancelAnimationFrame(frame)
      const scroll=y<rect.top+16?-9:y>rect.bottom-16?9:0
      if(scroll){
        const prev=list.scrollTop
        list.scrollTop+=scroll
        if(list.scrollTop!==prev)frame=requestAnimationFrame(update)
      }
    }
    list.onpointerdown=e=>{
      if(!e.target.closest('[data-handle]')||e.button!==0||drag)return
      const el=e.target.closest('[data-entry]'),r=el.getBoundingClientRect(),clone=el.firstElementChild.cloneNode(true)
      clone.className='dragTool'
      clone.style.left=r.left+'px';clone.style.width=r.width+'px'
      dlg.append(clone)
      drag={id:e.pointerId,el,clone,offset:e.clientY-r.top,y:e.clientY,target:draft.indexOf(el.dataset.entry)}
      el.classList.add('reorder')
      list.setPointerCapture(e.pointerId);update()
    }
    list.onpointermove=e=>{if(drag?.id===e.pointerId){drag.y=e.clientY;update()}}
    list.onpointerup=e=>{
      if(drag?.id!==e.pointerId)return
      const k=drag.el.dataset.entry
      draft=moveTool(draft,k,drag.target);clearDrag();refresh(k)
    }
    list.onpointercancel=list.onlostpointercapture=clearDrag
    dlg.onclick=e=>{
      const b=e.target.closest('button')
      if(!b||b.disabled||drag)return
      if(b.hasAttribute('data-cancel'))return dlg.close()
      if(b.id==='saveTools'){apply(draft);dlg.close();return}
      if(b.id==='resetTools'){draft=defaults.slice();get('input').value='';get('input').dispatchEvent(new Event('input'));refresh();list.scrollTop=0;return}
      const k=b.dataset.pin||b.closest('[data-entry]')?.dataset.entry
      if(!k)return
      const pos=draft.indexOf(k)
      if(b.dataset.step){
        draft=moveTool(draft,k,pos+Number(b.dataset.step));refresh(k)
        row(k)?.querySelector('[data-step="'+b.dataset.step+'"]')?.focus({preventScroll:true})
      }else if(pos<0){draft.push(k);refresh(k)}
      else{draft.splice(pos,1);refresh()}
    }
    dlg.onclose=()=>{clearDrag();dlg.remove()}
    refresh();document.body.append(dlg);dlg.showModal()
  }
}
