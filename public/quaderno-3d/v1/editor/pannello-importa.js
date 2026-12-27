import {unit,formatLength,lengthText,parseLength} from '../units.js'
import {readModel,maxBytes,layout,createExternal} from './oggetto-esterno.js'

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
  if(file.size>maxBytes)throw Error('Il file supera 12 MB. Esporta un singolo oggetto semplificato.')
  const raw=readModel(file.name,await file.arrayBuffer())
  const box=document.createElement('dialog')
  box.className='q3dialog q3importPanel'
  box.setAttribute('aria-labelledby','q3importTitle')
  box.innerHTML='<header><div><h2 id="q3importTitle">Importa modello</h2><p></p></div><button class="q3close" aria-label="Chiudi">×</button></header>'+
   '<div class="q3importBody"><div><div class="q3focus"><canvas></canvas></div><p class="q3details" role="status"></p><p class="q3notes"></p></div>'+
   '<div><label>Nome dell’oggetto<input id="q3importName" maxlength="70"></label>'+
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
  unitSelect.value=raw.unit
  up.value=raw.up
  let model
  function ready(ok){
    placeButton.disabled=!ok
    saveButton.disabled=!save||!ok
    canvas.hidden=!ok
  }
  function failed(e){
    model=null
    ready(false)
    q('.q3details').textContent=q('.q3notes').textContent=''
    warn.textContent=e.message
  }
  function reset(){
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
  q('.q3restore').onclick=reset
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
  box.onclose=()=>box.remove()
  reset()
  document.body.append(box)
  box.showModal()
  return box
}
