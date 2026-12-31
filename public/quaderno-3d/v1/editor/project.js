import {datiElemento,datiSKP} from './dati-skp.js'
import {preventivoValido} from './preventivo-dati.js'
import {ambientiValidi} from './ambienti-dati.js'
import {facciaCompleta} from './linea-faccia.js'
import {tinte} from './texture-superfici.js'
import {id,validate,toRoom,area,dist} from './geometry.js'
import {checkBase} from './base-pdf.js'
import {planeArea} from './kernel.js'

export const finishes={
  intonaco:['Intonaco','#f2ede4'],cemento:['Cemento','#afbbc1'],mattone:['Mattone','#bc715b'],
  rovere:['Rovere','#dec299'],noce:['Noce','#956844'],pietra:['Pietra','#c9c8c3'],
  marmo:['Marmo','#e9e7e4'],vetro:['Vetro','#a3d8e6'],metallo:['Metallo','#8e9ba8'],
  tegole:['Tegole','#ba5934'],erba:['Erba','#799961'],...tinte
}
export const pointsOf=i=>i.kind==='wall'?[i.a,i.b]:i.kind==='mesh'?i.vertices:i.points
// Nei disegni salvati prima delle linee 3D i vertici hanno solo x e y.
export const distance3=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,(b.z??0)-(a.z??0))
export const lineLength=pts=>pts.reduce((sum,p,k)=>k?sum+distance3(pts[k-1],p):0,0)
// Le revisioni condividono solo la sorgente JPEG, validata e immutabile.
export function copy(o){
 if(!o?.underlay)return structuredClone(o)
 const next=structuredClone({...o,underlay:{...o.underlay,source:null}})
 next.underlay.source=o.underlay.source
 return next
}
export function sameScene(a,b){
 if(a.underlay?.source!==b.underlay?.source)return false
 const small=s=>s.underlay?{...s,underlay:{...s.underlay,source:null}}:s
 return JSON.stringify(small(a))===JSON.stringify(small(b))
}
export const number=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b
const text=(t,len)=>typeof t==='string'&&t.trim()&&t.length<=len&&!/[\u0000-\u001f]/.test(t)
const key=k=>typeof k==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(k)&&!Object.hasOwn(Object.prototype,k)
const obj=o=>o&&typeof o==='object'&&!Array.isArray(o)
const plain=(o,k)=>obj(o)&&Object.keys(o).every(t=>k.includes(t))
const pt=p=>plain(p,['x','y'])&&number(p.x,-200,200)&&number(p.y,-200,200)
const vec=p=>plain(p,['x','y','z'])&&number(p.x,-200,200)&&number(p.y,-200,200)&&number(p.z,-200,200)
const list=(l,max)=>Array.isArray(l)&&l.length<=max
// Le superfici e le linee importate possono essere numerose e leggere.
// Restano separati il limite per gli elementi parametrici e il costo geometrico.
export const maxElementi=5000
const maxParametrici=640
export function spazioMuri(scene){
 const n=scene.items.filter(i=>['wall','solid','floor'].includes(i.kind)).length
 return Math.max(0,Math.min(maxElementi-scene.items.length,maxParametrici-n))
}
const exact=(xs,ids,empty=false)=>list(xs,maxElementi)&&(empty||xs.length>0)&&xs.every(x=>ids.has(x))&&new Set(xs).size===xs.length
const complexity='Progetto troppo complesso. Salva un gruppo in un file separato.'
function validDisplay(i){
 const d=i.display
 return plain(d,['mode','opacity'])&&typeof d.mode==='string'&&
   (canStyle(i)?Object.hasOwn(displayModes,d.mode):canTransparency(i)&&d.mode==='transparent')&&
   Number.isInteger(d.opacity)&&number(d.opacity,0,100)
}
// Il formato di posa è in metri, indipendente dall'ingombro dell'elemento.
const finishFields=['width','height','joint','grout','angle','layout']
const color=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)
const validMaterial=i=>!('material'in i)||(typeof i.material==='string'&&Object.hasOwn(finishes,i.material))
export function validFinish(f){
 return plain(f,finishFields)&&Object.keys(f).length===finishFields.length&&
   number(f.width,.01,20)&&number(f.height,.01,20)&&
   number(f.joint,0,.05)&&f.joint<Math.min(f.width,f.height)&&
   color(f.grout)&&
   number(f.angle,0,360)&&f.angle<360&&
   ['original','straight','half','third','herringbone'].includes(f.layout)
}
const opposite={'side+':'side-','side-':'side+',a:'b',b:'a',top:'top',reveal:'reveal'}
function validCoating(face,allowBand=false){
 return plain(face,allowBand?['color','material','finish','band']:['color','material','finish'])&&
   Object.hasOwn(face,'color')&&color(face.color)&&validMaterial(face)&&
   (!('finish'in face)||validFinish(face.finish))
}
// Estremi della proiezione dei quattro angoli del fianco sulla normale.
// Se dopo un taglio rimangono meno di 1 mm da un lato, il tratto conserva
// la sola finitura opposta. Lo stesso criterio vale per i disegni caricati.
export function fasciaUnica({nx,nz,d},lunghezza,altezza){
 const x=nx*lunghezza,z=nz*altezza
 const min=Math.min(0,x)+Math.min(0,z),max=Math.max(0,x)+Math.max(0,z)
 if(d<min+.001-1e-12)return 'upper'
 if(d>max-.001+1e-12)return 'lower'
 return null
}
function coatingIssue(w){
 const invalid='Rivestimento della faccia del muro non valido.'
 if(w.kind!=='wall'||!plain(w.coatings,Object.keys(opposite))||!Object.keys(w.coatings).length)return invalid
 for(const [side,face] of Object.entries(w.coatings)){
   const flank=side==='side+'||side==='side-'
   if(!validCoating(face,flank))return invalid
   if(!Object.hasOwn(face,'band'))continue
   const b=face.band
   if('cuts'in Object(b)){
     if(!list(b.cuts,15)||!b.cuts.length||!pt(w.a)||!pt(w.b)||!Number.isFinite(w.h))return invalid
     const ids=['lower','upper']
     for(const [j,t] of b.cuts.entries()){
       if(!plain(t,['height','line','upper','region'])||!ids.includes(t.region))return invalid
       const {region,...taglio}=t
       if(!region||coatingIssue({kind:'wall',a:w.a,b:w.b,h:w.h,coatings:{[side]:{color:face.color,band:taglio}}}))return invalid
       ids.push('r'+j)
     }
   }
   if(!plain(b,['height','line','upper','cuts'])||!Object.hasOwn(b,'upper')||!validCoating(b.upper)||
      Object.hasOwn(b,'line')===Object.hasOwn(b,'height'))return invalid
   if(Object.hasOwn(b,'line')){
     const line=b.line
     if(!plain(line,['nx','nz','d'])||Object.keys(line).length!==3||
        ![line.nx,line.nz,line.d].every(Number.isFinite)||Math.abs(Math.hypot(line.nx,line.nz)-1)>1e-8||
        !pt(w.a)||!pt(w.b)||!Number.isFinite(w.h))return invalid
     if(fasciaUnica(line,dist(w.a,w.b),w.h))
       return 'Sposta o rimuovi la linea di divisione. Lascia almeno 1 mm di muro da ogni lato.'
   }else if(!Number.isFinite(w.h)||!number(b.height,.001,w.h-.001))
     return 'Sposta o rimuovi la linea di divisione. Lascia almeno 1 mm di muro sopra e sotto.'
   if(b.cuts){
     const zone=facciaCompleta(dist(w.a,w.b),w.h,face)
     if(zone.length!==b.cuts.length+2||zone.some(z=>area(z.points.map(({x,z})=>({x,y:z})))<1e-7))
       return 'La linea deve attraversare la zona selezionata.'
   }
 }
 return ''
}
// Rigenerando la stanza si può invertire l'asse A → B dello stesso muro.
// In tal caso cambiano nome sia i due fianchi che le due testate.
export function copyCoatings(coatings,reversed=false,oldLength){
 const result=copy(coatings)
 if(!reversed)return result
 return Object.fromEntries(Object.entries(result).map(([k,v])=>{
   if(!v.band)return [opposite[k],v]
   for(const t of [v.band,...(v.band.cuts||[])])if(t.line){
     // Lo stesso punto della faccia ha ascissa precedente L − x.
     if(!Number.isFinite(oldLength))throw Error('Manca la lunghezza del muro da invertire.')
     const {nx,nz,d}=t.line
     t.line={nx:-nx||0,nz,d:d-nx*oldLength}
   }
   return [opposite[k],v]
 }))
}
function base(i){
 const item={...i}
 for(const k of ['material','finish','coatings','strata','z','label','display','hidden','phase','skp'])delete item[k]
 // Il formato geometrico classico deve continuare a controllare ogni altro
 // campo dei vani. Lo stile, già verificato a parte, non cambia le misure.
 if(item.kind==='wall'&&list(item.openings,30)&&item.openings.some(o=>obj(o)&&'display'in o)){
   item.openings=item.openings.map(o=>{
     if(!obj(o)||!('display'in o))return o
     const opening={...o}
     delete opening.display
     return opening
   })
 }
 return item
}
export function classic(s){
 if(s.meta?.storeys?.length>1||s.items.length!==5||s.items.some(i=>i.z||i.kind==='mesh'||i.kind==='path'||i.kind==='face'))return null
 return toRoom({name:s.name,items:s.items.map(base)})
}
function checkItems(s,ids){
 if(!list(s.items,maxElementi))return complexity
 let n=0,parametrici=0
 function unique(keyId){
   if(!key(keyId)||ids.has(keyId))return false
   ids.add(keyId);return true
 }
 for(const i of s.items){
   if(!obj(i)||!unique(i.id)||!color(i.color))return 'Nome, colore o identificativo non valido.'
   if(('label'in i&&!text(i.label,70))||!validMaterial(i))return 'Finitura non valida.'
   if('finish'in i&&(!['wall','floor','solid','face','mesh'].includes(i.kind)||!validFinish(i.finish)))return 'Formato, fuga o posa del materiale non validi.'
   if('strata'in i){
     const layers=i.strata
     if(!['wall','floor'].includes(i.kind)||!list(layers,12)||!layers.length||
       layers.some(l=>!plain(l,['ratio','color','material'])||!number(l.ratio,1e-6,1)||!color(l.color)||!l.material||!validMaterial(l))||
       Math.abs(layers.reduce((n,l)=>n+l.ratio,0)-1)>1e-9)return 'Verifica gli strati e lo spessore totale.'
   }
   if('coatings'in i){
     const issue=coatingIssue(i)
     if(issue)return issue
   }
   if('z'in i&&(!['floor','solid','wall'].includes(i.kind)||!number(i.z,-100,100)))return 'Quota di base fuori intervallo.'
   if('hidden' in i&&typeof i.hidden!=='boolean')return 'Visibilità non valida.'
   if('phase'in i&&i.phase!=='demo'&&i.phase!=='new')return 'Fase di lavoro non valida.'
   if('display'in i&&!validDisplay(i))return 'Stile dell’elemento non valido.'
   if(i.kind==='wall'&&list(i.openings,30)&&i.openings.some(o=>obj(o)&&'display'in o&&!validDisplay(o)))
     return 'Trasparenza del vano non valida.'
   if('skp'in i&&!datiElemento(i.skp))return 'Riferimenti SketchUp non validi.'
   const b=base(i)
   if(i.kind==='face'){
     if(!plain(b,['kind','points','color','id'])||!list(i.points,256)||i.points.length<3||!i.points.every(vec))return 'Contorno 3D non valido.'
     try{planeArea(i.points)}catch(e){return e.message}
     n+=i.points.length
   }else if(i.kind==='path'){
     if(!plain(b,['kind','points','color','id'])||!list(i.points,512)||i.points.length<2||!i.points.every(p=>pt(p)||vec(p))||i.points.some((p,k)=>k&&distance3(p,i.points[k-1])<1e-6))return 'Traccia non valida. Allontana i punti consecutivi.'
     n+=i.points.length
   }else if(i.kind==='mesh'){
     if(!plain(b,['kind','vertices','faces','color','id'])||!list(i.vertices,2048)||i.vertices.length<4||!i.vertices.every(vec)||
       !list(i.faces,2048)||i.faces.length<4||!i.faces.every(f=>list(f,256)&&f.length>=3&&new Set(f).size===f.length&&f.every(j=>Number.isInteger(j)&&j>=0&&j<i.vertices.length)))return 'Geometria del solido non valida o troppo complessa.'
     n+=i.vertices.length+i.faces.reduce((sum,f)=>sum+f.length,0)
   }else{
     if(++parametrici>maxParametrici)return complexity
     const issue=validate({name:s.name,items:[b.kind==='solid'&&b.h===0?{...b,h:.02}:b]})
     if(issue)return issue
     for(const o of (i.openings||[]))if(!unique(o.id))return 'Apertura ripetuta.'
     n+=i.kind==='wall'?4+i.openings.length*16:i.points.length
   }
   if(n>96000)return complexity
 }
 return ''
}

const index=k=>Number.isInteger(k)&&number(k,0,2047)
function sourceOK(r){
 return plain(r,['id','face'])&&key(r.id)&&
   (index(r.face)||['side+','side-','a','b','top'].includes(r.face))
}
function anchorOK(r){
 return r===null||plain(r,['id','i','j','t'])&&key(r.id)&&index(r.i)&&
   (!('j'in r)&&!('t'in r)||index(r.j)&&r.i!==r.j&&number(r.t,0,1))
}

export function check(s){
 if(!plain(s,['name','items','meta','underlay'])||!text(s.name,90))return 'Il disegno deve avere un nome valido.'
 if('underlay'in s){
   const problem=checkBase(s.underlay)
   if(problem)return problem
   if(s.underlay.storey&&(!list(s.meta?.storeys,80)||!s.meta.storeys.some(l=>l?.id===s.underlay.storey)))
     return 'Il piano della pianta PDF non esiste.'
   if(s.underlay.tag&&(!list(s.meta?.tags,80)||!s.meta.tags.some(t=>t?.id===s.underlay.tag)))
     return 'La categoria della pianta PDF non esiste.'
 }
 const ids=new Set(),issue=checkItems(s,ids)
 if(issue||!('meta'in s))return issue
 const m=s.meta
 if(!plain(m,['groups','tags','marks','scenes','parts','prices','storeys','activeStorey','demoUnit','measureRules','rooms','estimate','skp']))return 'Dati di progetto non supportati.'
 if('skp'in m&&!datiSKP(m.skp,s.items))return 'Catalogo SketchUp non valido.'
 if('measureRules'in m){
   const r=m.measureRules
   if(!plain(r,['mode','limit','reveals'])||!['net','gross','limit'].includes(r.mode)||
      !number(r.limit,.0001,10000)||!['deducted','all','none'].includes(r.reveals))return 'Criteri di misurazione non validi.'
 }
 if('demoUnit'in m&&!['m2','m3'].includes(m.demoUnit))return 'Unità di demolizione non valida.'
 const primary=new Set(s.items.map(i=>i.id)),used=new Set()
 const invalid='Verifica gruppi, tag e componenti del disegno.'
 if(!list(m.groups,320)||!list(m.tags,80)||!list(m.marks,512)||!list(m.scenes,60)||!list(m.parts,60))return invalid
 const names=new Set()
 for(const entry of [...m.parts,...m.groups,...m.tags,...m.scenes]){
   if(!obj(entry)||!key(entry.id)||names.has(entry.id)||!text(entry.name,70))return invalid
   names.add(entry.id)
 }
 for(const part of m.parts){
    if(!plain(part,['id','name','items'])||!part.items?.length||checkItems(part,new Set()))return invalid
 }
 for(const g of m.groups){
   if(!plain(g,['id','name','ids','component','angle','scale'])||!exact(g.ids,primary)||g.ids.some(k=>used.has(k))||
     (g.component!==null&&!m.parts.some(t=>t.id===g.component))||!number(g.angle,-100000,100000)||!number(g.scale,.0001,10000))return invalid
   g.ids.forEach(k=>used.add(k))
 }
 if('storeys'in m||'activeStorey'in m){
   if(!list(m.storeys,80)||!m.storeys.length||!key(m.activeStorey))return 'Indica un piano attivo e da 1 a 80 piani.'
   const assigned=new Map()
   for(const level of m.storeys){
     if(!plain(level,['id','name','z','ids','hidden'])||!key(level.id)||names.has(level.id)||!text(level.name,70)||
       typeof level.hidden!=='boolean'||!list(level.ids,maxElementi))return 'Verifica nome, identificativo e visibilità dei piani.'
     if(!number(level.z,-200,200))return 'Indica una quota del piano compresa tra −200 e 200 m.'
     names.add(level.id)
     for(const k of level.ids){
       if(!primary.has(k)||assigned.has(k))return 'Elemento assente o ripetuto nei piani.'
       assigned.set(k,level.id)
     }
   }
   if(!m.storeys.some(l=>l.id===m.activeStorey&&!l.hidden))return 'Il piano attivo deve esistere ed essere visibile.'
   // Gli elementi ancora in anteprima appartengono al piano di lavoro.
   for(const g of m.groups)if(new Set(g.ids.map(k=>assigned.get(k)??m.activeStorey)).size>1)
     return 'Tutti gli elementi di un gruppo devono stare sullo stesso piano.'
 }
 for(const t of m.tags)if(!plain(t,['id','name','ids','hidden'])||!exact(t.ids,primary,!!m.storeys||!!m.skp)||typeof t.hidden!=='boolean')return invalid
 const markIds=new Set(m.marks.filter(a=>a?.type!=='surface').map(a=>a?.id))
 for(const a of m.marks){
   if(a?.type==='surface'){
     if(!plain(a,['id','type','points','area','perimeter','grossArea','storey','source'])||!key(a.id)||ids.has(a.id)||markIds.has(a.id)||
        ('source'in a&&!sourceOK(a.source))||
        ('storey'in a&&!m.storeys?.some(l=>l.id===a.storey))||
        !list(a.points,1)||a.points.length!==1||!vec(a.points[0])||
        !number(a.area,0,1e6)||!a.area||!number(a.perimeter,0,2e6)||!a.perimeter||
        ('grossArea'in a&&(!number(a.grossArea,a.area,1e6)||a.grossArea<=a.area)))
       return 'Testo di area e perimetro non valido.'
     markIds.add(a.id)
     continue
   }
   if(!plain(a,['id','type','points','offset','anchors'])||!key(a.id)||!['guide','dim','angle'].includes(a.type)||
      !list(a.points,3)||a.points.length!==(a.type==='angle'?3:2)||
      ('anchors'in a&&(a.type==='guide'||!list(a.anchors,3)||a.points.length!==a.anchors.length||
       !a.anchors.some(Boolean)||!a.anchors.every(anchorOK)))||
      !a.points.every(p=>pt(p)||a.type==='guide'&&vec(p))||
      a.type==='guide'&&distance3(...a.points)===0||!number(a.offset,-300,300))return 'Quota o guida non valida.'
 }
 for(const f of m.scenes){
   if(!plain(f,['id','name','plan','az','el','unit','center','dx','dy','width','height','hidden','cut','section','sun','storey'])||
     ('storey'in f&&!m.storeys?.some(l=>l.id===f.storey))||
     !vec(f.center)||!number(f.az,-1e5,1e5)||!number(f.el,.1,1.56)||!number(f.unit,.1,2000)||!number(f.dx,-1e7,1e7)||!number(f.dy,-1e7,1e7)||
     !number(f.width,1,20000)||!number(f.height,1,20000)||!list(f.hidden,80)||!f.hidden.every(key)||[f.plan,f.cut].some(b=>typeof b!=='boolean')||
     !(f.section===null||number(f.section,-100,100))||!(f.sun===null||number(f.sun,-10,10)))return 'Parametri della vista non validi.'
 }
 if('estimate'in m&&!preventivoValido(m.estimate))return 'Preventivo non valido.'
 if('rooms'in m&&!ambientiValidi(m.rooms))return 'Dati degli ambienti non validi.'
 if(!obj(m.prices)||Object.keys(m.prices).length>512||Object.entries(m.prices).some(([k,p])=>!key(k)||!/^[a-z][a-z0-9_]{0,62}$/.test(k)||!number(p,0,9999999.99)))return 'Prezzi unitari non validi.'
 return ''
}
export function meta(s){
 return s.meta??(s.meta={groups:[],tags:[],marks:[],scenes:[],parts:[],prices:{}})
}
export function cleanup(s){
 if(!s.meta)return s
 const keys=new Set(s.items.map(i=>i.id))
 const prune=g=>({...g,ids:g.ids.filter(x=>keys.has(x))})
 s.meta.groups=s.meta.groups.map(prune).filter(g=>g.ids.length)
 s.meta.tags=s.meta.tags.map(prune).filter(t=>t.ids.length||s.meta.storeys||s.meta.skp||t.id===s.underlay?.tag)
 if(s.meta.storeys)s.meta.storeys=s.meta.storeys.map(prune)
 return s
}
export const displayModes={materials:'Materiali',shaded:'Ombreggiato',mono:'Monocromatico',hidden:'Linee nascoste',wire:'Solo spigoli',xray:'Raggi X',transparent:'Trasparente'}
export const canStyle=i=>['solid','mesh','face'].includes(i.kind)
export const canTransparency=i=>!!i&&(canStyle(i)||['wall','floor','door','window'].includes(i.kind))
export function transparencyItems(scene){
 return scene.items.flatMap(i=>i.kind==='wall'?[i,...i.openings]:[i]).filter(canTransparency)
}

// L'utente indica la trasparenza, il formato salva l'opacità. I vani
// appartengono al muro ma sono selezionabili ciascuno con il proprio id.
export function withTransparency(scene,ids,percent){
 if(!Number.isInteger(percent)||!number(percent,0,100))throw Error('Indica una trasparenza intera da 0 a 100%.')
 const opacity=100-percent
 function update(i){
   if(!canTransparency(i)||!ids.has(i.id))return i
   if(percent===0){
     if(!('display'in i))return i
     const next={...i}
     delete next.display
     return next
   }
   if(i.display?.mode==='transparent'&&i.display.opacity===opacity)return i
   return {...i,display:{mode:'transparent',opacity}}
 }
 const items=scene.items.map(i=>{
   const next=update(i)
   if(i.kind!=='wall'||!i.openings.some(o=>ids.has(o.id)))return next
   const openings=i.openings.map(update)
   return openings.some((o,j)=>o!==i.openings[j])?{...next,openings}:next
 })
 return items.some((i,j)=>i!==scene.items[j])?{...scene,items}:scene
}
export function withDisplay(s,ids,mode,opacity){
 if(!Object.hasOwn(displayModes,mode)||!Number.isInteger(opacity)||opacity<0||opacity>100)throw Error('Stile non valido.')
 return {...s,items:s.items.map(i=>{
   if(!canStyle(i)||!ids.has(i.id))return i
   const next={...i}
   if(mode==='materials')delete next.display
   else next.display={mode,opacity}
   return next
 })}
}
export function visible(s,includeHidden=false,building=false){
 const hidden=new Set(s.meta?.tags.filter(t=>t.hidden).flatMap(t=>t.ids))
 for(const level of s.meta?.storeys||[]){
   if(level.hidden||(!building&&!includeHidden&&level.id!==s.meta.activeStorey))
     for(const k of level.ids)hidden.add(k)
 }
 if(!includeHidden)for(const i of s.items)if(i.hidden)hidden.add(i.id)
 const pdf=s.underlay
 const hidePDF=pdf?.storey&&pdf.storey!==s.meta?.activeStorey||
   pdf?.tag&&s.meta?.tags.some(t=>t.id===pdf.tag&&t.hidden)
 const hideMark=a=>a.type==='surface'&&a.storey&&a.storey!==s.meta.activeStorey
 const hideMarks=!building&&!includeHidden&&s.meta?.marks?.some(hideMark)
 if(!hidden.size&&!hidePDF&&!hideMarks)return s
 const state={...s}
 if(hidden.size)state.items=s.items.filter(i=>!hidden.has(i.id))
 if(hidePDF)delete state.underlay
 if(hideMarks)state.meta={...s.meta,marks:s.meta.marks.filter(a=>!hideMark(a))}
 return state
}
export function center(items){
 const b=[Infinity,Infinity,-Infinity,-Infinity]
 for(const i of items)for(const p of pointsOf(i)){
   b[0]=Math.min(b[0],p.x);b[1]=Math.min(b[1],p.y);b[2]=Math.max(b[2],p.x);b[3]=Math.max(b[3],p.y)
 }
 return items.length?{x:(b[0]+b[2])/2,y:(b[1]+b[3])/2}:{x:0,y:0}
}
export function transform(items,{x=0,y=0,z=0,angle=0,scale=1,origin=center(items)}){
 const c=Math.cos(angle)*scale,d=Math.sin(angle)*scale
 if(z&&items.some(i=>i.kind==='wall'))throw Error('I muri restano sul piano di base. Escludili per spostare la selezione in altezza.')
 for(const i of items){
   for(const p of pointsOf(i)){
     const a=p.x-origin.x,b=p.y-origin.y
     p.x=origin.x+x+c*a-d*b;p.y=origin.y+y+d*a+c*b
     if(i.kind==='mesh'||i.kind==='face'||(i.kind==='path'&&(z||'z'in p)))p.z=(p.z??0)*scale+z
   }
   if(['solid','floor','wall'].includes(i.kind)&&(z||i.z))i.z=(i.z||0)*scale+z
   if('h'in i)i.h*=scale
   if(i.kind==='wall'){
     i.t*=scale
     // La linea segue la scala geometrica, formati e fughe restano reali.
     if(scale!==1&&i.coatings){
       i.coatings={...i.coatings}
       for(const [side,face] of Object.entries(i.coatings))if(face.band){
         const band=copy(face.band)
         for(const t of [band,...(band.cuts||[])]){
           if(t.line)t.line.d*=scale
           else t.height*=scale
         }
         i.coatings[side]={...face,band}
       }
     }
     if('cutA'in i){i.cutA*=scale;i.cutB*=scale}
     for(const o of i.openings){
       for(const k of ['w','h','at','sill'])o[k]*=scale
       if(o.windowType||o.doorType)o.depth*=scale
     }
   }
 }
 return items
}
export function fresh(items){
 const out=copy(items)
 for(const i of out){i.id=id();for(const o of i.openings||[])o.id=id()}
 return out
}
export const group=(s,ids,name,component=null)=>{
 const g={id:id(),name,ids:[...ids],component,angle:0,scale:1}
 const m=meta(s);m.groups=m.groups.filter(k=>!k.ids.some(x=>g.ids.includes(x)));m.groups.push(g)
 return g
}
export function symbol(items,name){
 const c=center(items)
 return {id:id(),name,items:transform(fresh(items),{x:-c.x,y:-c.y})}
}
export function replacePart(s,part){
 const m=meta(s)
 const old=m.parts.find(p=>p.id===part.id)
 if(!old)throw Error('Componente non trovato.')
 old.items=part.items
 for(const g of m.groups.filter(g=>g.component===part.id)){
   const current=s.items.filter(i=>g.ids.includes(i.id)),pos=center(current)
   const next=transform(fresh(part.items),{angle:g.angle,scale:g.scale,origin:{x:0,y:0}})
   const c=center(next);transform(next,{x:pos.x-c.x,y:pos.y-c.y})
   // La fase appartiene alla singola istanza, anche aggiornando la geometria.
   const uniform=current.every(i=>i.phase===current[0].phase)
   next.forEach((item,k)=>{
     const phase=current[uniform?0:k]?.phase
     if(phase)item.phase=phase
     else delete item.phase
   })
   // Le istanze collegate possono trovarsi anche su piani diversi da quello attivo.
   for(const t of [...m.tags,...(m.storeys||[])])if(t.ids.some(k=>g.ids.includes(k)))t.ids.push(...next.map(i=>i.id))
   s.items=s.items.filter(i=>!g.ids.includes(i.id)).concat(next);g.ids=next.map(i=>i.id)
 }
 return cleanup(s)
}
export function surface(pts,h=0){
 if(pts.length<3||area(pts)<1e-5)throw Error('Per creare una faccia servono almeno tre vertici non allineati.')
 const z=pts[0].z??0
 if(pts.some(p=>Math.abs((p.z??0)-z)>1e-6))throw Error('Usa punti alla stessa quota per creare una faccia orizzontale.')
 return {kind:'solid',id:id(),h,...(z?{z}:{}),points:pts.map(({x,y})=>({x,y})),color:'#c6d6e0'}
}
export function path(pts){
 return {kind:'path',id:id(),points:pts.map(({x,y,z=0})=>z===0?{x,y}:{x,y,z}),color:'#124d76'}
}
// Mantieni il formato delle facce orizzontali. Non proiettare su XY
// i contorni verticali, la loro area in pianta sarebbe nulla.
export function closedLine(pts){
 const points=pts.map(({x,y,z=0})=>({x,y,z}))
 if(points.length>2&&distance3(points[0],points.at(-1))<1e-6)points.pop()
 if(points.length<3)throw Error('Indica almeno tre vertici.')
 if(points.length<=60&&points.every(p=>Math.abs(p.z-points[0].z)<=1e-6)){
   const face=surface(points)
   const issue=check({name:'Faccia',items:[face]})
   if(issue)throw Error(issue)
   return face
 }
 if(points.length>256)throw Error('Per una faccia 3D usa fino a 256 vertici.')
 planeArea(points)
 return {kind:'face',id:id(),points,color:'#abc7dc'}
}

// Sostituisci solo i lati usati dal contorno. Conserva le appartenenze
// senza duplicare nel computo il perimetro come insieme di linee aperte.
export function replaceContour(scene,{face,ids,rest=[],created=[{item:face,source:null}]}){
 const split=new Set(created.map(c=>c.source).filter(Boolean)),used=new Set([...ids,...split])
 const items=visible(scene).items.filter(i=>used.has(i.id))
 if(!used.size||items.length!==used.size||items.some(i=>split.has(i.id)?
    i.kind!=='face'&&!(i.kind==='solid'&&i.h===0):i.kind!=='path'))
   throw Error('Scegli linee e facce visibili sullo stesso piano.')
 for(const g of scene.meta?.groups||[]){
   const count=g.ids.filter(k=>used.has(k)).length
   if(count&&count!==used.size)throw Error('Scegli linee dello stesso gruppo.')
 }
 const next=copy(scene)
 next.items=next.items.filter(i=>!used.has(i.id))
 next.items.push(...rest.map(r=>r.item),...created.map(c=>c.item))
 if(next.meta){
   for(const group of [...next.meta.groups,...next.meta.tags,...(next.meta.storeys||[])]){
     if(group.ids.some(k=>used.has(k))){
       const grouped=next.meta.groups.includes(group)
       const extra=rest.filter(r=>r.source?group.ids.includes(r.source):grouped)
       const made=created.filter(c=>grouped||group.ids.includes(c.source)||(c.paths??ids).some(k=>group.ids.includes(k)))
       group.ids=[...group.ids.filter(k=>!used.has(k)),...extra.map(r=>r.item.id),...made.map(c=>c.item.id)]
     }
   }
 }
 return next
}
export function rectify(a,b,c=null){
 if(!c)return [a,{x:b.x,y:a.y},b,{x:a.x,y:b.y}]
 const length=dist(a,b)
 if(length<.0001)throw Error('Il primo lato è troppo corto.')
 const u=(b.x-a.x)/length,v=(b.y-a.y)/length,t=(c.y-a.y)*u-(c.x-a.x)*v
 return [a,b,{x:b.x-t*v,y:b.y+t*u},{x:a.x-t*v,y:a.y+t*u}]
}
export function circle(a,b,n=48){
 if(!Number.isInteger(n)||n<3||n>60)throw Error('Indica da 3 a 60 lati.')
 const r=dist(a,b),angle=Math.atan2(b.y-a.y,b.x-a.x)
 return Array.from({length:n},(_,i)=>({x:a.x+r*Math.cos(angle+2*Math.PI*i/n),y:a.y+r*Math.sin(angle+2*Math.PI*i/n)}))
}
export function arc(a,b,p){
 const dx=b.x-a.x,dy=b.y-a.y,x=p.x-a.x,y=p.y-a.y,D=2*(dx*y-dy*x)
 if(Math.abs(D)<1e-7)throw Error('Sposta il terzo punto fuori dalla corda dell’arco.')
 const u=dx*dx+dy*dy,v=x*x+y*y
 const center={x:a.x+(u*y-v*dy)/D,y:a.y+(v*dx-u*x)/D}
 const tau=Math.PI*2,polar=i=>Math.atan2(i.y-center.y,i.x-center.x)
 const start=polar(a),end=(polar(b)-start+tau)%tau,mid=(polar(p)-start+tau)%tau
 const sweep=mid<end?end:end-tau,r=dist(a,center),n=Math.max(8,Math.ceil(Math.abs(sweep)*9))
 const points=Array.from({length:n+1},(_,i)=>({x:center.x+r*Math.cos(start+sweep*i/n),y:center.y+r*Math.sin(start+sweep*i/n)}))
 points[0]=a;points[n]=b;return points
}
export function angleAt(a,b,c){
 return Math.acos(Math.max(-1,Math.min(1,((a.x-b.x)*(c.x-b.x)+(a.y-b.y)*(c.y-b.y))/(dist(a,b)*dist(b,c)||1))))*180/Math.PI
}
