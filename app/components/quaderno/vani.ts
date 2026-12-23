import type {CadPoint as P,CadLineEntity as Linea} from '../../engines/cad/entities'
import {dist,centro,proietta,simbolo,type Seg} from './catalogoPianta'

export type Muro=Seg&{id:string;sp:number}
export type Vano={t:number;w:number;h:number;mano:number;verso:number;nome:string}
export const muroDi=(l:Linea)=>l.metadata?.supporto as Muro|undefined
export const vanoDi=(l:Linea)=>l.metadata?.apertura as Vano|undefined
const eps=1e-5
export const avanza=(p:P,x:number,y:number,d:number)=>({x:p.x+x*d,y:p.y+y*d})
export function posizione(m:Muro,t:number){
  const u=proietta(m.start,m)
  return avanza(m.start,u.x,u.y,t)
}
export function trovaMuro(ls:Linea[],q:P,tol:number,cm:number,scelto?:Muro):Muro|undefined{
  if(scelto)return scelto
  const primo=ls.filter(l=>!l.metadata?.pianta||l.metadata?.facciaMuro)
    .map(l=>({l,d:proietta(q,l).scarto})).sort((a,b)=>a.d-b.d)[0]
  if(!primo||primo.d>tol+Number(primo.l.metadata?.spessore||0)/cm/2)return
  const l=primo.l,vecchio=muroDi(l)
  if(vecchio)return vecchio
  const id=l.metadata?.coppia
  if(!id)return {start:l.start,end:l.end,id:l.id,sp:0}
  const facce=ls.filter(v=>v.metadata?.coppia===id&&v.metadata.facciaMuro)
  if(facce.length!==2)return
  const [a,b]=facce
  const m={start:centro(a.start,b.start),end:centro(a.end,b.end),id:String(id),sp:dist(a.start,b.start)}
  if(m.sp<eps||Math.abs(m.sp*cm-Number(l.metadata?.spessore))>eps)return
  return m
}
function tratti(m:Muro,tagli:Vano[]){
  const {x,y,d}=proietta(m.start,m)
  const parti:{start:P;end:P;indice:number;faccia:number}[]=[]
  let da=0
  for(const [indice,v] of [...tagli].sort((a,b)=>a.t-b.t).entries()){
    aggiungi(da,v.t-v.w/2,indice)
    da=v.t+v.w/2
  }
  aggiungi(da,d,tagli.length)
  function aggiungi(a:number,b:number,indice:number){
    if(b-a<eps)return
    for(const faccia of m.sp?[-1,1]:[0]){
      const p=avanza(m.start,-y,x,faccia*m.sp/2)
      parti.push({start:avanza(p,x,y,a),end:avanza(p,x,y,b),indice,faccia})
    }
  }
  return parti
}
function coincide(s:Seg,t:Seg){return dist(s.start,t.start)<eps&&dist(s.end,t.end)<eps}
export function incidi(ls:Linea[],m:Muro,nuovo:Vano,sostituisci?:string){
  const {x,y,d}=proietta(m.start,m)
  const sezioni=ls.filter(l=>!vanoDi(l)&&(muroDi(l)?.id===m.id||(!muroDi(l)&&(m.sp?l.metadata?.facciaMuro&&l.metadata.coppia===m.id:l.id===m.id))))
  const vani=new Map<string,Linea[]>()
  for(const l of ls){
    if(muroDi(l)?.id!==m.id||!vanoDi(l))continue
    const id=String(l.metadata?.blocco)
    if(!vani.has(id))vani.set(id,[])
    vani.get(id)!.push(l)
  }
  const stop='Muro o vano modificato. Controlla il disegno.'
  const tutti:Vano[]=[],altri:Vano[]=[]
  for(const [id,linee] of vani){
    const v=vanoDi(linee[0])!
    const previsti=simbolo(v.nome,posizione(m,v.t),v.w,v.h,Math.atan2(y,x),v.mano,v.verso)
    if(previsti.length!==linee.length||!previsti.every(s=>linee.some(l=>coincide(s,l))))return {errore:stop}
    tutti.push(v)
    if(id!==sostituisci)altri.push(v)
  }
  const precedenti=tratti(m,tutti)
  if(!sezioni.length||precedenti.length!==sezioni.length||!precedenti.every(s=>sezioni.some(l=>coincide(s,l)))||
    (sostituisci&&!vani.has(sostituisci)))return {errore:stop}
  if(!Number.isFinite(nuovo.t)||nuovo.t<nuovo.w/2-eps||nuovo.t>d-nuovo.w/2+eps||nuovo.w>=d-eps)
    return {errore:'Vano fuori muro. Riduci distanza o larghezza.'}
  if(altri.some(v=>Math.abs(v.t-nuovo.t)<(v.w+nuovo.w)/2-eps))return {errore:'Sovrapposizione con un altro vano'}
  const pezzi=tratti(m,[...altri,nuovo])
  if(!pezzi.length)return {errore:'Nessun tratto di muro residuo'}
  const resti=pezzi.map(({start,end,indice,faccia})=>{
    const matrice=sezioni.find(l=>precedenti.some(p=>p.faccia===faccia&&coincide(p,l)))!
    return {...matrice,start,end,id:m.id+'-'+indice+'-'+faccia,
      metadata:{...matrice.metadata,supporto:m,coppia:m.sp?m.id+':'+indice:undefined}}
  })
  return {sezioni:[...sezioni,...(sostituisci?vani.get(sostituisci)!:[])],resti}
}
