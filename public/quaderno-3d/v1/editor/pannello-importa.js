import {unit,formatLength,lengthText,parseLength} from '../units.js'
import {readModel,maxBytes,layout,createExternal} from './oggetto-esterno.js'
import {maxCAD,isCAD} from './formati-cad.js'

const dimensions=[['w','Larghezza'],['d','Profondità'],['h','Altezza']]
export function dimensionFields(root,base,update){
  const query=s=>root.querySelector(s)
  const fields=[]
  let sizes=base.sizes.slice(),z=base.z??0
  root.innerHTML=dimensions.map(([key,title],i)=>'<label>'+title+' ('+unit()+')<input inputmode="decimal" data-size="'+key+'" maxlength="24" '+(sizes[i]?'':'disabled')+'></label>').join('')+
    '<label>Quota di base ('+unit()+')<input data-size="z" inputmode="decimal" maxlength="24"></label>'+
    '<label class="q3ratio"><input type="checkbox" checked> Mantieni proporzioni</label>'
  const lock=query('.q3ratio input')
  const sync=(except=-1)=>fields.forEach((f,i)=>{if(i!==except)f.value=formatLength(sizes[i])})
  const render=()=>update(sizes,z)
  dimensions.forEach(([key],i)=>{
    const field=query('[data-size="'+key+'"]')
    fields.push(field)
    field.oninput=()=>{
      const v=parseLength(field.value)
      if(lock.checked&&v>0&&Number.isFinite(v)){
        sizes=base.sizes.map(length=>length*v/base.sizes[i])
        sync(i)
      }else sizes[i]=v
      render()
    }
  })
  const offset=query('[data-size=z]')
  offset.value=formatLength(z)
  offset.oninput=()=>{z=parseLength(offset.value);render()}
  // Una nuova proporzione parte dalle misure già visibili.
  lock.onchange=()=>{
    if(lock.checked&&sizes.every((v,i)=>!base.span[i]||v>0))base={...base,sizes:sizes.slice()}
  }
  sync()
  render()
}

export async function importPanel(file,draw,save,place){
  const ext=file.name.split('.').at(-1).toLowerCase(),native=isCAD(ext),dwg=ext==='dwg'
  if(file.size>(native?maxCAD:maxBytes))throw Error('Il file supera '+(native?'32':'12')+' MB. Scegli un file più piccolo.')
  if(!file.size)throw Error('Il file è vuoto.')
  let raw=native?null:readModel(file.name,await file.arrayBuffer())
  const box=document.createElement('dialog')
  box.className='q3dialog q3importPanel'
  box.setAttribute('aria-labelledby','q3importTitle')
  box.innerHTML='<header><div><h2 id="q3importTitle">Importa modello</h2><p></p></div><button class="q3close" aria-label="Chiudi">×</button></header>'+
   '<div class="q3importBody"><div><div class="q3focus"><canvas></canvas></div><p class="q3details" role="status"></p><p class="q3notes"></p></div>'+
   '<div><div class="q3filters" hidden><label>'+(dwg?'Layer DWG':'Categoria BIM')+'<select id="q3categoryFilter"></select></label>'+
   '<label>Elemento<select id="q3partFilter"></select></label></div>'+
   '<label>Nome dell’oggetto<input id="q3importName" maxlength="70"></label>'+
   '<div class="q3params q3source"><label>Unità del file<select id="q3sourceUnit">'+
   ['m','cm','mm','in','ft'].map(v=>'<option>'+v+'</option>').join('')+'</select></label>'+
   '<label>Asse verticale<select id="q3up"><option>Z</option><option>Y</option></select></label></div>'+
   '<div class="q3params q3sizes"></div><button class="q3restore soft">Misure originali</button></div></div>'+
   '<p class="q3warn" role="alert"></p><footer><button class="plain" data-import="back">Indietro</button>'+
   '<button class="soft" data-import="save">Salva in I miei oggetti</button>'+
   '<button class="primary" data-import="place">Posiziona</button></footer>'
  const q=s=>box.querySelector(s)
  const name=q('#q3importName'),unitSelect=q('#q3sourceUnit'),up=q('#q3up'),warn=q('.q3warn')
  const saveButton=q('[data-import=save]'),placeButton=q('[data-import=place]'),canvas=q('canvas')
  q('header p').textContent=file.name+' · Solo su questo dispositivo'
  name.value=file.name.replace(/\.[^.]+$/,'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,70)||'Oggetto importato'
  const filters=q('.q3filters'),category=q('#q3categoryFilter'),part=q('#q3partFilter'),restore=q('.q3restore')
  let model,worker,timer,seq=0
  function ready(ok){
    placeButton.disabled=!ok
    saveButton.disabled=!save||!ok
    canvas.hidden=!ok
  }
  function failed(e){
    model=null
    ready(false)
    q('.q3details').textContent=q('.q3notes').textContent=''
    warn.textContent=e.message+(native&&!filters.hidden&&part.value===''&&!e.message.includes('Scegli')?' Prova a scegliere un singolo elemento.':'')
  }
  function reset(){
    if(!raw)return
    try{
      const data=layout(raw,unitSelect.value,up.value)
      dimensionFields(q('.q3sizes'),data,(sizes,z)=>{
        try{
          const {items,warnings}=createExternal(data,sizes,z)
          draw(canvas,items,true)
          model=items
          warn.textContent=''
          q('.q3details').textContent=sizes.map(lengthText).join(' × ')+' · '+items.length+(items.length===1?' elemento':' elementi')
          q('.q3notes').textContent=warnings.join(' ')
          ready(true)
        }catch(e){failed(e)}
      })
      q('.q3ratio input').id='q3keepRatio'
    }catch(e){failed(e)}
  }
  unitSelect.onchange=up.onchange=reset
  restore.onclick=reset
  q('.q3close').onclick=q('[data-import=back]').onclick=()=>box.close()
  function confirm(action){
    if(!model)return
    if(!name.value.trim()){warn.textContent='Dai un nome al modello.';name.focus();return}
    try{
      if(action(name.value.trim(),model)!==false)box.close()
    }catch(e){warn.textContent=e.message}
  }
  saveButton.onclick=()=>confirm(save)
  placeButton.onclick=()=>confirm(place)
  function stop(){
    clearTimeout(timer)
    worker?.terminate()
  }
  box.onclose=()=>{stop();box.remove()}
  function busy(message){
    model=raw=null
    ready(false)
    restore.disabled=up.disabled=unitSelect.disabled=true
    q('.q3sizes').replaceChildren()
    warn.textContent=q('.q3notes').textContent=''
    q('.q3details').textContent=message
    clearTimeout(timer)
    timer=setTimeout(()=>fatal('Lettura troppo lunga. Scegli un file più piccolo.'),60000)
  }
  function fatal(message){
    stop()
    filters.hidden=true
    failed(Error(message))
  }
  function indexParts(index){
    const counts=new Map()
    for(const entry of index)counts.set(entry.category,(counts.get(entry.category)||0)+1)
    category.add(new Option(dwg?'Tutti i layer':'Tutte le categorie',''))
    for(const [label,n] of counts)category.add(new Option(label+' ('+n+')',label))
    filters.hidden=false
    let list
    part.onchange=()=>{
      const ids=part.value===''?list.map(entry=>entry.id):[Number(part.value)]
      busy('Preparazione anteprima…')
      worker.postMessage({ids,seq:++seq})
    }
    category.onchange=()=>{
      list=index.filter(entry=>!category.value||entry.category===category.value)
      part.replaceChildren(new Option('Tutti gli elementi ('+list.length+')',''),
        ...list.map(entry=>new Option(entry.name,String(entry.id))))
      part.onchange()
    }
    category.onchange()
  }
  async function loadCAD(){
    busy('Lettura '+ext.toUpperCase()+' sul dispositivo…')
    try{
      const buffer=await file.arrayBuffer()
      if(!box.open)return
      worker=new Worker(new URL('./lettore-cad-worker.js',import.meta.url),{type:'module'})
      worker.onerror=e=>{e.preventDefault();fatal('Lettore non disponibile. Ricarica la pagina e riprova.')}
      worker.onmessage=({data})=>{
        if(!box.open||data.seq!==undefined&&data.seq!==seq)return
        clearTimeout(timer)
        if(data.error)return data.seq===undefined?fatal(data.error):failed(Error(data.error))
        if(data.index){
          unitSelect.value=data.unit
          up.value=data.up
          return indexParts(data.index)
        }
        raw=data.raw
        restore.disabled=up.disabled=unitSelect.disabled=false
        reset()
      }
      worker.postMessage({ext,buffer},[buffer])
    }catch{fatal('Impossibile leggere il file su questo dispositivo.')}
  }
  document.body.append(box)
  box.showModal()
  if(native)loadCAD()
  else{
    unitSelect.value=raw.unit
    up.value=raw.up
    reset()
  }
  return box
}
