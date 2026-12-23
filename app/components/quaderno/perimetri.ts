import type {CadPoint as P,CadLineEntity as Linea,CadRectangleEntity as Rettangolo} from '../../engines/cad/entities'
import type {Tratto} from './modificheLinee'
export type Contorno={punti:P[];fonti:Linea[];rettangolo?:Rettangolo}
export function lati(p:P[]):Tratto[]{return p.map((start,i)=>({start,end:p[(i+1)%p.length]}))}
const meno=(a:P,b:P)=>({x:a.x-b.x,y:a.y-b.y})
const det=(a:P,b:P)=>a.x*b.y-a.y*b.x
const area=(p:P[])=>lati(p).reduce((a,s)=>a+det(s.start,s.end),0)/2
const chiave=(p:P)=>Math.round(p.x*1e4)+','+Math.round(p.y*1e4)
export function contiene(p:P[],q:P){
  let dentro=false
  for(const {start:a,end:b} of lati(p)){
    if((a.y>q.y)!==(b.y>q.y) && q.x<(b.x-a.x)*(q.y-a.y)/(b.y-a.y)+a.x)dentro=!dentro
  }
  return dentro
}
// Riconosci separatamente le copie chiuse anche con pareti coincidenti.
// Se un contorno viene aperto, i suoi segmenti tornano nel grafo comune.
export function contorni(linee:Linea[],rettangoli:Rettangolo[]){
  const gruppi=new Map<string,Linea[]>(),libere:Linea[]=[],stanze:Contorno[]=[]
  for(const l of linee){
    const id=l.metadata?.stanzaId
    if(typeof id!=='string'){libere.push(l);continue}
    if(!gruppi.has(id))gruppi.set(id,[])
    gruppi.get(id)!.push(l)
  }
  for(const gruppo of gruppi.values()){
    const chiusi=facce(gruppo,[])
    if(chiusi.length===1 && chiusi[0].fonti.length===gruppo.length)stanze.push(chiusi[0])
    else libere.push(...gruppo)
  }
  return [...facce(libere,rettangoli),...stanze].sort((a,b)=>area(a.punti)-area(b.punti))
}
function facce(linee:Linea[],rettangoli:Rettangolo[]){
  const lista:Contorno[]=[]
  for(const rettangolo of rettangoli){
    const {x,y,width:w,height:h}=rettangolo.transform
    if(w>0 && h>0)lista.push({rettangolo,fonti:[],punti:[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]})
  }
  // Ordina le due direzioni di ogni lato per percorrere le facce chiuse.
  type Arco={da:P;a:P;linea:Linea;angolo:number;usato:boolean}
  const uscite=new Map<string,Arco[]>()
  function aggiungi(da:P,a:P,linea:Linea){
    const id=chiave(da)
    if(!uscite.has(id))uscite.set(id,[])
    uscite.get(id)!.push({da,a,linea,angolo:Math.atan2(a.y-da.y,a.x-da.x),usato:false})
  }
  for(const l of linee){aggiungi(l.start,l.end,l);aggiungi(l.end,l.start,l)}
  for(const gruppo of uscite.values())gruppo.sort((a,b)=>a.angolo-b.angolo)
  for(const gruppo of uscite.values())for(const inizio of gruppo){
    if(inizio.usato)continue
    let arco=inizio
    const punti:P[]=[],fonti:Linea[]=[]
    while(!arco.usato){
      arco.usato=true
      punti.push(arco.da);fonti.push(arco.linea)
      const prossimi=uscite.get(chiave(arco.a))!
      const i=prossimi.findIndex(b=>b.linea===arco.linea)
      arco=prossimi[(i+prossimi.length-1)%prossimi.length]
    }
    if(arco===inizio && punti.length>=3 && area(punti)>1e-6 && new Set(punti.map(chiave)).size===punti.length)
      lista.push({punti,fonti})
  }
  return lista.map(c=>({c,a:area(c.punti)})).sort((a,b)=>a.a-b.a).map(r=>r.c)
}
const eps=1e-7
const dot=(a:P,b:P)=>a.x*b.x+a.y*b.y
const interpola=(a:P,b:P,t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})

// Un perimetro deve essere semplice: nessun incrocio né contatto tra lati non adiacenti.
export function semplice(p:P[]){
  if(p.length<3 || area(p)<=eps)return false
  const segmenti=lati(p)
  for(let i=0;i<p.length;i++){
    const {start:a,end:b}=segmenti[i],v=meno(b,a)
    if(Math.hypot(v.x,v.y)<eps)return false
    for(let j=i+2;j<p.length;j++){
      if(i===0 && j===p.length-1)continue
      const {start:c,end:d}=segmenti[j],w=meno(d,c)
      if(Math.max(a.x,b.x)<Math.min(c.x,d.x)-eps || Math.max(c.x,d.x)<Math.min(a.x,b.x)-eps ||
         Math.max(a.y,b.y)<Math.min(c.y,d.y)-eps || Math.max(c.y,d.y)<Math.min(a.y,b.y)-eps)continue
      const separati=(u:P,x:P,y:P,z:P)=>{
        const m=det(u,meno(y,x)),n=det(u,meno(z,x))
        return (m>eps && n>eps)||(m< -eps && n< -eps)
      }
      if(!separati(v,a,c,d) && !separati(w,c,a,b))return false
    }
  }
  return true
}

// Durante l'offset i lati restano paralleli e ogni vertice si muove in linea retta.
// Verifica anche il passaggio intermedio, per non saltare un corridoio stretto.
function collisione(p:P[],q:P[]){
  for(let i=0;i<p.length;i++){
    const k=(i+1)%p.length,v=meno(p[k],p[i])
    for(let j=0;j<p.length;j++){
      if(j===i || j===k)continue
      const prima=det(v,meno(p[j],p[i])),dopo=det(v,meno(q[j],q[i]))
      if(prima*dopo>=0)continue
      const t=prima/(prima-dopo)
      const a=interpola(p[i],q[i],t),b=interpola(p[k],q[k],t),c=interpola(p[j],q[j],t)
      if(dot(meno(c,a),meno(c,b))<=eps)return true
    }
  }
  return false
}

// Intersezione delle parallele anche ai vertici rientranti. Mantieni i tratti
// consecutivi di una stessa parete nelle proporzioni del disegno originale.
export function scosta(p:P[],d:number):P[]|null{
  if(!Number.isFinite(d)||!d||!semplice(p))return null
  const bordi=lati(p).map(({start,end})=>{
    const v=meno(end,start),n=Math.hypot(v.x,v.y)
    return {v,u:{x:v.y/n,y:-v.x/n}}
  })
  const ris:P[]=[],angoli:number[]=[]
  for(let i=0;i<p.length;i++){
    const a=bordi[(i+p.length-1)%p.length],b=bordi[i]
    const den=1+dot(a.u,b.u)
    if(!(den>1e-7))return null
    if(Math.abs(det(a.u,b.u))>1e-10)angoli.push(i)
    ris.push({x:p[i].x+d*(a.u.x+b.u.x)/den,y:p[i].y+d*(a.u.y+b.u.y)/den})
  }
  if(angoli.length<3)return null
  for(let i=0;i<angoli.length;i++){
    const a=angoli[i],b=angoli[(i+1)%angoli.length],v=meno(p[b],p[a])
    for(let j=(a+1)%p.length;j!==b;j=(j+1)%p.length){
      ris[j]=interpola(ris[a],ris[b],dot(meno(p[j],p[a]),v)/dot(v,v))
    }
  }
  if(lati(ris).some(({start,end},i)=>dot(meno(end,start),bordi[i].v)<=eps))return null
  return semplice(ris) && !collisione(p,ris)?ris:null
}
