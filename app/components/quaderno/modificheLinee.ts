import type {CadLineEntity as Linea, CadPoint as Punto} from '../../engines/cad/entities'

export type Comando = 'Specchia'|'Offset'|'Taglia'|'Estendi'
export type Tratto = Pick<Linea,'start'|'end'>
export type Risultato = {parti:Tratto[], segnale:Tratto} | {errore:string}
const eps=1e-7
const diff=(a:Punto,b:Punto)=>({x:a.x-b.x,y:a.y-b.y})
const somma=(a:Punto,b:Punto,k:number)=>({x:a.x+k*b.x,y:a.y+k*b.y})
const dot=(a:Punto,b:Punto)=>a.x*b.x+a.y*b.y
const cross=(a:Punto,b:Punto)=>a.x*b.y-a.y*b.x
const norma=(a:Punto)=>Math.hypot(a.x,a.y)
const vettore=(s:Tratto)=>diff(s.end,s.start)
export const lunghezza=(s:Tratto)=>norma(vettore(s))
function parametro(s:Tratto,p:Punto){
  const v=vettore(s)
  return dot(diff(p,s.start),v)/dot(v,v)
}
export function distanza(s:Tratto,p:Punto){
  const t=Math.max(0,Math.min(1,parametro(s,p)))
  return norma(diff(p,somma(s.start,vettore(s),t)))
}
export function specchia(s:Tratto,asse:Tratto):Tratto{
  function rifletti(p:Punto){
    const piede=somma(asse.start,vettore(asse),parametro(asse,p))
    return somma(p,diff(piede,p),2)
  }
  return {start:rifletti(s.start),end:rifletti(s.end)}
}
export function parallela(s:Tratto,p:Punto,misura:number):Tratto|null{
  const v=vettore(s)
  const lato=cross(v,diff(p,s.start))
  if(Math.abs(lato)<eps || !(misura>0 && Number.isFinite(misura)))return null
  const n={x:-v.y,y:v.x}, k=Math.sign(lato)*misura/norma(v)
  return {start:somma(s.start,n,k),end:somma(s.end,n,k)}
}

// Parametro libero sulla retta da modificare, limitato al segmento sul bordo.
export function modifica(s:Linea,altre:Linea[],p:Punto,estendi:boolean):Risultato{
  const v=vettore(s), t=parametro(s,p)
  const punto=(k:number)=>somma(s.start,v,k)
  const incroci:number[]=[]
  for(const b of altre){
    if(b.id===s.id)continue
    const w=vettore(b),delta=diff(b.start,s.start),den=cross(v,w)
    if(Math.abs(den)<eps){
      if(estendi && Math.abs(cross(delta,v))<eps){
        const a=parametro(s,b.start), z=parametro(s,b.end)
        const lo=Math.min(a,z),hi=Math.max(a,z)
        if(t<0.5?lo< -eps && hi>=-eps:hi>1+eps && lo<=1+eps)
          return {errore:'La linea prosegue già da questo capo'}
        incroci.push(a,z)
      }
      continue
    }
    const u=cross(delta,v)/den
    if(u>=-eps && u<=1+eps)incroci.push(cross(delta,w)/den)
  }
  if(estendi){
    const prima=t<0.5
    const k=prima?Math.max(...incroci.filter(i=>i< -eps)):Math.min(...incroci.filter(i=>i>1+eps))
    if(!Number.isFinite(k))return {errore:'Nessun bordo in questa direzione'}
    const q=punto(k)
    return {parti:[prima?{start:q,end:s.end}:{start:s.start,end:q}],segnale:{start:prima?s.start:s.end,end:q}}
  }
  const interni=incroci.filter(i=>i>eps && i<1-eps)
  if(!interni.length)return {errore:'Serve un incrocio interno alla linea'}
  if(interni.some(i=>Math.abs(i-t)<eps))return {errore:'Tocca il tratto accanto all’incrocio'}
  const a=Math.max(0,...interni.filter(i=>i<t)), b=Math.min(1,...interni.filter(i=>i>t))
  const parti:Tratto[]=[]
  if(a>0)parti.push({start:s.start,end:punto(a)})
  if(b<1)parti.push({start:punto(b),end:s.end})
  return {parti,segnale:{start:punto(a),end:punto(b)}}
}
