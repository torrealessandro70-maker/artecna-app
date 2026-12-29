// Le quantità sono assegnate al primo elemento che occupa lo spazio.
// Si confrontano lavorazioni dello stesso tipo nella stessa fase.
// Le coordinate del disegno restano inalterate.
import {area,along,dist,wallCorners} from './geometry.js'
import {convexParts,faceNormal} from './kernel.js'
import {preparaFianchi} from './fianchi.js'

const EPS=1e-8
const valore=n=>Math.round(n/EPS)
const punto=p=>[valore(p.x),valore(p.y),valore(p.z??0)].join(',')
const coppia=(a,b)=>a<b?a+':'+b:b+':'+a
const quota=i=>i.z??0
const prodotto=(a,b,p)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)

// Gli stessi spigoli possono partire da vertici diversi o avere verso opposto.
function bordo(ps,chiuso=true){
  const v=ps.map(punto),lati=[]
  for(let i=1;i<v.length;i++)lati.push(coppia(v[i-1],v[i]))
  if(chiuso)lati.push(coppia(v.at(-1),v[0]))
  return lati.sort().join(';')
}
function impronta(i){
  if(i.kind==='wall'){
    const vani=(i.openings||[]).map(o=>[o.kind,punto(along(i,o.at)),valore(o.sill||0),valore(o.w),valore(o.h)].join('|'))
    return [coppia(punto(i.a),punto(i.b)),bordo(wallCorners(i)),...vani.sort()].join('/')
  }
  if(i.kind==='mesh')return i.faces.map(f=>bordo(f.map(k=>i.vertices[k]))).sort().join('/')
  return bordo(i.points,i.kind!=='path')
}
export function chiaveGeometria(i){
  return [i.phase||'existing',i.kind,valore(quota(i)),valore(i.h||0),impronta(i)].join('#')
}
function unici(input){
  const viste=new Set()
  return input.filter(i=>{
    const chiave=chiaveGeometria(i)
    if(viste.has(chiave))return false
    viste.add(chiave)
    return true
  })
}

// Riduce una faccia inclinata al piano di proiezione più stabile. Il fattore
// riconverte in metri quadrati reali anche per pareti verticali e falde.
function proiezione(i){
  if(i.kind==='floor'||i.kind==='solid'){
    const piano=[0,0,1,quota(i)].map(valore).join(',')
    return {tipo:i.kind==='floor'?'floor':'face',piano,ps:i.points,fattore:1}
  }
  const n=faceNormal(i.points),p=i.points[0]
  const assi=['z','y','x'].sort((a,b)=>valore(Math.abs(n[b]))-valore(Math.abs(n[a])))
  const k=assi[0],segno=Math.sign(n[k])
  const [u,v]=['x','y','z'].filter(c=>c!==k)
  const piano=[n.x,n.y,n.z,n.x*p.x+n.y*p.y+n.z*p.z].map(x=>valore(x*segno)).join(',')
  return {tipo:'face',piano,ps:i.points.map(t=>({x:t[u],y:t[v]})),fattore:1/Math.abs(n[k])}
}

function riquadro(ps){
  let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity
  for(const p of ps){
    x=Math.min(x,p.x);y=Math.min(y,p.y);X=Math.max(X,p.x);Y=Math.max(Y,p.y)
  }
  return {x,y,X,Y}
}
const vicini=(a,b)=>a.x<b.X+EPS&&b.x<a.X+EPS&&a.y<b.Y+EPS&&b.y<a.Y+EPS
const interni=(a,b)=>a.x<b.X-EPS&&b.x<a.X-EPS&&a.y<b.Y-EPS&&b.y<a.Y-EPS
const verso=ps=>Math.sign(ps.reduce((s,p,k)=>s+prodotto(ps[0],p,ps[(k+1)%ps.length]),0))

// Si suddividono soltanto i profili concavi. Tutti i poligoni di taglio
// sono orientati in senso antiorario, con l'interno a sinistra del lato.
function parte(ps,min=0,max=1){
  return {...riquadro(ps),ps:verso(ps)>0?ps:ps.slice().reverse(),min,max}
}
function parti(ps,min,max){
  return convexParts(ps.map(p=>({x:p.x,y:p.y,z:0}))).map(f=>parte(f,min,max))
}
function sottrai(sorgente,taglio){
  if(!interni(sorgente,taglio))return [sorgente]
  const resti=[]
  let interno=sorgente.ps,a=taglio.ps.at(-1)
  for(const b of taglio.ps){
    const scala=dist(a,b)
    if(scala<=EPS){a=b;continue}
    const distanza=p=>{
      const d=prodotto(a,b,p)/scala
      return Math.abs(d)<EPS?0:d
    }
    const dentro=[],fuori=[]
    let p=interno.at(-1),d=distanza(p)
    for(const q of interno){
      const e=distanza(q)
      if(d*e<0){
        const t=d/(d-e),c={x:p.x+t*(q.x-p.x),y:p.y+t*(q.y-p.y)}
        dentro.push(c);fuori.push(c)
      }
      if(e>=0)dentro.push(q)
      if(e<=0)fuori.push(q)
      p=q;d=e
    }
    if(dentro.length<3||area(dentro)<EPS*EPS)return [sorgente]
    if(fuori.length>=3&&area(fuori)>EPS*EPS)resti.push(parte(fuori))
    a=b;interno=dentro
  }
  return resti
}

// Ogni taglio successivo opera sul residuo. Anche con tre o più oggetti
// sovrapposti, non si detrae mai due volte la stessa regione.
function esclusiva(base,tagli){
  let resti=[base]
  for(const taglio of tagli){
    if(!resti.length)return 0
    if(interni(base,taglio))resti=resti.flatMap(r=>sottrai(r,taglio))
  }
  return resti.reduce((s,r)=>s+area(r.ps),0)
}
function volume(parte,precedenti){
  const tagli=precedenti.filter(p=>interni(parte,p)&&p.min<parte.max-EPS&&p.max>parte.min+EPS)
  if(!tagli.length)return area(parte.ps)*(parte.max-parte.min)
  const quote=[parte.min,parte.max]
  for(const p of tagli){
    if(p.min>parte.min)quote.push(p.min)
    if(p.max<parte.max)quote.push(p.max)
  }
  quote.sort((a,b)=>a-b)
  let v=0
  for(let j=1;j<quote.length;j++){
    const a=quote[j-1],b=quote[j],z=(a+b)/2
    if(b>a+EPS)v+=(b-a)*esclusiva(parte,tagli.filter(p=>p.min<z&&p.max>z))
  }
  return v
}

// Le estremità rispettano il raccordo effettivo, anche obliquo. Si tratta
// separatamente ogni pilastro fra i vani e ogni porzione sopra e sotto un vano.
function prismiMuro(w,spigoli){
  const L=dist(w.a,w.b),z=quota(w),prismi=[]
  const [ap,bp,bm,am]=spigoli
  const dx=(w.b.x-w.a.x)*w.t/(2*L),dy=(w.b.y-w.a.y)*w.t/(2*L)
  function sezione(x){
    if(x<=EPS)return [ap,am]
    if(x>=L-EPS)return [bp,bm]
    const p=along(w,x)
    return [{x:p.x-dy,y:p.y+dx},{x:p.x+dy,y:p.y-dx}]
  }
  function aggiungi(a,b,h0,h1){
    if(b-a<=EPS||h1-h0<=EPS)return
    const [p,q]=sezione(a),[r,s]=sezione(b)
    prismi.push(parte([p,q,s,r],z+h0,z+h1))
  }
  let x=0
  for(const o of (w.openings||[]).slice().sort((a,b)=>a.at-b.at)){
    const a=o.at-o.w/2,b=o.at+o.w/2
    aggiungi(x,a,0,w.h);aggiungi(a,b,0,o.sill||0);aggiungi(a,b,(o.sill||0)+o.h,w.h)
    x=b
  }
  aggiungi(x,L,0,w.h)
  return prismi
}

// Intersezione di uno spigolo con un'impronta convessa. A parità di faccia
// esterna vince il primo solido, se le normali sono opposte spariscono entrambe.
function intervallo(a,b,segno,taglio,prima){
  let da=0,aFine=1,p=taglio.ps.at(-1)
  for(const q of taglio.ps){
    const l=dist(p,q)
    if(l<=EPS){p=q;continue}
    const x=prodotto(p,q,a)/l,y=prodotto(p,q,b)/l
    if(Math.abs(x)<EPS&&Math.abs(y)<EPS){
      if(!prima&&segno*((b.x-a.x)*(q.x-p.x)+(b.y-a.y)*(q.y-p.y))>0)return null
    }else if(x< -EPS&&y< -EPS)return null
    else if(x< -EPS)da=Math.max(da,x/(x-y))
    else if(y< -EPS)aFine=Math.min(aFine,x/(x-y))
    if(aFine<=da+EPS)return null
    p=q
  }
  return [da,aFine]
}
function pelle(solido,altri){
  const {ps,prismi,min,max}=solido
  const segno=verso(ps),sopra=[],sotto=[]
  for(const t of altri){
    if(t.max>max+EPS||t.prima&&Math.abs(t.max-max)<=EPS)sopra.push(t)
    if(t.min<min-EPS||t.prima&&Math.abs(t.min-min)<=EPS)sotto.push(t)
  }
  let misura=prismi.reduce((s,p)=>s+esclusiva(p,sopra)+esclusiva(p,sotto),0)
  let a=ps.at(-1)
  for(const b of ps){
    const tagli=[]
    for(const t of altri){
      const z=Math.max(t.min,min),Z=Math.min(t.max,max)
      if(Z<=z+EPS)continue
      const tratto=intervallo(a,b,segno,t,t.prima)
      if(tratto){
        const [x,X]=tratto
        tagli.push(parte([{x,y:z},{x:X,y:z},{x:X,y:Z},{x,y:Z}]))
      }
    }
    const lato=parte([{x:0,y:min},{x:1,y:min},{x:1,y:max},{x:0,y:max}])
    misura+=dist(a,b)*esclusiva(lato,tagli)
    a=b
  }
  return misura
}

export function preparaSovrapposizioni(input){
  const items=unici(input),duplicati=input.length-items.length
  const fianchi=preparaFianchi(items.filter(i=>i.kind==='wall'))
  const gruppi=new Map(),misure=new Map(),superfici=new Map()
  let esclusioni=0
  for(const i of items){
    let ps,prismi,tipo=i.kind,fattore=1,min=0,max=1,piano=''
    if(i.kind==='wall'){
      ps=fianchi.spigoli(i);prismi=prismiMuro(i,ps)
      min=quota(i);max=min+i.h
    }else if(i.kind==='solid'&&i.h>0){
      min=quota(i);max=min+i.h;ps=i.points;prismi=parti(ps,min,max)
    }else if(i.kind==='floor'||i.kind==='face'||i.kind==='solid'&&i.h===0){
      ;({ps,tipo,fattore,piano}=proiezione(i))
      prismi=parti(ps,min,max)
    }else continue
    const chiave=[i.phase||'existing',tipo,piano].join('#')
    if(!gruppi.has(chiave))gruppi.set(chiave,[])
    gruppi.get(chiave).push({i,ps,prismi,fattore,min,max,...riquadro(ps)})
  }
  for(const gruppo of gruppi.values())for(const [k,s] of gruppo.entries()){
    const altri=[]
    for(let j=0;j<gruppo.length;j++){
      const t=gruppo[j]
      if(k===j||!vicini(s,t)||t.min>s.max+EPS||s.min>t.max+EPS)continue
      if(j<k||s.i.kind==='solid'&&s.i.h>0)
        for(const p of t.prismi)altri.push({...p,prima:j<k})
    }
    const prima=altri.filter(p=>p.prima)
    const somma=s.prismi.reduce((n,p)=>n+area(p.ps)*(p.max-p.min),0)
    const residuo=prima.length?s.prismi.reduce((n,p)=>n+volume(p,prima),0):somma
    let ridotto=residuo<somma-EPS
    misure.set(s.i,residuo*s.fattore)
    if(s.i.kind==='solid'&&s.i.h>0){
      const esposta=pelle(s,altri)
      superfici.set(s.i,esposta)
      const perimetro=s.ps.reduce((n,a,j)=>n+dist(a,s.ps[(j+1)%s.ps.length]),0)
      if(esposta<2*area(s.ps)+perimetro*s.i.h-EPS)ridotto=true
    }
    if(ridotto)esclusioni++
  }
  const misura=i=>misure.get(i)??0
  return {items,fianchi,duplicati,esclusioni,pavimento:misura,muro:misura,solido:misura,
    superficieSolido:i=>superfici.get(i)??0}
}
