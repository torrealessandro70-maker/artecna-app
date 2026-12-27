// Le misure usano i contorni del modello in metri, prima della proiezione,
// della triangolazione per il disegno e degli eventuali tagli di vista.
import {asMesh,planeArea} from './kernel.js'
import {dist,wallCorners} from './geometry.js'
import {distance3,lineLength} from './project.js'
import {wallJoins} from './render.js'

const EPS=1e-7
const quota=({x,y},z)=>({x,y,z})

function misura(points){
  let area
  try{area=planeArea(points)}catch{return null}
  const perimeter=lineLength(points)+distance3(points.at(-1),points[0])
  return {area,perimeter,points}
}

// wallCorners conosce i tagli espliciti. Per quelli automatici valgono gli
// stessi limiti del disegno, accorciati in presenza di un vano vicino al nodo.
function spigoli(w,scene,L){
  if('cutA' in w||!scene?.items)return wallCorners(w)
  const walls=scene.items.filter(i=>i.kind==='wall'&&i!==w&&(!w.id||i.id!==w.id))
  const join=wallJoins([...walls,w])
  const u={x:(w.b.x-w.a.x)/L,y:(w.b.y-w.a.y)/L},n={x:-u.y,y:u.x}
  const cuts=[...(w.openings||[])].sort((a,b)=>a.at-b.at)
  const first=cuts[0],last=cuts.at(-1)
  const cutA=join(w,w.a,1,u,n,first?first.at-first.w/2:L/2)
  const cutB=join(w,w.b,-1,u,n,last?L-last.at-last.w/2:L/2)
  return wallCorners({...w,cutA,cutB})
}

function muro(w,fi,scene){
  if(!['side+','side-','a','b','top'].includes(fi))return null
  const L=dist(w.a,w.b),base=w.z??0,top=base+w.h
  if(!(L>EPS))return null
  const [ap,bp,bm,am]=spigoli(w,scene,L)
  const verticale=(a,b)=>[quota(a,base),quota(b,base),quota(b,top),quota(a,top)]
  let points
  if(fi==='top')points=[am,bm,bp,ap].map(p=>quota(p,top))
  else if(fi==='a')points=verticale(ap,am)
  else if(fi==='b')points=verticale(bm,bp)
  else points=fi==='side+'?verticale(bp,ap):verticale(am,bm)

  const result=misura(points)
  if(!result)return null
  // Il perimetro segue il solo bordo esterno. Ogni vano incide sui fianchi
  // e, se affiora, anche sul coronamento o sulla corrispondente testata.
  let openingsArea=0
  for(const o of w.openings||[]){
    if(fi==='top'){
      if(o.sill+o.h>=w.h-EPS)openingsArea+=o.w*w.t
    }else if(fi==='a'||fi==='b'){
      if((fi==='a'?o.at:L-o.at)<=o.w/2+EPS)openingsArea+=o.h*w.t
    }else openingsArea+=o.w*o.h
  }
  const grossArea=result.area,area=grossArea-openingsArea
  return area>EPS*EPS?{...result,area,grossArea,openingsArea}:null
}

// fi è pick.face(x,y). I cappelli di sezione e gli elementi privi di una
// faccia del modello hanno indice nullo e non danno una misura.
export function misuraFaccia(item,fi,scene){
  if(!item||fi==null)return null
  if(item.kind==='wall')return muro(item,fi,scene)
  if(!Number.isInteger(fi)||fi<0)return null
  if(item.kind==='face')return fi===0?misura(item.points):null
  if(item.kind==='solid'&&item.h===0)
    return fi===1?misura(item.points.map(p=>quota(p,item.z??0))):null
  if(!['mesh','solid','floor'].includes(item.kind))return null
  let mesh
  try{mesh=item.kind==='mesh'?item:asMesh(item)}catch{return null}
  const indices=mesh.faces?.[fi]
  return Array.isArray(indices)?misura(indices.map(i=>mesh.vertices?.[i])):null
}
