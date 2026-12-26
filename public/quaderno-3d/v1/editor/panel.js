import {glyphs} from './glyphs.js'
import {dist,area,toRoom} from './geometry.js'
import {fmt} from './view.js'
import {esc} from '../ui.js'

export const tools={
  select:['MousePointer2','Seleziona','V','Scegli un elemento per modificarlo. Trascina lo sfondo per ruotare.'],
  wall:['BrickWall','Muro','M','Indica inizio e fine del muro. Continua la traccia o premi Esc.'],
  room:['RectangleHorizontal','Stanza','R','Indica due angoli opposti per disegnare la stanza.'],
  door:['DoorOpen','Porta','P','Tocca un muro nel punto dove vuoi il centro della porta.'],
  window:['PanelsTopLeft','Finestra','F','Tocca un muro nel punto dove vuoi il centro della finestra.'],
  solid:['Pentagon','Forma','L','Disegna il contorno. Tocca il primo vertice o premi Invio per chiudere.'],
  pull:['ArrowUpFromLine','Estrudi','E','Trascina un muro o un solido verso l’alto o il basso.'],
  move:['Move','Sposta','S','Trascina un elemento. I vani scorrono lungo il muro.'],
  measure:['Ruler','Misura','T','Indica due punti sul piano per misurare la distanza.'],
  erase:['Eraser','Gomma','G','Tocca un elemento per rimuoverlo. Usa Annulla per recuperarlo.'],
  orbit:['Orbit','Orbita','O','Trascina per ruotare. Usa due dita o la rotella per lo zoom.'],
  pan:['Hand','Sposta vista','H','Trascina per spostare la vista.']
}
const names={wall:'Muro',door:'Porta',window:'Finestra',floor:'Pavimento',solid:'Solido'}
export function glyph(k,size=19){
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" width="'+size+'" height="'+size+'">'+glyphs[k]+'</svg>'
}
const action=(k,ic,name,label='')=>'<button type="button" data-act="'+k+'" title="'+name+'" aria-label="'+name+'">'+glyph(ic)+(label?'<span>'+label+'</span>':'')+'</button>'
const sep='<i class="cadDiv"></i>'
export function markup(){
 return '<div class="cadFileBar">'+
  '<div class="cadTitle">'+glyph('Cuboid',23)+'<button data-act="rename" title="Rinomina disegno"><span id="cadName"></span>'+glyph('SquarePen',16)+'</button><small id="cadState"></small></div>'+
  '<div class="cadActions">'+action('new','FilePlus2','Nuovo disegno','Nuovo')+action('open','FolderOpen','Apri disegno o Quaderno','Apri')+action('save','Save','Salva modello su dispositivo','Salva')+action('png','ImageDown','Esporta immagine PNG','PNG')+sep+action('undo','Undo2','Annulla (Ctrl + Z)')+action('redo','Redo2','Ripeti (Ctrl + Y)')+
  '</div><input type="file" id="cadFile" accept=".json,.artecna" hidden></div>'+
  '<div id="cadTools" role="toolbar" aria-label="Strumenti di modellazione">'+
  Object.entries(tools).map(([k,[ic,t,key]])=>'<button data-tool="'+k+'" aria-label="'+t+'" title="'+t+' ('+key+')" aria-pressed="false">'+glyph(ic,20)+'<span>'+t+'</span></button>').join('')+'</div>'+
  '<div id="cadDesk"><canvas id="cadCanvas" tabindex="0" aria-label="Modello 3D modificabile. Scegli uno strumento per disegnare."></canvas>'+
  '<div class="cadTop"><div class="cadCluster">'+action('plan','Grid2x2','Pianta 2D','Pianta 2D')+action('iso','Box','Vista 3D','Vista 3D')+'</div>'+
  '<div class="cadCluster">'+action('cut','Layers2','Sezione pareti anteriori','Sezione')+action('fit','Scan','Inquadra tutto')+'</div></div>'+
  '<div class="cadBottom"><div class="cadCluster">'+action('grid','Grid2x2','Mostra o nascondi griglia')+action('snap','Magnet','Aggancia a griglia e vertici','Aggancio')+action('ortho','DraftingCompass','Blocca sugli assi X o Y','Orto')+'</div>'+
  '<div class="cadCluster">'+action('out','Minus','Riduci zoom')+'<button data-act="reset" title="Ripristina zoom">100%</button>'+action('in','Plus','Aumenta zoom')+'</div></div>'+
  '</div><aside id="cadPanel"><div class="cadSection" id="cadProps"></div><div class="cadSection" id="cadList"></div>'+
  '<div class="cadSection bottom">'+action('preview','Sofa','Vista arredata di una stanza rettangolare','Vista arredata')+'<p>Per un ambiente rettangolare con quattro pareti e un solo pavimento.</p></div></aside>'+
  '<div class="cadStatus"><div class="cadHelp"><b id="cadActive"></b><span id="cadTip"></span></div><div class="cadInput"><button id="cadComplete" data-act="done" hidden>Termina</button><label id="cadLabel" for="cadValue">Misura</label><input id="cadValue" type="text" autocomplete="off" placeholder="metri" maxlength="32"><button data-act="apply" aria-label="Applica misura" title="Applica misura (Invio)">'+glyph('Check',17)+'</button></div></div>'
}

export function info(i){
  if(i.kind==='wall')return fmt(dist(i.a,i.b))+' m'
  if(i.kind==='door'||i.kind==='window')return fmt(i.w)+' × '+fmt(i.h)+' m'
  return fmt(area(i.points))+' m²'
}
const numField=(k,label,v)=>'<label>'+label+'<span><input type="text" maxlength="12" inputmode="decimal" autocomplete="off" data-prop="'+k+'" value="'+fmt(v)+'"><i>m</i></span></label>'
const palette=['#f2ede4','#ffffff','#e0c3a7','#a3b8a2','#a1bbd3','#d18b70']
export function properties(item,defaults,scene,tool){
 let title='Strumento', content='',fields='',desc='',buttons=''
 const list=scene.items,walls=list.filter(i=>i.kind==='wall')
 if(!item){
    const room=tool==='select'?toRoom(scene):null
    title=room?'Stanza':tools[tool][1]
    if(room){
      fields=numField('L','Larghezza',room.L)+numField('P','Profondità',room.P)+numField('H','Altezza',room.H)+numField('S','Spessore',room.S)
      desc='Misure interne e spessore dei muri'
    }else if(tool==='door'||tool==='window'){
      const d=defaults[tool]
      fields=numField('w','Larghezza',d.w)+numField('h','Altezza',d.h)+(tool==='window'?numField('sill','Davanzale',d.sill):'')
      desc='Misure delle prossime aperture'
    }else if(tool==='solid'){
      fields=numField('solidHeight','Altezza',defaults.solidHeight)
      desc='Altezza del prossimo solido'
    }else{
      fields=numField('h','Altezza',defaults.h)+numField('t','Spessore',defaults.t)
      desc='Misure dei nuovi muri'
    }
    const l=walls.reduce((a,w)=>a+dist(w.a,w.b),0), floors=list.filter(i=>i.kind==='floor')
    content='<div class="cadTotals"><div><small>Sviluppo muri</small><b>'+fmt(l)+' m</b></div><div><small>Pavimenti</small><b>'+fmt(floors.reduce((a,f)=>a+area(f.points),0))+' m²</b></div></div>'
 }else{
    title=names[item.kind]
    desc=info(item)
    const w=item.kind==='wall',opening=['door','window'].includes(item.kind)
    if(w)fields+=numField('length','Lunghezza',dist(item.a,item.b))
    if(opening)fields+=numField('w','Larghezza',item.w)
    fields+=numField('h',item.kind==='floor'?'Spessore':'Altezza',item.h)
    if(w)fields+=numField('t','Spessore',item.t)
    if(opening)fields+=numField('at','Centro da inizio',item.at)
    if(item.kind==='window')fields+=numField('sill','Davanzale',item.sill)
    if(item.kind==='solid'||item.kind==='floor'){
      fields+=numField('sizeX','Ingombro X',extent(item,'x'))+numField('sizeY','Ingombro Y',extent(item,'y'))
    }
    if(!opening){
      const samples=item.kind==='floor'?['#dec299','#c9c8c3','#956844']:palette
      buttons='<div class="cadColors">'+samples.map(c=>'<button title="Finitura '+c+'" data-paint="'+c+'" style="background:'+c+'" aria-pressed="'+(item.color===c)+'"></button>').join('')+'</div>'
    }
    buttons+='<div class="cadEdit">'+(!opening?action('duplicate','Copy','Duplica elemento','Duplica'):'')+action('remove','Trash2','Elimina elemento','Elimina')+'</div>'
 }
 return '<div class="spread"><h2>'+title+'</h2>'+(item?action('clear','X','Deseleziona'):glyph(tools[tool][0],21))+'</div>'+content+'<p>'+desc+'</p><div class="cadFields">'+fields+'</div>'+buttons
}
export function extent(i,k){
 const a=i.points.map(p=>p[k]);return Math.max(...a)-Math.min(...a)
}
export function layers(scene,sel){
 const counts={}
 function row(i){
   const k=i.kind,n=counts[k]=(counts[k]||0)+1
   const ic=(tools[k]||[k==='floor'?'Layers2':'Box'])[0]
   return '<button data-id="'+esc(i.id)+'" class="cadItem '+k+'" aria-pressed="'+(i.id===sel)+'">'+glyph(ic,16)+'<span>'+names[k]+' '+n+'</span><small>'+info(i)+'</small></button>'
 }
 const rows=scene.items.map(i=>row(i)+(i.openings||[]).map(row).join('')).join('')
 return '<div class="spread"><h3>Elementi</h3>'+glyph('ListTree',17)+'</div><div class="cadRows">'+(rows||'<p>Usa Stanza o Muro per iniziare.</p>')+'</div>'
}
