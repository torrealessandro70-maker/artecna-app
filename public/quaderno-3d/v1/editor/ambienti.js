import {dist,area} from './geometry.js'
import {finishes,meta,visible} from './project.js'
import {storeys} from './livelli.js'
import {inVista} from './fasi.js'
import {zoneFaccia} from './linea-faccia.js'
import {vaniChiusi,contiene} from './ambienti-contorni.js'
import {ambientiValidi} from './ambienti-dati.js'

const eps=1e-8
const somma=(items,field)=>items.reduce((sum,i)=>sum+i[field],0)
const formato=n=>Number((n*100).toFixed(3)).toString().replace('.',',')
const centesimi=n=>Math.round((n+Number.EPSILON)*100)/100
function materiale(i){
  if(!i)return ''
  const nome=finishes[i.material]?.[0]
  const colore=nome&&finishes[i.material][1]===i.color?'':i.color
  const formatoPosa=i.finish?formato(i.finish.width)+' × '+formato(i.finish.height)+' cm':''
  return [nome,colore,formatoPosa].filter(Boolean).join(' · ')
}

// Le coordinate si riferiscono all'asse di ciascun muro. Al netto del vano
// si sottrae solo la porzione che appartiene al lato visibile nella stanza.
function parete({wall:w,a,b,side},height){
  const length=dist(a,b),h=Math.min(w.h,height),gross=length*h
  const flank=side.startsWith('side'),coat=w.coatings?.[side]||w
  const L=dist(w.a,w.b)
  const local=p=>((p.x-w.a.x)*(w.b.x-w.a.x)+(p.y-w.a.y)*(w.b.y-w.a.y))/L
  let left=0,right=length,net=gross,skirting=length
  if(flank){
    left=Math.min(local(a),local(b))
    right=left+length
  }
  const parts=new Map(),openings=[]
  function ripartisci(x0,x1,z0,z1,sign){
    const rect=[{x:x0,z:z0},{x:x1,z:z0},{x:x1,z:z1},{x:x0,z:z1}]
    for(const {points,finish} of zoneFaccia(rect,coat)){
      const key=['wall',finish.material,finish.color,finish.finish?.width,finish.finish?.height].join(':')
      if(!parts.has(key))parts.set(key,{key,finish:materiale(finish),quantity:0})
      parts.get(key).quantity+=sign*area(points.map(({x,z})=>({x,y:z})))
    }
  }
  ripartisci(left,right,0,h,1)
  if(flank)for(const o of w.openings){
    const x0=Math.max(left,o.at-o.w/2),x1=Math.min(right,o.at+o.w/2)
    const z0=o.sill,z1=Math.min(h,o.sill+o.h)
    if(x1-x0<=eps||z1-z0<=eps)continue
    const width=x1-x0,opening=width*(z1-z0)
    net-=opening
    if(z0<=eps)skirting-=width
    openings.push({id:o.id,kind:o.kind,width,area:opening})
    ripartisci(x0,x1,z0,z1,-1)
  }
  return {id:w.id,label:w.label,side,a,b,length,height:h,gross,net:Math.max(0,net),
    skirting:Math.max(0,skirting),openings,parts:[...parts.values()].filter(p=>p.quantity>eps)}
}

function quota(path){
  // L'altezza prevalente per sviluppo evita che una spalletta bassa
  // determini il soffitto. In caso di differenze la scheda lo segnala.
  const heights=new Map()
  for(const {wall:w,a,b} of path)heights.set(w.h,(heights.get(w.h)||0)+dist(a,b))
  return [...heights].sort(([a,x],[b,y])=>Math.abs(x-y)<eps?b-a:y-x)[0][0]
}

function interno(path,holes){
  // Il baricentro geometrico potrebbe cadere nel vuoto di un ambiente a U.
  const pts=path.map(e=>e.a)
  const mean={x:somma(pts,'x')/pts.length,y:somma(pts,'y')/pts.length}
  if(contiene(pts,mean)&&!holes.some(h=>contiene(h,mean)))return mean
  const longest=path.reduce((a,b)=>dist(a.a,a.b)>dist(b.a,b.b)?a:b)
  const {a,b}=longest,f=.00001/dist(a,b)
  return {x:(a.x+b.x)/2-(b.y-a.y)*f,y:(a.y+b.y)/2+(b.x-a.x)*f}
}

function scheda(room,level,z,floors,prefs,index){
  const {path,points,islands}=room
  const holes=islands.map(i=>i.points)
  const floor=room.area+somma(islands,'area')
  // Chiave indipendente da coordinate e ordine di disegno. Dopo una
  // diversa suddivisione il nuovo perimetro non eredita prezzi alla cieca.
  const key=level.id+':'+path.map(e=>e.wall.id+'.'+e.side).sort().join('/')
  const saved=prefs.get(key),defaultHeight=quota(path)
  const height=saved?.height??defaultHeight
  const walls=[...path,...islands.flatMap(i=>i.path)].map(e=>parete(e,height))
  const perimeter=somma(walls,'length'),skirting=somma(walls,'skirting')
  const anchor=interno(path,holes)
  const floorMat=floors.find(i=>Math.abs((i.z||0)-z)<eps&&contiene(i.points,anchor))
  const rows=[]
  function add(code,description,unit,quantity,standard=''){
    if(quantity<=eps)return
    const job=saved?.work.find(j=>j.key===code),price=job?.price??null
    rows.push({key:code,description,unit,quantity,standard,finish:job?.finish||standard,
      price,amount:price===null?null:centesimi(price*quantity)})
  }
  add('floor','Pavimento','m²',floor,materiale(floorMat))
  add('ceiling','Soffitto','m²',floor)
  add('skirting','Battiscopa','m',skirting)
  const parts=new Map()
  for(const w of walls)for(const part of w.parts){
    if(!parts.has(part.key))parts.set(part.key,{...part,quantity:0})
    parts.get(part.key).quantity+=part.quantity
  }
  for(const p of parts.values())add(p.key,'Pareti nette','m²',p.quantity,p.finish)
  return {key,name:saved?.name||'Ambiente '+index,storey:level.id,levelName:level.name,z,
    points,holes,anchor,floor,ceiling:floor,defaultHeight,height,override:saved?.height??null,
    variable:path.some(e=>Math.abs(e.wall.h-defaultHeight)>eps),
    perimeter,skirting,walls,net:somma(walls,'net'),gross:somma(walls,'gross'),
    volume:height*floor,rows,total:centesimi(somma(rows,'amount'))}
}

export function riconosciAmbienti(scene,view='after'){
  const rooms=[],prefs=new Map(scene.meta?.rooms?.map(r=>[r.key,r]))
  const items=visible(scene,true).items.filter(i=>inVista(i,view==='before'?'before':'after'))
  for(const level of storeys(scene)){
    if(level.hidden)continue
    const ids=new Set(level.ids),groups=new Map(),floors=[]
    for(const i of items){
      if(!ids.has(i.id))continue
      if(i.kind==='floor')floors.push(i)
      if(i.kind!=='wall')continue
      const z=Math.round((i.z||0)*1e6)/1e6
      if(!groups.has(z))groups.set(z,[])
      groups.get(z).push(i)
    }
    let index=0
    for(const [z,walls] of [...groups].sort(([a],[b])=>a-b)){
      const rings=vaniChiusi(walls)
      for(const r of rings){
        r.x=Math.round(Math.min(...r.points.map(p=>p.x))*1e5)
        r.y=Math.round(Math.min(...r.points.map(p=>p.y))*1e5)
      }
      rings.sort((a,b)=>a.y-b.y||a.x-b.x)
      for(const r of rings)rooms.push(scheda(r,level,z,floors,prefs,++index))
    }
  }
  return rooms
}

export function vociAmbienti(scene,view='after'){
  return riconosciAmbienti(scene,view).flatMap(r=>r.rows.map(row=>({
    room:r.name,level:r.levelName,...row
  })))
}

export function aggiornaAmbienti(scene,changes){
  const byKey=new Map(scene.meta?.rooms?.map(r=>[r.key,r]))
  for(const r of changes)byKey.set(r.key,r)
  const rooms=[...byKey.values()]
  if(!ambientiValidi(rooms))throw Error('Controlla i nomi degli ambienti, le altezze, le finiture e i prezzi.')
  const s={...scene}
  s.meta={...meta(s),rooms}
  return s
}
