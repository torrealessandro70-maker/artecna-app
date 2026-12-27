import {guideSeries,offsetGuide,guideDistance,guideDirection,guideEnds,guideAxis} from './riferimenti.js'
import {guideTarget} from './guide-snap.js'
import {targetAt} from './agganci.js'
import {lengthText} from '../units.js'
import {gridValue} from './scatto.js'

export function adjustedMarks(marks,op,distance){
  const {source,mode,step,count,angle}=op,axis=guideAxis(op)
  if(!Number.isFinite(distance)||Math.abs(distance)<1e-8)throw Error('Indica un lato diverso dalla guida di partenza.')
  if(mode==='move'){
    const selected=offsetGuide(source,distance,false,axis,angle)
    if(!marks.includes(source))throw Error('Seleziona di nuovo la guida.')
    return {selected,marks:marks.map(g=>g===source?selected:g),size:1}
  }
  const size=step?(count||Math.round(Math.abs(distance)/step)):1
  if(!size)throw Error('Trascina almeno fino a metà del passo.')
  if(size>512-marks.length)throw Error('Puoi aggiungere ancora '+(512-marks.length)+' quote o guide al modello.')
  const added=step?guideSeries(source,Math.sign(distance)*step,size,axis,angle):[offsetGuide(source,distance,true,axis,angle)]
  return {marks:marks.concat(added),selected:added.at(-1),size}
}

// Il determinante fra la retta proiettata e un metro sull'asse scelto
// converte il gesto in metri. Scorrere lungo la guida non cambia la quota.
function projectedTravel(p,cam,op,axis){
  const [a,b]=guideEnds(op.source),n=guideDirection(op.source,axis,op.angle)
  const start=cam.project(a.x,a.y,a.z??0),end=cam.project(b.x,b.y,b.z??0)
  const unit=cam.project(a.x+n.x,a.y+n.y,(a.z??0)+n.z)
  const dx=end.x-start.x,dy=end.y-start.y
  const det=dx*(unit.y-start.y)-dy*(unit.x-start.x)
  if(Math.abs(det)<=1e-8*Math.hypot(dx,dy)){
    if(cam.plan)throw Error('Passa alla vista 3D per spostare la guida in altezza.')
    throw Error('Ruota la vista per distinguere la guida dalla direzione di spostamento.')
  }
  const origin=op.origin||start
  return (dx*(p.y-origin.y)-dy*(p.x-origin.x))/det-(op.grab||0)
}
export function guideTravel(p,cam,scene,op,snap,opts){
  const {source,step}=op,axis=guideAxis(op)
  const distance=projectedTravel(p,cam,op,axis)
  if(snap&&!step){
    const hit=targetAt(p,cam,scene,{...opts,faces:false})||guideTarget(p,cam,scene,{exclude:source.id})
    if(hit){
      const d=guideDistance(source,hit,axis,op.angle)
      if(Math.abs(d)>1e-8)return {distance:d,hit}
    }
  }
  return {distance:step?distance:gridValue(distance,opts.gridSnap?opts.step:0)}
}
export function guideReading(op,d,size,hit){
  if(op.step)return size+(size===1?' copia':' copie')+' × '+lengthText(op.step)+' · '+lengthText(size*op.step)
  return (hit?hit.hint+' · ':'')+(op.mode==='move'?'Sposta':'Copia')+' · '+lengthText(Math.abs(d))
}
