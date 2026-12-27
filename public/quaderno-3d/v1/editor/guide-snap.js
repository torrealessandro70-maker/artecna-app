import {guideEnds} from './riferimenti.js'

// Distanze e proiezioni in pixel CSS. In assonometria il punto più vicino
// sullo schermo può essere diverso dal piede della perpendicolare in pianta.
const radius=8,eps=1e-8
function* nearby(p,cam,scene,tolerance,exclude){
  const marks=scene?.meta?.marks
  if(!Array.isArray(marks)||!(tolerance>=0)||!Number.isFinite(p?.x)||!Number.isFinite(p?.y))return
  for(const mark of marks){
    if(mark?.type!=='guide'||mark.id===exclude)continue
    let ends
    try{ends=guideEnds(mark)}catch{continue}
    const [a,b]=ends,first=cam.project(a.x,a.y,a.z??0),last=cam.project(b.x,b.y,b.z??0)
    const dx=last.x-first.x,dy=last.y-first.y,pixels=Math.hypot(dx,dy)
    if(!(pixels>eps))continue
    const x=dx/pixels,y=dy/pixels,u=p.x-first.x,v=p.y-first.y
    const distance=Math.abs(x*v-y*u)
    if(distance<=tolerance+eps)yield {mark,a,b,first,x,y,pixels,distance,along:x*u+y*v}
  }
}

export function pickGuide(p,cam,scene,tolerance=radius){
  let best=null
  for(const line of nearby(p,cam,scene,tolerance,null)){
    if(!best||line.distance<best.distance)best=line
  }
  return best?.mark??null
}

// La proiezione è affine. Il parametro può cadere fuori dai due estremi,
// che definiscono la direzione senza limitare la lunghezza della guida.
function at({a,b,pixels},distance,hint){
  const t=distance/pixels
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:(a.z??0)+((b.z??0)-(a.z??0))*t,hint}
}

export function guideTarget(p,cam,scene,{exclude=null}={}){
  const lines=[]
  let closest=null,point=null,best=radius+eps
  for(const line of nearby(p,cam,scene,radius,exclude)){
    if(!closest||line.distance<closest.distance)closest=line
    for(const t of [0,line.pixels]){
      const d=Math.hypot(line.along-t,line.distance)
      if(d<best){point={z:0,...(t?line.b:line.a),hint:'Punto guida'};best=d}
    }
    lines.push(line)
  }
  if(!closest)return point

  // Solo coppie di rette vicine al cursore. Due rette entro la soglia
  // possono incrociarsi ben oltre il raggio di aggancio.
  for(let i=0;i<lines.length;i++)for(let j=i+1;j<lines.length;j++){
    const a=lines[i],b=lines[j],det=a.x*b.y-a.y*b.x
    if(Math.abs(det)<1e-10)continue
    const t=((b.first.x-a.first.x)*b.y-(b.first.y-a.first.y)*b.x)/det
    const d=Math.hypot(t-a.along,a.distance)
    if(d>=best-(point?eps:0))continue
    // Le proiezioni di due rette sghembe si incrociano sullo schermo
    // anche se nel modello le due guide non hanno punti in comune.
    const u=((b.first.x-a.first.x)*a.y-(b.first.y-a.first.y)*a.x)/det
    const q=at(a,t,'Intersezione'),r=at(b,u,'Intersezione')
    if(Math.hypot(q.x-r.x,q.y-r.y,q.z-r.z)<1e-6){point=q;best=d}
  }
  return point??at(closest,closest.along,'Guida')
}
