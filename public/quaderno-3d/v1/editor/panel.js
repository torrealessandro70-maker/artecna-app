import {porte,scorre,solleva,fissa,infissoColori} from './porte.js'
import {glyphs} from './glyphs.js'
import {finestre,vasistas,anteFinestra} from './finestre.js'
import {dist,area} from './geometry.js'
import {unit,formatLength,lengthText,areaText} from '../units.js'
import {esc} from '../ui.js'
import {classic,finishes,pointsOf,lineLength,distance3,displayModes} from './project.js'
import {descriviFinitura} from './proprieta-materiale.js'
import {planeArea} from './kernel.js'
import {destinazione,facceMuro} from './destinazione-muro.js'
import {misuraFaccia} from './misura-faccia.js'
import {valore as valoreMisura} from './testo-misura.js'

export const tools={
 select:['MousePointer2','Seleziona','V','Trascina verso destra per includere gli oggetti interi, verso sinistra anche quelli toccati. Maiusc aggiunge.'],
 wall:['BrickWall','Muro','M','Scegli il lato del muro e indica il primo punto. Orto (F8) vincola il tratto agli assi.'],
 room:['House','Stanza','R','Indica gli angoli opposti o scrivi le misure interne, es. 4m × 3m.'],
 door:['DoorOpen','Porta','P','Tocca un muro o una parete da trasformare nel punto dove vuoi il centro della porta.'],
 window:['PanelsTopLeft','Finestra','F','Tocca un muro o una parete da trasformare nel punto dove vuoi il centro della finestra.'],
 relief:['SquareStack','Su faccia','B','Su un solido, scegli due angoli della faccia per creare un rilievo o uno scavo.'],
 opening:['SquareDashed','Foro muro','F2','Indica due angoli opposti sulla parete. Il foro nasce vuoto, puoi aggiungere un infisso in seguito.'],
 line:['PenLine','Linea','L','Indica il primo punto. Usa Orto (F8) oppure → X, ← Y o ↑ Z. Termina conserva la linea aperta.'],
 free:['Spline','Mano libera','J','Trascina per disegnare a mano libera. Ritorna all’inizio per chiudere.'],
 rect:['RectangleHorizontal','Rettangolo','Q','Due angoli opposti oppure larghezza × profondità.'],
 rotated:['RotateCcwSquare','Rett. ruotato','Y','Indica il primo lato con due punti, poi imposta la profondità.'],
 circle:['Circle','Cerchio','C','Indica centro e raggio. Puoi digitare il raggio.'],
 poly:['Hexagon','Poligono','K','Indica il centro e il primo vertice. Scegli i lati nelle proprietà.'],
 arc:['SplinePointer','Arco','A','Indica gli estremi della corda e un punto sull’arco.'],
 solid:['Pentagon','Forma','D','Disegna il contorno. Tocca il primo vertice o premi Invio per estrudere.'],
 pull:['ArrowUpFromLine','Spingi/Tira','E','Trascina una faccia del solido o del muro. Sul muro scegli la sommità, un fianco o una testata.'],
 move:['Move','Sposta','S','Trascina o indica presa e destinazione. Puoi digitare X × Y × Z.'],
 paste:['Clipboard','Incolla','','Indica dove posare la copia. Alt sospende gli agganci. Esc annulla.'],
 parallel:['SquareStack','Offset','','Indica il lato della parallela. Puoi digitare un’altra distanza o annullare con Esc.'],
 grip:['Crosshair','Copia con punto','','Scegli il punto di presa sulla selezione, poi indica la destinazione.'],
 rotate:['RotateCw','Ruota','U','Trascina intorno al centro degli assi o digita i gradi. Maiusc per scatti di 15°.'],
 scale:['Scaling','Scala','Z','Trascina dal centro verso l’esterno o scrivi un fattore, es. 1,25.'],
 paint:['PaintBucket','Riempi','I','Scegli una finitura, poi tocca l’elemento da rivestire.'],
 measure:['Ruler','Metro','T','Misura fra due punti sul piano, poi scegli se lasciare una quota o una guida.'],
 surface:['VectorSquare','Area e perimetro','Maiusc + M','Punta una faccia. Tocca per misurarla, poi tocca dove vuoi posare il testo.'],
 tape:['PencilRuler','Metro guida','Maiusc + T','Indica il primo punto. Con Z o ↑ puoi misurare in altezza.'],
 dim:['AlignHorizontalJustifyCenter','Quota','N','Aggancia i due estremi agli oggetti per una quota che segue le modifiche. I punti liberi restano fissi.'],
 angle:['DraftingCompass','Goniometro','G','Indica il primo punto, il vertice e il punto finale dell’angolo.'],
 guide:['ScanLine','Guida','H','Due punti definiscono la retta guida. Inserisci l’eventuale distanza parallela.'],
 erase:['Eraser','Gomma','X','Tocca un elemento per rimuoverlo. Con Annulla lo puoi recuperare.'],
 orbit:['Orbit','Orbita','O','Trascina per ruotare il modello. Zoom con la rotella o due dita.'],
 pan:['Hand','Sposta vista','W','Trascina per spostare la vista. Premi la rotella per orbitare.'],
 axes:['Axis3d','Assi di lavoro','F3','Indica l’origine e poi la direzione dell’asse X.'],
 place:['Component','Posiziona','','Tocca il punto del piano in cui inserire l’oggetto.']
}
const names={void:'Foro vuoto',wall:'Muro',door:'Porta',window:'Finestra',floor:'Pavimento',solid:'Solido',mesh:'Corpo 3D',path:'Linea',face:'Faccia 3D'}
export function glyph(k,size=19){
 return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" width="'+size+'" height="'+size+'">'+glyphs[k]+'</svg>'
}
export const action=(k,ic,name,label='')=>'<button type="button" data-act="'+k+'" title="'+name+'" aria-label="'+name+'">'+glyph(ic)+(label?'<span>'+label+'</span>':'')+'</button>'
const cmd=(k,ic,name)=>action(k,ic,name,name)
export const toWallButton=cmd('toWall','BrickWall','Trasforma in muro')
export function openingControls(o){
 if(o.kind==='void')return cmd('fitDoor','DoorOpen',o.sill?'Porta fino a terra':'Inserisci porta')+cmd('fitWindow','PanelsTopLeft','Inserisci finestra')
 if(fissa(o)||solleva(o))return ''
 if(scorre(o))return cmd('flipHinge','FlipHorizontal2','Scorrimento DX/SX')+cmd('flipDoor','FlipVertical','Inverti faccia')
 const flip=cmd('flipDoor','FlipVertical','Inverti direzione')
 if(vasistas(o))return flip
 const label=o.kind==='window'&&anteFinestra(o)>1?'Sposta l’anta principale a destra o a sinistra':'Cambia lato cerniere da sinistra a destra e viceversa'
 return flip+action('flipHinge','FlipHorizontal2',label,'Cerniere DX/SX')
}
const transparency=cmd('transparency','Transparency','Trasparenza')
export const orthoButton=action('ortho','Ortho','Orto · Vincola agli assi (F8)','Orto')
export function measureControls(tool,mode,hasReading){
 if(tool==='tape')return [['across','Perpendicolare'],['along','Lungo il tratto']].map(([key,title])=>
   '<button type="button" data-guide-mode="'+key+'" aria-pressed="'+(mode===key)+'">'+title+'</button>').join('')+orthoButton
 if(!hasReading)return orthoButton
 return action('keepDim','AlignHorizontalJustifyCenter','Crea quota','Crea quota')+
   action('keepGuide','PencilRuler','Crea guida dalla misura','Crea guida')+orthoButton
}
export const wallSides={left:'Sinistra',center:'Centro',right:'Destra'}
export function wallControls(side){
 return Object.entries(wallSides).map(([k,label])=>
   '<button type="button" data-wall-side="'+k+'" title="'+(k==='center'?'Spessore a metà sui due lati':'Spessore a '+label.toLowerCase()+' nel verso del tracciamento')+'" aria-pressed="'+(k===side)+'">'+label+'</button>').join('')+orthoButton
}
export function surfaceControls(placed,pending){
 const value='<output id="cadSurface" aria-live="polite"></output>'
 const copy=cmd('copySurface','Copy','Copia testo')
 if(placed)return value+copy+cmd('moveSurface','Move','Sposta')+action('deleteSurface','Trash2','Elimina testo della misura','Elimina')
 return value+(pending?copy+action('cancelSurface','X','Annulla posa del testo','Annulla'):'')
}
export const guideCommands=()=>
  action('guideMove','Move','Sposta guida','Sposta')+
  action('guideCopy','Copy','Copia guida','Copia')+
  action('guideArray','Layers2','Serie di guide','Serie')+
  action('guideDelete','Trash2','Elimina guida')
const sep='<i class="cadDiv"></i>'
export const toolButton=k=>{
 const [ic,name,key]=tools[k]
 return '<button data-tool="'+k+'" aria-label="'+name+'" title="'+name+' ('+key+')" aria-pressed="false">'+glyph(ic,20)+'<span>'+name+'</span></button>'
}
const toolList=s=>s.split(' ').map(toolButton).join('')
const topTools={
 Disegna:action('pdf','Image','Importa pianta PDF','Pianta PDF')+cmd('leggiPianta','BrickWall','Riconosci muri')+sep+toolList('line free rect rotated circle poly arc solid')+sep+toolList('wall room door window opening relief'),
 Modifica:cmd('modelAdvanced','Cuboid','Modellazione')+toWallButton+cmd('splitWall','Slice','Dividi muro')+cmd('divideFace','Slice','Dividi faccia')+sep+action('copy','Copy','Copia (Ctrl + C)','Copia')+action('paste','Clipboard','Incolla (Ctrl + V)','Incolla')+toolList('move')+cmd('grip','Crosshair','Copia con punto')+sep+toolList('pull rotate scale')+cmd('offset','SquareStack','Offset')+cmd('follow','Route','Seguimi')+cmd('duplicate','Copy','Duplica')+cmd('intersect','Blend','Interseca')+cmd('subtract','Scissors','Sottrai')+cmd('union','Combine','Unisci')+toolList('erase'),
 Misura:toolList('surface measure tape dim angle guide')+cmd('pdf','PencilRuler','Calibra pianta PDF')+cmd('printScale','Printer','Scala di stampa')+cmd('axes','Axis3d','Imposta assi')+cmd('clearMarks','Trash2','Pulisci quote e guide'),
 Organizza:cmd('archivio','FolderOpen','Archivio 3D')+cmd('ambienti','Grid2x2','Ambienti')+cmd('tavole','Printer','Tavole')+cmd('preventivo','Calculator','Preventivo')+cmd('phases','Hammer','Fasi')+cmd('levels','Layers','Livelli')+cmd('group','Group','Raggruppa')+cmd('ungroup','Ungroup','Separa')+cmd('component','Component','Crea componente')+cmd('tag','Tag','Nuovo tag')+cmd('catalog','LibraryBig','Libreria')+cmd('all','BoxSelect','Seleziona tutto'),
 Visualizza:cmd('foto','Camera','Foto e rilievo')+transparency+cmd('styles','Box','Stile solidi')+cmd('hide','EyeOff','Nascondi')+cmd('show','Eye','Mostra')+cmd('showAll','Layers2','Mostra tutto')+sep+toolList('orbit pan')+cmd('perspective','Focus','Prospettiva')+cmd('walk','Footprints','Cammina')+cmd('section','Slice','Piano di sezione')+cmd('shadow','Sun','Ombre')+cmd('scene','Camera','Salva scena')+cmd('render','Aperture','Rendering')+cmd('preview','Sofa','Vista arredata')+cmd('pngTitle','ImageDown','PNG con titolo')
}
export const tabs={info:['SlidersHorizontal','Proprietà'],list:['ListTree','Struttura'],colors:['SwatchBook','Materiali'],views:['Camera','Scene']}
export function markup(){
 const bar=Object.keys(topTools).map(k=>'<button data-menu="'+k+'">'+k+'</button>').join('')
 const units='<select id="cadUnit" aria-label="Unità di misura" title="Unità di misura">'+
  ['cm','m','mm'].map(u=>'<option value="'+u+'"'+(u===unit()?' selected':'')+'>'+u+'</option>').join('')+'</select>'
 const file=action('new','FilePlus2','Nuovo disegno')+action('open','FolderOpen','Apri disegno, SketchUp o Quaderno')+action('save','Save','Salva modello su dispositivo','Salva')+
 action('saveAs','FileDown','Salva con nome','Salva con nome')+
 action('png','ImageDown','Esporta la vista attuale in PNG','PNG')+action('print','Printer','Stampa o esporta in PDF e PNG (Ctrl + P)','Stampa')+action('tavole','Layers','Sezioni, prospetti e tavole','Tavole')+sep+action('undo','Undo2','Annulla (Ctrl + Z)')+action('redo','Redo2','Ripeti (Ctrl + Y)')
 return '<div class="cadFileBar"><div class="cadTitle">'+glyph('Cuboid',23)+'<button data-act="rename" title="Rinomina disegno"><span id="cadName"></span>'+glyph('SquarePen',16)+'</button><small id="cadState"></small></div><div class="cadMenus">'+bar+'</div><div class="cadActions">'+file+'</div><input type="file" id="cadFile" accept=".json,.skp,.artecna,.pdf,application/vnd.sketchup.skp" hidden><input type="file" id="cadPdfFile" accept=".pdf,application/pdf" hidden></div>'+
 '<div class="cadRibbon"><div class="ribbonScroll">'+Object.entries(topTools).map(([k,b])=>'<div class="ribbonPanel" data-ribbon="'+k+'" hidden>'+b+'</div>').join('')+'</div><div class="pinned">'+cmd('phases','Hammer','Fasi')+cmd('levels','Layers','Livelli')+action('catalog','LibraryBig','Libreria oggetti','Libreria')+action('render','Aperture','Apri rendering','Rendering')+action('bill','Calculator','Computo e preventivo','Computo')+'</div></div>'+
 '<div id="cadTools" role="toolbar" aria-label="Strumenti di modellazione">'+toolList('select wall room door window')+transparency+toolList('line rect solid pull move rotate scale paint measure erase orbit pan')+action('palette','LayoutGrid','Tutti gli strumenti','Tutti')+'</div>'+
 '<div id="cadDesk"><canvas id="cadCanvas" tabindex="0" aria-label="Modello 3D modificabile. Scegli uno strumento per disegnare."></canvas>'+
 '<div class="cadTop"><div class="cadCluster">'+action('plan','Grid2x2','Pianta 2D','Pianta 2D')+action('iso','Box','Vista 3D','Vista 3D')+
 action('xray','ScanEye','Raggi X su tutto il disegno','Raggi X <b>OFF</b>')+action('walk','Footprints','Cammina nel progetto','Cammina')+'</div>'+
 '<div class="cadCluster">'+action('cut','Layers2','Sezione pareti anteriori','Sezione')+action('fit','Scan','Inquadra tutto')+action('wide','Maximize2','Area di lavoro estesa')+action('sidebar','PanelRight','Pannelli laterali')+'</div></div>'+
 '<div id="cadScenes"></div><div id="cadAxis" role="toolbar" aria-label="Comandi della selezione e degli assi"></div>'+
 '<section id="cadStyle" hidden aria-labelledby="styleTitle"><div class="spread"><b id="styleTitle">Stile solidi</b>'+action('closeStyles','X','Chiudi pannello')+'</div>'+
 '<select id="styleScope" aria-label="Applica stile a"></select><div class="styleChoices">'+
 Object.entries(displayModes).map(([k,name])=>'<button type="button" data-mode="'+k+'">'+name+'</button>').join('')+
 '</div><label for="styleTransparency" class="spread">Trasparenza <output id="styleAmount"></output></label>'+
 '<input type="range" min="0" max="100" step="1" id="styleTransparency">'+
 '<div id="transparencyLevels" hidden>'+[0,25,50,75,100].map(n=>'<button type="button" data-transparency="'+n+'" title="'+(n===0?'Ripristina materiali':n+'% di trasparenza')+'">'+n+'%</button>').join('')+'</div></section>'+
 '<div class="cadBottom"><div class="cadCluster">'+action('multi','BoxSelect','Selezione multipla','Multipla')+
 action('grid','Grid2x2','Mostra o nascondi la griglia','Griglia')+
 action('gridSnap','GridSnap','Scatto alla griglia (F9)','Scatto griglia')+
 action('snap','Magnet','Snap a oggetti e guide','Snap oggetti')+
 orthoButton+'</div><div class="cadCluster">'+units+action('out','Minus','Riduci zoom')+'<button data-act="reset" title="Ripristina zoom">100%</button>'+action('in','Plus','Aumenta zoom')+'</div></div>'+
 '</div><aside id="cadPanel"><div class="cadTabRow">'+Object.entries(tabs).map(([k,[ic,t]])=>'<button data-tab="'+k+'" title="'+t+'">'+glyph(ic,18)+t+'</button>').join('')+'</div>'+
 '<div id="cadInfo"><div class="cadSection" id="cadProps"></div><div class="cadSection" id="cadList"></div></div><div id="cadMore" class="cadSection" hidden></div></aside>'+
 '<div class="cadStatus"><div class="cadHelp"><b id="cadActive"></b><span id="cadTip"></span></div><div class="cadInput"><button id="cadComplete" data-act="done" hidden>Termina</button><label id="cadLabel" for="cadValue">Misura</label><input id="cadValue" type="text" autocomplete="off" placeholder="Misura" maxlength="64"><button data-act="apply" aria-label="Applica misura" title="Applica misura (Invio)">'+glyph('Check',17)+'</button></div></div>'
}
export function info(i){
  if(i.kind==='wall')return lengthText(dist(i.a,i.b))
  if(i.kind==='door'||i.kind==='window'||i.kind==='void')return formatLength(i.w)+' × '+lengthText(i.h)
  if(i.kind==='path')return lengthText(lineLength(i.points))
  if(i.kind==='face')return areaText(planeArea(i.points))
  if(i.kind==='mesh')return i.faces.length+' facce'
  return areaText(area(i.points))
}

function numField(k,label,v){
  const count=k==='sides'
  const value=count?String(v):formatLength(v)
  const suffix=count?'':'<i>'+unit()+'</i>'
  return '<label>'+label+'<span><input type="text" maxlength="24" inputmode="'+(count?'numeric':'text')+'" autocomplete="off" data-prop="'+k+'" value="'+value+'">'+suffix+'</span></label>'
}
function profilo(o){
 const key=o.doorType||o.windowType
 if(!key)return ''
 const material=o.frameFinish
 const color=o.frameColor||infissoColori[(porte.get(key)||finestre.get(key))?.mat]||'#536775'
 const options=['rovere','noce','metallo','intonaco','pietra','marmo'].map(k=>
   '<option value="'+k+'"'+(material===k?' selected':'')+'>'+finishes[k][0]+'</option>').join('')
 const pane=o.windowType?'<label class="cadLeaf">Vetro<select data-prop="paneTone"><option value="clear">Trasparente</option><option value="frosted"'+(o.paneTone?' selected':'')+'>Satinato</option></select></label>':''
 return '<label class="cadLeaf">Materiale<select data-prop="frameFinish"><option value="">Originale</option>'+options+'</select></label>'+
   '<label class="cadLeaf">Colore<input type="color" data-prop="frameColor" value="'+color+'"></label>'+pane
}
function doorLeaf(door){
 const options=[...porte.values()].map(({key,name})=>
   '<option value="'+key+'"'+(key===door.doorType?' selected':'')+'>'+name+'</option>').join('')
 const model='<label class="cadLeaf">Modello<select data-prop="doorType"><option value="">Porta standard</option>'+options+'</select></label>'
 const fields=model+(door.doorType?numField('depth','Profondità',door.depth):'')+profilo(door)
 if(door.doorType==='ed-garage-serranda')return fields
 const choices=[['solid','Piena'],['clear','Vetro trasparente'],['frosted','Vetro satinato']]
 return fields+'<label class="cadLeaf">Anta<select data-prop="glazing">'+choices.map(([key,label])=>
   '<option value="'+key+'"'+((door.glazing||'solid')===key?' selected':'')+'>'+label+'</option>').join('')+'</select></label>'
}
function windowFields(o){
 const options=[...finestre.values()].map(({key,name})=>
   '<option value="'+key+'"'+(key===o.windowType?' selected':'')+'>'+name+'</option>').join('')
 return numField('sill','Davanzale',o.sill)+(o.windowType?numField('depth','Profondità',o.depth):'')+
   '<label class="cadLeaf">Modello<select data-prop="windowType"><option value="">Finestra standard</option>'+options+'</select></label>'+profilo(o)
}
function misureMuro(w,scene,lati=destinazione(scene,[w],new Map())){
 // Misura un solo fianco verticale anche in pianta, sulle testate o quando
 // il rivestimento è destinato a tutto il muro. I raccordi variano per lato.
 const facce=facceMuro(lati,w.id)
 const {clic,interno}=lati.lati.get(w.id)||{}
 const lato=[facce.length===1&&facce[0],clic,interno,'side+'].find(k=>k==='side+'||k==='side-')
 const nome='Faccia '+(lato==='side+'?'destra':'sinistra')+(interno?(interno===lato?' · interna':' · esterna'):'')
 const misura=misuraFaccia(w,lato,scene)
 if(!misura)return '<p>'+nome+' · Nessuna superficie misurabile</p>'
 const riga=(id,titolo,n,u)=>'<dt>'+titolo+'</dt><dd data-wall-measure="'+id+'">'+esc(valoreMisura(n))+' '+u+'</dd>'
 return '<div class="cadWallMeasures" data-side="'+lato+'"><small>'+nome+'</small><dl>'+
   riga('net','Area netta',misura.area,'m²')+
   riga('gross','Vuoto per pieno',misura.grossArea,'m²')+
   riga('perimeter','Perimetro esterno',misura.perimeter,'m')+'</dl></div>'
}
const palette=['#f2ede4','#ffffff','#e0c3a7','#a3b8a2','#a1bbd3','#d18b70']
export function properties(item,defaults,scene,tool,lati){
 let title='Strumento', content='',fields='',desc='',buttons=''
 const list=scene.items,walls=list.filter(i=>i.kind==='wall')
 if(!item){
    const room=tool==='select'?classic(scene):null
    title=room?'Stanza':tools[tool][1]
    if(room){
      fields=numField('L','Larghezza',room.L)+numField('P','Profondità',room.P)+numField('H','Altezza',room.H)+numField('S','Spessore',room.S)
      desc='Misure interne e spessore dei muri'
    }else if(tool==='door'||tool==='window'){
      const d=defaults[tool]
      fields=numField('w','Larghezza',d.w)+numField('h','Altezza',d.h)+(tool==='window'?windowFields(d):doorLeaf(d))
      desc='Tocca un muro, una linea o un solido. Puoi trasformare la parete e inserire il vano insieme.'
    }else if(['paste','grip','line','tape','measure','surface','dim'].includes(tool)){
      desc=tools[tool][3]
    }else if(tool==='poly'){
      fields=numField('sides','Numero di lati',defaults.sides)
    }else if(tool==='guide'){
      fields=numField('distance','Distanza',defaults.distance)
    }else if(tool==='solid'){
      fields=numField('solidHeight','Altezza',defaults.solidHeight)
      desc='Altezza del prossimo solido'
    }else{
      fields=numField('h','Altezza',defaults.h)+numField('t','Spessore',defaults.t)
      desc='Misure dei nuovi muri'
    }
    const l=walls.reduce((a,w)=>a+dist(w.a,w.b),0), floors=list.filter(i=>i.kind==='floor')
    content='<div class="cadTotals"><div><small>Sviluppo muri</small><b>'+lengthText(l)+'</b></div><div><small>Pavimenti</small><b>'+areaText(floors.reduce((a,f)=>a+area(f.points),0))+'</b></div></div>'
 }else{
    title=item.kind==='solid'&&!item.h?'Faccia':names[item.kind]
    desc=info(item)
    if(item.kind==='face')desc+=' · Spingi/Tira per dare spessore.'
    if(item.kind==='path'&&item.points.length>=3){
      const closed=distance3(item.points[0],item.points.at(-1))<1e-6
      buttons=action('makeFace','Square',closed?'Crea faccia dal contorno chiuso':'Unisci gli estremi e crea una faccia',closed?'Crea faccia':'Chiudi faccia')
    }
    const w=item.kind==='wall',opening=['door','window','void'].includes(item.kind)
    if(w)fields+=numField('length','Lunghezza',dist(item.a,item.b))
    if(opening)fields+=numField('w','Larghezza',item.w)
    if('h' in item)fields+=numField('h',item.kind==='floor'?'Spessore':'Altezza',item.h)
    if(w)fields+=numField('t','Spessore',item.t)+numField('z','Quota base',item.z||0)
    if(opening)fields+=numField('at','Centro da inizio',item.at)
    if(w)buttons='<div class="cadOptions">'+toolList('door window opening')+cmd('splitWall','Slice','Dividi muro')+'</div>'
    if(opening){
      fields+=item.kind==='void'?numField('sill','Quota da terra',item.sill):item.kind==='window'?windowFields(item):doorLeaf(item)
      buttons='<div class="cadOptions cadDoor">'+openingControls(item)+'</div>'
      if(item.kind==='void')desc+=' · Vano senza infisso. Puoi mantenerlo vuoto o inserire una porta o finestra su misura.'
      else buttons+='<div class="cadOptions">'+cmd('emptyHole','SquareDashed','Lascia foro vuoto')+'</div>'
      if(scorre(item))desc+=' · Scorrimento verso '+(item.hinge==='end'?'A':'B')
      else if(fissa(item))desc+=' · Vetro fisso'
      else if(solleva(item))desc+=' · Apertura verticale'
      else if(vasistas(item))desc+=' · Cerniere in basso'
      else if(item.kind==='window'&&anteFinestra(item)>1)desc+=' · In pianta l’arco indica l’anta principale.'
    }
    if(item.kind==='solid'||item.kind==='floor'){
      fields+=numField('z','Quota base',item.z||0)
      fields+=numField('sizeX','Ingombro X',extent(item,'x'))+numField('sizeY','Ingombro Y',extent(item,'y'))
    }
    if(!opening&&item.kind!=='path'){
      const samples=item.kind==='floor'?['#dec299','#c9c8c3','#956844']:palette
      buttons+='<div class="cadColors">'+samples.map(c=>'<button title="Finitura '+c+'" data-paint="'+c+'" style="background:'+c+'" aria-pressed="'+(item.color===c)+'"></button>').join('')+'</div>'
    }
    buttons+='<div class="cadEdit">'+(!opening?action('duplicate','Copy','Duplica elemento','Duplica'):'')+action('remove','Trash2','Elimina elemento','Elimina')+'</div>'
 }
 const misure=item?.kind==='wall'?misureMuro(item,scene,lati):''
 return '<div class="spread"><h2>'+title+'</h2>'+(item?action('clear','X','Deseleziona'):glyph(tools[tool][0],21))+'</div>'+content+'<p>'+desc+'</p>'+misure+'<div class="cadFields">'+fields+'</div>'+buttons
}
export function extent(i,k){
 const a=pointsOf(i).map(p=>p[k]);return Math.max(...a)-Math.min(...a)
}
export function hiddenList(s){
 const rows=[],counts={}
 for(const i of s.items){
   const k=i.kind,n=counts[k]=(counts[k]||0)+1
   if(!i.hidden)continue
   const name=esc(i.label||(k==='solid'&&!i.h?'Faccia':names[k])+' '+n)
   rows.push('<button type="button" data-show="'+esc(i.id)+'" title="Mostra '+name+'">'+glyph('Eye',16)+'<span>'+name+'</span><small>Mostra</small></button>')
 }
 return rows.length?'<div class="hiddenRows"><div class="spread"><b>Nascosti ('+rows.length+')</b>'+cmd('showAll','Layers2','Mostra tutto')+'</div>'+rows.join('')+'</div>':''
}
export function layers(scene,sel){
 const counts={}
 function row(i){
   const k=i.kind,n=counts[k]=(counts[k]||0)+1
   const ic=(tools[k]||(k==='void'?tools.opening:null)||[k==='floor'?'Layers2':'Box'])[0]
   return '<button data-id="'+esc(i.id)+'" class="cadItem '+k+'" aria-pressed="'+(sel.has(i.id))+'">'+glyph(ic,16)+'<span>'+esc(i.label||(i.kind==='solid'&&!i.h?'Faccia':names[k])+' '+n)+'</span><small>'+info(i)+'</small></button>'
 }
 const rows=scene.items.map(i=>row(i)+(i.openings||[]).map(row).join('')).join('')
 return '<div class="spread"><h3>Elementi</h3>'+glyph('ListTree',17)+'</div><div class="cadRows">'+(rows||'<p>Usa Stanza o Muro per iniziare.</p>')+'</div>'
}

export function side(tab,s,ids,opts){
 const {groups=[],parts=[],tags=[],marks=[],scenes=[]}=s.meta||{}
 const row=(item,kind,buttons)=>'<div class="orgRow"><button data-org="'+kind+'" data-key="'+item.id+'">'+esc(item.name)+'</button>'+buttons.map(([k,ic,t])=>'<button title="'+t+'" aria-label="'+t+'" data-org="'+k+'" data-key="'+item.id+'">'+glyph(ic,16)+'</button>').join('')+'</div>'
 const list=(items,k,b)=>items.map(g=>row(g,k,typeof b==='function'?b(g):b)).join('')
 if(tab==='colors')return '<h3>Materiali</h3><p>Scegli il campione per Riempi</p><div class="cadFinish">'+cmd('editSample','SwatchBook',ids.length?'Personalizza campione':'Proprietà materiale')+'<small><i style="background:'+(opts.color||finishes[opts.material]?.[1])+'"></i>'+esc(descriviFinitura(opts))+'</small></div>'+cmd('applyMat','PaintBucket','Applica alla selezione')+'<div class="samples">'+Object.entries(finishes).map(([k,[name,c]])=>'<button data-mat="'+k+'" aria-pressed="'+(opts.material===k)+'"><i class="swatch-'+k+'" style="background-color:'+c+'"></i>'+name+'</button>').join('')+'</div><label>Colore personalizzato<input type="color" id="customColor" value="'+(opts.color||finishes[opts.material]?.[1]||'#a7bdc8')+'"></label><p>Le texture complete sono visibili nel rendering.</p>'
 if(tab==='views')return '<h3>Viste e scene</h3><div class="cadOptions">'+cmd('perspective','Focus','Prospettiva')+cmd('walk','Footprints','Cammina')+cmd('section','Slice','Sezione')+cmd('render','Aperture','Rendering')+cmd('scene','Camera','Salva scena')+cmd('shadow','Sun','Ombre')+'</div>'+list(scenes,'scene',[['dropScene','Trash2','Elimina scena']])+'<p>Le scene salvano il piano attivo, la vista, lo zoom, le ombre, la sezione e le categorie nascoste.</p><h3>Viste standard</h3><div class="cadOptions">'+['Nord','Sud','Est','Ovest','Pianta','Isometrica'].map((t,k)=>cmd('view'+k,'Box',t)).join('')+'</div><h3>Ambiente di lavoro</h3>'+cmd('wide','Maximize2','Area estesa')+cmd('axes','Axis3d','Imposta assi')+cmd('preview','Sofa','Vista arredata')
 return '<h3>Selezione · '+ids.length+'</h3><div class="cadOptions">'+cmd('group','Group','Raggruppa')+cmd('ungroup','Ungroup','Separa')+cmd('component','Component','Componente')+cmd('tag','Tag','Nuovo tag')+'</div>'+
 '<h3>Gruppi</h3>'+list(groups,'group',[['editGroup','Pencil','Modifica il contenuto'],['ungroup','Ungroup','Separa']])+
 '<h3>Componenti</h3>'+list(parts,'insert',[['insert','Plus','Inserisci copia collegata'],['dropPart','Trash2','Rimuovi dalla libreria e scollega']])+
 '<p>Seleziona un gruppo con la matita, modifica i singoli elementi e aggiorna tutte le istanze collegate.</p>'+
 '<h3>Categorie e piani</h3>'+cmd('levels','Layers','Livelli')+list(tags,'tag',g=>[['toggle',g.hidden?'EyeOff':'Eye',g.hidden?'Mostra':'Nascondi'],['assign','Plus','Aggiungi selezione'],['dropTag','Trash2','Elimina solo il tag']])+
 '<h3>Quote, guide e misure</h3>'+list(marks.map((a,j)=>({...a,name:({angle:'Angolo',dim:'Quota',guide:'Guida',surface:'Area e perimetro'})[a.type]+' '+(j+1)+(a.source?' · Collegata':a.anchors?' · '+a.anchors.filter(Boolean).length+'/'+a.points.length+' agganci':'')})),'mark',[['dropMark','Trash2','Rimuovi']])+
 '<p>Per aggiungere più elementi usa Maiusc oppure Multipla. I tag nascosti sono esclusi da rendering e computo.</p>'
}
export function paletteMenu(){
 return '<div class="cadPalette"><h3>Strumenti</h3><div>'+Object.keys(tools).filter(k=>!['place','grip','paste','parallel'].includes(k)).map(toolButton).join('')+'</div><h3>Operazioni</h3><div>'+Object.values(topTools).slice(1).join('').replace(/<button data-tool="[^"]+"[\s\S]*?<\/button>/g,'')+cmd('bill','Calculator','Computo')+'</div></div>'
}
