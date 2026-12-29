// Le misure usano i contorni del modello in metri, prima della proiezione,
// della triangolazione per il disegno e degli eventuali tagli di vista.
import {asMesh,planeArea} from './kernel.js'
import {dist} from './geometry.js'
import {distance3,lineLength} from './project.js'
import {preparaFianchi} from './fianchi.js'
export {preparaFianchi}

const EPS=1e-7
const quota=({x,y},z)=>({x,y,z})

function misura(points){
  let area
  try{area=planeArea(points)}catch{return null}
  const perimeter=lineLength(points)+distance3(points.at(-1),points[0])
  return {area,perimeter,points}
}

function contesto(w,scene){
  const walls=(scene?.items||[]).filter(i=>i.kind==='wall')
  const index=walls.findIndex(i=>i===w||w.id&&i.id===w.id)
  if(index<0)walls.push(w)
  else walls[index]=w
  return preparaFianchi(walls)
}

export function spigoli(w,scene,L=dist(w.a,w.b),fianchi){
  return L>EPS?(fianchi||contesto(w,scene)).spigoli(w):[]
}

function muro(w,fi,scene,fianchi){
  if(!['side+','side-','a','b','top'].includes(fi))return null
  const L=dist(w.a,w.b),base=w.z??0,top=base+w.h
  if(!(L>EPS))return null
  const flank=fianchi||contesto(w,scene)
  const [ap,bp,bm,am]=flank.spigoli(w)
  const verticale=(a,b)=>[quota(a,base),quota(b,base),quota(b,top),quota(a,top)]
  let points
  if(fi==='top')points=[am,bm,bp,ap].map(p=>quota(p,top))
  else if(fi==='a')points=verticale(ap,am)
  else if(fi==='b')points=verticale(bm,bp)
  else points=fi==='side+'?verticale(bp,ap):verticale(am,bm)

  const result=misura(points)
  if(!result)return null
  // Il perimetro segue il bordo esterno. Le superfici dei fianchi, sia
  // nette sia vuoto per pieno, escludono le parti coperte da altri muri.
  if(fi==='side+'||fi==='side-'){
    const {gross,net}=flank(w,fi)
    return net>EPS*EPS?{...result,area:net,grossArea:gross,openingsArea:gross-net}:null
  }
  let openingsArea=0
  for(const o of w.openings||[]){
    if(fi==='top'){
      if(o.sill+o.h>=w.h-EPS)openingsArea+=o.w*w.t
    }else if((fi==='a'?o.at:L-o.at)<=o.w/2+EPS)openingsArea+=o.h*w.t
  }
  const grossArea=result.area,area=grossArea-openingsArea
  return area>EPS*EPS?{...result,area,grossArea,openingsArea}:null
}

// fi è pick.face(x,y). I cappelli di sezione e gli elementi privi di una
// faccia del modello hanno indice nullo e non danno una misura.
export function misuraFaccia(item,fi,scene,fianchi){
  if(!item||fi==null)return null
  if(item.kind==='wall')return muro(item,fi,scene,fianchi)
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
