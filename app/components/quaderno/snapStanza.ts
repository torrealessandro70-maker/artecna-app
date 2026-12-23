import type {CadPoint as P,CadEntity} from '../../engines/cad/entities'
import {getMidpoint,getSegmentIntersection} from '../../engines/cad/snap/geometry'
import {lati} from './perimetri'
import type {Tratto} from './modificheLinee'

export type Riferimento=P & {tipo:'Spigolo'|'Punto medio'|'Intersezione'}
export function paretiSnap(elementi:CadEntity[],utilizzabile:(id:string)=>boolean,esclusi:Set<string>){
  const pareti:Tratto[]=[]
  for(const l of elementi){
    if(esclusi.has(l.id)||!l.visible||l.locked||!l.selectable||!utilizzabile(l.layerId))continue
    if(l.type==='line' && l.metadata?.legacyStrumento!=='freccia')pareti.push(l)
    if(l.type==='rectangle'&&!l.transform.rotation){
      const {x,y,width:w,height:h}=l.transform
      pareti.push(...lati([{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]))
    }
  }
  return pareti
}
const dist=(a:P,b:P)=>Math.hypot(a.x-b.x,a.y-b.y)
function vicine(p:P,tol:number,pareti:Tratto[]){
  return pareti.filter(({start:a,end:b})=>p.x>=Math.min(a.x,b.x)-tol && p.x<=Math.max(a.x,b.x)+tol &&
    p.y>=Math.min(a.y,b.y)-tol && p.y<=Math.max(a.y,b.y)+tol)
}
// Per la presa, solo punti sul contorno scelto. Gli altri lati fungono da riferimenti per gli incroci.
export function riferimento(p:P,tol:number,pareti:Tratto[],presa?:Tratto[]):Riferimento|undefined{
  const vicini=vicine(p,tol,pareti),candidati=presa?vicine(p,tol,presa):vicini
  let migliore:Riferimento|undefined,min=tol,priorita=-1
  function valuta(q:P,tipo:Riferimento['tipo'],peso:number){
    const d=dist(q,p)
    if(d<min-1e-7 || (Math.abs(d-min)<1e-7&&peso>priorita)){
      migliore={x:q.x,y:q.y,tipo};min=d;priorita=peso
    }
  }
  candidati.forEach(({start:a,end:b},i)=>{
    valuta(a,'Spigolo',2);valuta(b,'Spigolo',2);valuta(getMidpoint(a,b),'Punto medio',1)
    for(let j=presa?0:i+1;j<vicini.length;j++){
      const {start:c,end:d}=vicini[j]
      const q=getSegmentIntersection(a,b,c,d)
      if(!q)continue
      if(Math.min(dist(a,q),dist(b,q))<1e-6 && Math.min(dist(c,q),dist(d,q))<1e-6)continue
      valuta(q,'Intersezione',3)
    }
  })
  return migliore
}
