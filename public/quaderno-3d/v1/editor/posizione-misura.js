// Intersezione tra il raggio ortografico del puntatore e il piano misurato.
// Se il testo va lontano dalla faccia o questa è di taglio, conserva la
// profondità della presa anziché prolungare il piano fino a quote arbitrarie.
import {faceNormal} from './kernel.js'

const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
const delta=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z})
const inside=p=>[p.x,p.y,p.z].every(v=>Number.isFinite(v)&&Math.abs(v)<=200)

export function pianoMisura(points){
  const origin=points[0],normal=faceNormal(points)
  const min={},max={}
  for(const k of ['x','y','z']){
    const values=points.map(p=>p[k])
    min[k]=Math.min(...values)
    max[k]=Math.max(...values)
  }
  return {origin,normal,min,max}
}

export function posizioneMisura(cam,p,plane,anchor){
  const a=cam.ground(p),b=cam.ground(p,1)
  const ray={x:b.x-a.x,y:b.y-a.y,z:1}
  const at=z=>({x:a.x+ray.x*z,y:a.y+ray.y*z,z})
  if(plane){
    const {normal,origin,min,max}=plane
    const d=dot(normal,ray)
    if(Math.abs(d)>1e-8){
      const onFace=at(dot(normal,delta(origin,{...a,z:0}))/d)
      if(inside(onFace)&&['x','y','z'].every(k=>onFace[k]>=min[k]-.01&&onFace[k]<=max[k]+.01))
        return onFace
    }
  }
  const base=anchor||plane.origin
  const depth=dot(ray,delta(base,{...a,z:0}))/dot(ray,ray)
  const result=at(depth)
  return inside(result)?result:at(base.z)
}
