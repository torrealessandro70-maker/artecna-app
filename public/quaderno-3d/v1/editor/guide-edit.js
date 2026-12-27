import {guideSeries,offsetGuide,guideDistance} from './riferimenti.js'
import {guideTarget} from './guide-snap.js'
import {wallTarget} from './agganci.js'
import {lengthText} from '../units.js'
import {gridValue} from './scatto.js'

export function adjustedMarks(marks,op,distance){
  const {source,mode,step,count}=op
  if(!Number.isFinite(distance)||Math.abs(distance)<1e-8)throw Error('Indica un lato diverso dalla guida di partenza.')
  if(mode==='move'){
    const selected=offsetGuide(source,distance)
    if(!marks.includes(source))throw Error('Seleziona di nuovo la guida.')
    return {selected,marks:marks.map(g=>g===source?selected:g),size:1}
  }
  const size=step?(count||Math.round(Math.abs(distance)/step)):1
  if(!size)throw Error('Trascina almeno fino a metà del passo.')
  if(size>512-marks.length)throw Error('Puoi aggiungere ancora '+(512-marks.length)+' quote o guide al modello.')
  const added=step?guideSeries(source,Math.sign(distance)*step,size):[offsetGuide(source,distance,true)]
  return {marks:marks.concat(added),selected:added.at(-1),size}
}

// Il trascinamento misura la variazione rispetto alla presa. In questo modo
// la tolleranza in pixel del clic iniziale non sposta la parallela.
export function guideTravel(p,cam,scene,op,snap,opts){
  const {source,step}=op
  if(snap&&!step){
    const hit=wallTarget(p,cam,scene,opts)||guideTarget(p,cam,scene,{exclude:source.id})
    if(hit){
      const d=guideDistance(source,hit)
      if(Math.abs(d)>1e-8)return {distance:d,hit}
    }
  }
  const distance=guideDistance(source,cam.ground(p))-(op.grab||0)
  return {distance:step?distance:gridValue(distance,opts.gridSnap?opts.step:0)}
}
export function guideReading(op,d,size,hit){
  if(op.step)return size+(size===1?' copia':' copie')+' × '+lengthText(op.step)+' · '+lengthText(size*op.step)
  return (hit?hit.hint+' · ':'')+(op.mode==='move'?'Sposta':'Copia')+' · '+lengthText(Math.abs(d))
}
