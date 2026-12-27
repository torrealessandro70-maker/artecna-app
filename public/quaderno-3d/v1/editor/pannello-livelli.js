import {storeys,activeStorey,levelSelection} from './livelli.js'
import {visible} from './project.js'
import {glyph} from './panel.js'
import {esc} from '../ui.js'
import {unit,formatLength,lengthText,parseLength} from '../units.js'
import {finestraLivelli} from './finestra-livelli.js'

const count=n=>n===1?'1 elemento':n+' elementi'
const actions={
 add:'Nuovo piano',edit:'Modifica piano',remove:'Elimina piano',
 category:'Nuova categoria',rename:'Rinomina categoria',removeTag:'Elimina categoria'
}
function button(action,label,icon='',text='',disabled=false){
 return '<button type="button" data-level-action="'+action+'" aria-label="'+esc(label)+'" title="'+esc(label)+'"'+
   (disabled?' disabled':'')+'>'+(icon?glyph(icon,17):'')+esc(text)+'</button>'
}

export function apriLivelli(scene,ids,apply,building,setSelection,options){
 const dialog=document.createElement('dialog')
 dialog.id='cadLevels'
 dialog.setAttribute('aria-labelledby','levelsTitle')
 dialog.innerHTML='<header tabindex="0" title="Trascina per spostare o usa le frecce" aria-label="Sposta Livelli con le frecce"><h2 id="levelsTitle">'+glyph('Layers2',22)+'Livelli</h2><i></i>'+button('close','Chiudi','X')+'</header>'+
   '<div class="levelTabs" role="tablist" aria-label="Organizza il disegno">'+
   '<button role="tab" id="levelsStoreys" data-level-tab="storeys" aria-controls="levelsPanel">'+glyph('House',17)+'Piani</button>'+
   '<button role="tab" id="levelsCategories" data-level-tab="categories" aria-controls="levelsPanel">'+glyph('Tag',17)+'Categorie</button>'+
   '<button role="tab" id="levelsPDF" data-level-tab="pdf" aria-controls="levelsPanel">'+glyph('Image',17)+'Pianta PDF</button></div>'+
   '<div id="levelsPanel" role="tabpanel"></div><p role="alert"></p><p role="status"></p>'+
   '<footer>'+button('building','Vista edificio','Cuboid','Vista edificio')+button('close','Fine','','Fine')+'</footer>'+
   '<span id="levelsResize" tabindex="0" title="Trascina per ridimensionare o usa le frecce" aria-label="Ridimensiona Livelli con le frecce"></span>'
 const q=selector=>dialog.querySelector(selector)
 const panel=q('#levelsPanel'),tabs=Array.from(dialog.querySelectorAll('[role=tab]'))
 let categories=false,pdf=options.pdf,selection=Array.from(new Set(ids)),editing=null
 let project=options.project,lastUnit=unit()
 const rows=()=>categories?(scene.meta?.tags||[]):storeys(scene)
 function validSelection(){
   const available=new Set(visible(scene).items.map(i=>i.id))
   return selection.filter(id=>available.has(id))
 }
 function row(item,current,only){
   const {id,name,ids,hidden}=item,active=!categories&&id===current
   const detail=categories?'':(item.z>0?'+':'')+lengthText(item.z)+' · '
   const visible=hidden?'Mostra ':'Nascondi '
   const locked=!categories&&(ids.length>0||only)
   const tools=button(categories?'toggleTag':'toggle',active?'Il piano attivo resta visibile':visible+name,hidden?'EyeOff':'Eye','',active)+
     button(categories?'rename':'edit',(categories?'Rinomina ':'Modifica ')+name,'SquarePen')+
     button(categories?'removeTag':'remove',locked?(only?'Mantieni almeno un piano':'Sposta gli elementi prima di eliminare il piano'):'Elimina '+name,'Trash2','',locked)
   const target=(categories?'categoria ':'piano ')+name
   let options=button('select','Seleziona gli elementi visibili '+(categories?'della ':'del ')+target,'','Seleziona',!ids.length)
   if(categories){
     const members=new Set(ids)
     options+=button('assign','Assegna alla '+target,'','Assegna',!selection.some(k=>!members.has(k)))
     if(selection.some(k=>members.has(k)))options+=button('unassign','Rimuovi dalla '+target,'','Rimuovi')
   }else{
     options+=button('move','Assegna al '+target+' spostando la selezione','','Assegna',active||!selection.length)
     if(!active)options+=button('activate','Attiva '+name,'','Attiva')
   }
   const assigned=scene.underlay?.[categories?'tag':'storey']===id
   const badge=(active?'<span>Attivo</span>':hidden?'<span>'+(categories?'Nascosta':'Nascosto')+'</span>':'')+
     (assigned?'<button class="levelBadge" data-level-action="pdf" title="Gestisci pianta PDF">PDF</button>':'')
   return '<li data-level-id="'+esc(id)+'" class="'+(active?'isCurrent':hidden?'isHidden':'')+'">'+
     '<div class="levelIdentity"><b>'+esc(name)+'</b><small>'+detail+count(ids.length)+badge+'</small></div>'+
     '<div class="levelIcons">'+tools+'</div><div class="levelOptions">'+options+'</div></li>'
 }
 function focusRow(id,action){
   const list=Array.from(panel.querySelectorAll('[data-level-id]'))
   const target=list.find(el=>el.dataset.levelId===id)
   const same=target?.querySelector('[data-level-action="'+action+'"]:enabled')
   const next=same||target?.querySelector('.levelOptions button:enabled')||target?.querySelector('button:enabled')||panel.querySelector('button')
   next?.focus({preventScroll:true})
   next?.scrollIntoView({block:'nearest'})
 }
 function showPDF(){
   const base=scene.underlay
   if(!base){
     panel.innerHTML='<p class="levelEmpty">Importa una pianta PDF e calibrala su una misura nota. Qui potrai assegnarla a un piano e a una categoria.</p>'+
       '<div class="levelActions">'+button('openPDF','Importa pianta PDF','Image','Importa pianta PDF')+'</div>'
     return
   }
   const floors=storeys(scene),tags=scene.meta?.tags||[]
   const choices=(rows,key)=>rows.map(r=>'<option value="'+esc(r.id)+'"'+(r.id===base[key]?' selected':'')+'>'+esc(r.name)+'</option>').join('')
   const tag=tags.find(t=>t.id===base.tag),floor=floors.find(f=>f.id===base.storey)
   const state=base.hidden?'Pianta nascosta':floor&&floor.id!==activeStorey(scene).id?'Su un altro piano · '+floor.name:
     tag?.hidden?'Categoria nascosta · '+tag.name:'Visibile sul piano attivo'
   panel.innerHTML='<div class="levelPage"><img alt=""><div><b>Pianta PDF · pag. '+base.source.page+'</b><small>'+esc(state)+'</small></div>'+
     button('togglePDF',base.hidden?'Mostra pianta PDF':'Nascondi pianta PDF',base.hidden?'EyeOff':'Eye')+'</div>'+
     '<form id="levelsPDFForm"><label>Piano<select id="levelPDFStorey"><option value="">Tutti i piani</option>'+choices(floors,'storey')+'</select></label>'+
     '<label>Categoria<select id="levelPDFTag"><option value="">Nessuna categoria</option>'+choices(tags,'tag')+'</select></label>'+
     '<small>'+(tags.length?'L’occhio della categoria controlla anche la pianta.':'Per aggiungere una categoria vai in Categorie → Nuova categoria.')+'</small>'+
     '<div class="levelConfirm">'+button('openPDF','Calibra pianta PDF','PencilRuler','Calibra')+'<button type="submit" class="primary" id="levelAssignPDF">Assegna PDF</button></div></form>'
   q('.levelPage img').src=base.source.jpeg
 }
 function show(){
   editing=null
   selection=validSelection()
   const active=activeStorey(scene),list=rows()
   const tab=tabs[pdf?2:Number(categories)]
   for(const t of tabs){
     t.setAttribute('aria-selected',String(t===tab));t.tabIndex=t===tab?0:-1
   }
   panel.setAttribute('aria-labelledby',tab.id)
   q('footer').hidden=false
   q('[role=alert]').textContent=q('[role=status]').textContent=''
   if(pdf)return showPDF()
   const create=categories?'category':'add'
   const hint=categories?'Seleziona gli elementi visibili sul piano attivo o assegnali anche a un’altra categoria.':
     'Seleziona attiva il piano. Assegna sposta sul piano gli elementi selezionati.'
   const info=selection.length?selection.length+(selection.length===1?' selezionato':' selezionati'):'Nessuna selezione'
   panel.innerHTML='<p class="levelHint">'+hint+'</p><div class="levelActions"><span>'+info+'</span>'+
     button(create,actions[create],'Plus',actions[create])+'</div>'+
     (list.length?'<ul>'+list.map(i=>row(i,active.id,list.length===1)).join('')+'</ul>':
       '<p class="levelEmpty">Crea la prima categoria. Puoi aggiungere gli elementi anche in seguito.</p>')
 }
 function edit(action,item){
   editing={action,id:item?.id,unit:unit()}
   const floor=action==='add'||action==='edit',remove=action==='remove'||action==='removeTag'
   q('[role=alert]').textContent=q('[role=status]').textContent=''
   q('footer').hidden=true
   let fields=''
   if(remove){
     fields='<p>Eliminare <strong>'+esc(item.name)+'</strong>?</p>'+
       (categories?'<p>Gli elementi rimangono nel disegno.</p>':'')
   }else{
     fields='<label>Nome<input id="levelName" maxlength="70" autocomplete="off" required value="'+esc(item?.name)+'"></label>'
     if(floor){
       let z=item?.z??activeStorey(scene).z+3
       if(!item)while(rows().some(f=>Math.abs(f.z-z)<1e-6))z+=3
       fields+='<label>Quota ('+unit()+')<input id="levelZ" type="text" autocomplete="off" required value="'+formatLength(z)+'" aria-describedby="levelHelp"></label>'+
         '<small id="levelHelp">Altezza rispetto allo zero del progetto. Per un interrato puoi scrivere −3 m.</small>'
     }else if(action==='category'){
       fields+='<label class="levelInclude"'+(selection.length?'':' hidden')+'><input id="levelInclude" type="checkbox" checked>Includi la selezione (<span>'+selection.length+'</span>)</label>'
     }
   }
   panel.innerHTML='<form novalidate><h3>'+actions[action]+'</h3>'+fields+
     '<div class="levelConfirm">'+button('cancel','Annulla','','Annulla')+
     '<button type="submit" class="primary" id="levelSave">'+(remove?'Elimina':action==='add'?'Crea e attiva':action==='category'?'Crea':'Salva')+'</button></div></form>'
   panel.scrollTop=0
   if(remove)q('[data-level-action=cancel]').focus()
   else q('#levelName').select()
 }
 function cancel(){
   const {id,action}=editing
   show();focusRow(id,action)
 }
 function update(action,item,fields={}){
   const args=item?{id:item.id,...fields}:fields
   const prev=activeStorey(scene).id
   if(action==='select'){
     const picked=levelSelection(scene,item.id,categories)
     scene=setSelection(picked.scene,picked.ids)
     selection=picked.ids
     show()
     q('[role=status]').textContent=item.name+' · '+count(selection.length)+' in selezione'
     focusRow(item.id,action)
     return
   }
   if(action==='category')args.ids=q('#levelInclude')?.checked?validSelection():[]
   if(['assign','unassign','move'].includes(action)){
     args.ids=validSelection().filter(k=>action==='move'||item.ids.includes(k)===(action==='unassign'))
     if(!args.ids.length)throw Error('Seleziona prima gli elementi da assegnare.')
   }
   const before=rows()
   scene=apply(action,args)
   if(prev!==activeStorey(scene).id||action==='move')selection=[]
   const added=!item&&rows().find(i=>!before.some(o=>o.id===i.id))
   show()
   const target=added||item
   const name=target?.name
   const messages={
     move:'Selezione spostata su '+name+'.',activate:'Piano attivo · '+name,add:'Piano attivo · '+name,
     edit:'Piano aggiornato.',remove:'Piano eliminato.',category:'Categoria creata.',rename:'Categoria rinominata.',
     assign:'Selezione assegnata a '+name+'.',unassign:'Selezione rimossa da '+name+'.',removeTag:'Categoria eliminata.'
   }
   q('[role=status]').textContent=messages[action]||''
   focusRow(target?.id,action)
 }
 function error(e){
   q('[role=status]').textContent=''
   q('[role=alert]').textContent=e.message||'Operazione non riuscita.'
 }
 dialog.onsubmit=e=>{
   e.preventDefault()
   if(pdf){
     try{
       options.assignPDF(q('#levelPDFStorey').value,q('#levelPDFTag').value)
       show()
       q('[role=status]').textContent='Assegnazione della pianta salvata.'
     }catch(e){error(e)}
     return
   }
   if(!editing)return
   const {action,id}=editing,item=rows().find(i=>i.id===id)
   if(id!==undefined&&!item)return
   try{
     const fields={},name=q('#levelName'),z=q('#levelZ')
     if(name){
       fields.name=name.value.trim()
       if(!fields.name){name.focus();throw Error('Inserisci un nome.')}
     }
     if(z){
       fields.z=parseLength(z.value.trim().replace(/^−/,'-'),editing.unit)
       if(!Number.isFinite(fields.z)){z.select();throw Error('Indica una quota valida, per esempio 3 m oppure −2,50 m.')}
     }
     update(action,item,fields)
   }catch(e){error(e)}
 }
 dialog.onclick=e=>{
   const b=e.target.closest('button')
   if(!b||b.disabled)return
   const {levelTab,levelAction:action}=b.dataset
   if(levelTab){categories=levelTab==='categories';pdf=levelTab==='pdf';show();panel.scrollTop=0;b.focus();return}
   if(action==='pdf')return tabs[2].click()
   if(action==='openPDF'||action==='togglePDF')return options.openPDF(action==='togglePDF')
   if(!action)return
   if(action==='close'||action==='building'){
     dialog.close()
     if(action==='building')building()
     return
   }
   if(action==='cancel')return cancel()
   const id=b.closest('[data-level-id]')?.dataset.levelId
   const item=rows().find(i=>i.id===id)
   if(!item&&action!=='add'&&action!=='category')return
   if(Object.hasOwn(actions,action))return edit(action,item)
   try{update(action,item)}catch(e){error(e)}
 }
 dialog.oncancel=e=>{if(editing){e.preventDefault();cancel()}}
 dialog.onkeydown=e=>{
   if(e.key==='Escape'){
     e.preventDefault();e.stopPropagation()
     if(editing)cancel()
     else dialog.close()
     return
   }
   if(e.target.matches('input,select,textarea')||['Enter',' ','Delete','Backspace'].includes(e.key))e.stopPropagation()
   if(e.target.getAttribute('role')!=='tab')return
   if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
     e.preventDefault();e.stopPropagation()
     const index=tabs.indexOf(e.target)+(e.key==='ArrowRight'?1:-1)
     tabs[e.key==='Home'?0:e.key==='End'?2:(index+3)%3].click()
   }
 }
 // La selezione cambia anche dal disegno, dai comandi Annulla/Ripeti e all’apertura di un file.
 dialog.refresh=(next,selected,key)=>{
   const replaced=project!==key
   const changed=scene!==next||lastUnit!==unit()
   if(!replaced&&!changed&&selection.length===selected.length&&selection.every((id,i)=>id===selected[i]))return
   project=key;lastUnit=unit();scene=next;selection=selected
   if(!replaced&&editing&&(!editing.id||rows().some(r=>r.id===editing.id))){
     const include=q('.levelInclude')
     if(include){include.hidden=!selection.length;q('.levelInclude span').textContent=selection.length}
     return
   }
   if(!replaced&&pdf&&!changed)return
   const top=panel.scrollTop
   show()
   panel.scrollTop=replaced?0:top
 }
 dialog.onclose=()=>{dialog.remove();options.closed(dialog)}
 show()
 document.body.append(dialog)
 dialog.show()
 finestraLivelli(dialog)
 tabs[pdf?2:0].focus({preventScroll:true})
 return dialog
}
