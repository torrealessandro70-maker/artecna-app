import {ritagliaZone} from './linea-faccia.js'
import {along,dist,id} from './geometry.js'
import {check,copy,copyCoatings,fasciaUnica} from './project.js'
import {attacchiDopoTaglio} from './quote-collegate.js'

const eps=1e-8

// Intersezione dei due segmenti finiti in pianta. Una linea parallela
// o sovrapposta all'asse non individua un punto di taglio univoco.
export function intersezioneTaglio(wall,p,q){
  const {a,b}=wall
  const length=dist(a,b)
  if(!(length>eps))return null
  const ux=(b.x-a.x)/length,uy=(b.y-a.y)/length
  const distanza=v=>ux*(v.y-a.y)-uy*(v.x-a.x)
  const da=distanza(p),aFine=distanza(q)
  if(Math.abs(da-aFine)<eps)return null
  const f=da/(da-aFine)
  if(!(f>=-eps&&f<=1+eps))return null
  const at=ux*(p.x-a.x+f*(q.x-p.x))+uy*(p.y-a.y+f*(q.y-p.y))
  return at>=-eps&&at<=length+eps?Math.max(0,Math.min(length,at)):null
}

export function dividiMuro(scene,wallId,at){
  return suddividi(scene,wallId,[at])
}

// Le due ascisse sono distanze in metri da A, anche se il primo clic è verso B.
// Manteniamo il verso del muro e quindi anche cerniere e verso di apertura.
export function demolisciTratto(scene,wallId,from,to){
  return suddividi(scene,wallId,[from,to])
}

function suddividi(scene,wallId,ascisse){
  const demolisci=ascisse.length===2
  const index=scene.items.findIndex(i=>i.kind==='wall'&&i.id===wallId)
  if(index<0)throw Error('Seleziona un muro esistente.')
  const source=scene.items[index]
  if(demolisci&&source.phase)throw Error('Scegli un muro dello stato di fatto ancora da suddividere.')
  if(!demolisci&&scene.meta?.groups.some(g=>g.component&&g.ids.includes(wallId)))
    throw Error('Il muro fa parte di un componente collegato. In Struttura usa Separa su questa istanza prima di dividerla.')
  const length=dist(source.a,source.b)
  if(!ascisse.every(n=>Number.isFinite(n)&&n>=-eps&&n<=length+eps))
    throw Error(demolisci?'Indica due punti compresi tra A e B del muro.':'Indica un punto tra A e B del muro.')
  const lo=Math.min(...ascisse),hi=Math.max(...ascisse)
  const start=lo<eps?0:lo,end=length-hi<eps?length:hi
  const cuts=demolisci?[0,...(start>0?[start]:[]),...(end<length?[end]:[]),length]:[0,lo,length]
  if(cuts.some((at,i)=>i>0&&at-cuts[i-1]<.1-eps))
    throw Error('Ogni tratto di muro deve misurare almeno 10 cm. '+(demolisci?'Sposta il punto o scegli l’estremità.':'Sposta il punto verso il centro.'))
  for(const o of source.openings){
    if(cuts.some(x=>x>o.at-o.w/2+eps&&x<o.at+o.w/2-eps)){
      const vano=o.kind==='door'?'una porta':o.kind==='window'?'una finestra':'un vano vuoto'
      throw Error('Il taglio attraversa '+vano+'. Scegli lo stipite o lascia il vano intero.')
    }
  }

  const next=copy(scene),wall=next.items[index]
  const pieces=cuts.slice(1).map((right,k)=>{
    const left=cuts[k]
    // L’estremità iniziale conserva l’identificativo del muro di partenza.
    const part={...wall,id:k===0?wall.id:id(),
      a:left===0?wall.a:along(wall,left),b:right===length?wall.b:along(wall,right),
      openings:wall.openings.filter(o=>o.at>=left&&o.at<right).map(o=>({...o,at:o.at-left}))}
    if(wall.display)part.display={...wall.display}
    if(wall.finish)part.finish={...wall.finish}
    if(wall.coatings){
      part.coatings=copyCoatings(wall.coatings)
      // L'ascissa locale ora parte dalla nuova estremità A. La finitura
      // rimane ferma sul muro anche se la linea attraversa più spezzoni.
      for(const [side,face] of Object.entries(part.coatings)){
        if(face.band?.cuts){part.coatings[side]=ritagliaZone(face,left,right-left,wall.h);continue}
        if(!face.band?.line)continue
        const {nx,nz,d}=face.band.line
        const line={nx,nz,d:d-nx*left}
        const unica=fasciaUnica(line,right-left,wall.h)
        const coating={...face}
        if(unica==='upper')part.coatings[side]=face.band.upper
        else{
          if(unica==='lower')delete coating.band
          else coating.band={...face.band,line}
          part.coatings[side]=coating
        }
      }
      // I due nuovi tagli non ereditano il rivestimento delle testate originarie.
      if(left>0)delete part.coatings.a
      if(right<length)delete part.coatings.b
      if(!Object.keys(part.coatings).length)delete part.coatings
    }
    if('cutA' in wall){
      if(left>0)part.cutA=0
      if(right<length)part.cutB=0
      if(Math.abs(part.cutA)+Math.abs(part.cutB)>right-left-.001+eps)
        throw Error('Il taglio incontra una testata obliqua. Sposta il punto verso il centro del muro.')
    }
    if(demolisci&&left===start)part.phase='demo'
    return part
  })
  next.items.splice(index,1,...pieces)
  const m=next.meta
  if(m){
    const expand=(ids,parts)=>ids.flatMap(key=>key===wallId?parts.map(i=>i.id):[key])
    for(const entry of [...m.tags,...(m.storeys||[])])entry.ids=expand(entry.ids,pieces)
    if(pieces.length>1)attacchiDopoTaglio(next,source,pieces,cuts)
    // Il tratto da demolire deve essere selezionabile indipendentemente.
    // L'istanza modificata si scollega, senza alterare la definizione e le altre copie.
    for(const group of m.groups)if(group.ids.includes(wallId)){
      group.ids=expand(group.ids,demolisci?pieces.filter(p=>!p.phase):pieces)
      if(demolisci)group.component=null
    }
    m.groups=m.groups.filter(g=>g.ids.length)
  }
  const issue=check(next)
  if(issue)throw Error(issue)
  if(!demolisci)return {next,selected:pieces[1].id,ids:pieces.map(p=>p.id)}
  return {next,selected:pieces.find(p=>p.phase==='demo').id}
}
