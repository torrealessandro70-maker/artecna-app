import {dist} from './geometry.js'

// Le misure sono assolute. Il verso positivo è sempre uscente dalla faccia scelta.
export function wallAxis(w,role){
  const length=dist(w.a,w.b)
  const x=(w.b.x-w.a.x)/length,y=(w.b.y-w.a.y)/length
  if(role==='top')return {key:'h',label:'Altezza',size:w.h,min:.1,max:20,x:0,y:0,z:1}
  if(role==='a'||role==='b'){
    const sign=role==='a'?-1:1
    return {key:'length',label:'Lunghezza',size:length,min:.1,max:Infinity,x:sign*x,y:sign*y,z:0}
  }
  if(role==='side+'||role==='side-'){
    const sign=role==='side+'?1:-1
    return {key:'t',label:'Spessore',size:w.t,min:.04,max:.8,x:-sign*y,y:sign*x,z:0}
  }
  throw Error('Scegli il lato, la testa o la sommità del muro.')
}

export function resizeWall(w,role,size){
  const axis=wallAxis(w,role)
  if(!Number.isFinite(size)||size<axis.min||size>axis.max){
    if(axis.key==='h')throw Error('Altezza consentita da 10 cm a 20 m.')
    if(axis.key==='t')throw Error('Spessore consentito da 4 a 80 cm.')
    throw Error('Il muro deve essere lungo almeno 10 cm.')
  }
  const delta=size-axis.size
  if(!delta)return
  const shift=(p,d)=>{p.x+=axis.x*d;p.y+=axis.y*d}
  if(axis.key==='length'){
    shift(w[role],delta)
    // La posizione dei vani è riferita ad A, anche se il muro è stato disegnato al contrario.
    if(role==='a')for(const o of w.openings)o.at+=delta
  }else if(axis.key==='t'){
    // Spostare l'asse di metà variazione mantiene fermo il piano opposto.
    shift(w.a,delta/2);shift(w.b,delta/2);w.t=size
  }else w.h=size
}

// Proiezione ortografica di un metro lungo la normale. Per le viste di taglio
// con asse quasi invisibile, trascinare verso l'alto aumenta la misura.
export function screenAxis(cam,axis){
  const a=cam.project(0,0),b=cam.project(axis.x,axis.y,axis.z)
  const x=b.x-a.x,y=b.y-a.y,length=Math.hypot(x,y)
  if(length<cam.unit*.15)return {x:0,y:-1,pixels:cam.unit}
  return {x:x/length,y:y/length,pixels:length}
}
