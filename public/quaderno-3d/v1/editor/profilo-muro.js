import {planeArea} from './kernel.js'
import {geometry} from './render.js'

// Quote in metri. La tolleranza normale rimane un decimo di millimetro.
const tolerance=.0001,adjustment=.005,eps=1e-8
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2})
const same=(a,b)=>a.x===b.x&&a.y===b.y
const cross=(a,b,c)=>(b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)
const invalid=()=>{throw Error('Scegli un profilo di muro chiuso e senza incroci, con lati a squadra.')}
const limits=()=>{throw Error('Il profilo non forma muri di spessore da 4 a 80 cm e lunghezza di almeno 10 cm.')}

function align(points,key,range){
  const sorted=points.slice().sort((a,b)=>a[key]-b[key])
  for(let i=0;i<sorted.length;){
    let end=i+1
    while(end<sorted.length&&sorted[end][key]-sorted[i][key]<=range)end++
    const mid=(sorted[end-1][key]+sorted[i][key])/2
    while(i<end)sorted[i++][key]=mid
  }
}

function corners(ps){
  return ps.filter((p,i)=>{
    const a=ps[(i+ps.length-1)%ps.length],b=ps[(i+1)%ps.length]
    if(same(p,a)||p.x!==a.x&&p.y!==a.y)invalid()
    if(cross(a,p,b))return true
    if((p.x-a.x)*(b.x-p.x)+(p.y-a.y)*(b.y-p.y)<=0)invalid()
    return false
  })
}

function winding(ps){
  let twice=0
  for(let i=0;i<ps.length;i++){
    const a=ps[i],b=ps[(i+1)%ps.length]
    twice+=a.x*b.y-b.x*a.y
    for(let j=i+2;j<ps.length;j++){
      if(i===0&&j===ps.length-1)continue
      const c=ps[j],d=ps[(j+1)%ps.length]
      // I segmenti sono già paralleli agli assi locali.
      if(['x','y'].every(k=>Math.max(a[k],b[k])>=Math.min(c[k],d[k])&&
        Math.max(c[k],d[k])>=Math.min(a[k],b[k])))invalid()
    }
  }
  if(!twice)invalid()
  return Math.sign(twice)
}

function rectangle(ps){
  const p=ps[0],q=ps[2],x=Math.abs(q.x-p.x),y=Math.abs(q.y-p.y)
  const length=Math.max(x,y),t=Math.min(x,y)
  if(t<.04-eps||t>.8+eps||length<.1-eps)return null
  const cx=(p.x+q.x)/2,cy=(p.y+q.y)/2
  const a=x>=y?{x:p.x,y:cy}:{x:cx,y:p.y}
  const b=x>=y?{x:q.x,y:cy}:{x:cx,y:q.y}
  return {a,b,t:Math.min(.8,Math.max(.04,t)),length}
}

// Un quadrato pieno di lato superiore a 80 cm non può stare in un muro
// né essere attraversato da un taglio ammissibile. Scartalo prima di
// esplorare le diramazioni di un pavimento con molte rientranze.
function tooWide(ps){
  const coordinates=k=>[...new Set(ps.map(p=>p[k]))].sort((a,b)=>a-b)
  const xs=coordinates('x'),ys=coordinates('y'),start=xs.map(()=>ys[0])
  for(let i=1;i<ys.length;i++){
    const y=(ys[i-1]+ys[i])/2
    const edges=ps.filter((p,j)=>(p.y>y)!==(ps[(j+1)%ps.length].y>y)).map(p=>p.x).sort((a,b)=>a-b)
    let k=0
    for(let j=0;j<xs.length;j++){
      const x=xs[j]
      while(k<edges.length&&x>=edges[k+1])k+=2
      if(k>=edges.length||x<edges[k]||edges[k+1]-x<=.8+eps)start[j]=ys[i]
      else if(ys[i]-start[j]>.8+eps)return true
    }
  }
  return false
}

// Prolunga un fianco dall'angolo rientrante fino al primo lato opposto.
// Il taglio si ferma sul filo del muro passante, evitando sovrapposizioni
// e raccordi a mitra fra le due testate nel motore di visualizzazione.
function cut(ps,from){
  const start=ps[0],u=start.x===from.x?'y':'x',v=u==='x'?'y':'x'
  const sign=Math.sign(start[u]-from[u])
  let distance=Infinity,at=-1
  for(let j=1;j<ps.length-1;j++){
    const a=ps[j],b=ps[j+1],d=sign*(a[u]-start[u])
    if(a[u]===b[u]&&d>0&&d<distance&&
       start[v]>=Math.min(a[v],b[v])&&start[v]<=Math.max(a[v],b[v])){
      distance=d;at=j
    }
  }
  if(distance>.8+eps)return null
  const end={[u]:ps[at][u],[v]:start[v]}
  const left=ps.slice(0,at+1),right=ps.slice(at+1)
  if(!same(end,ps[at]))left.push(end)
  if(!same(end,ps[at+1]))right.unshift(end)
  right.unshift(start)
  const parts=[corners(left),corners(right)]
  let longest=0
  for(const part of parts){
    if(part.length===4){
      const wall=rectangle(part)
      if(!wall)return null
      longest=Math.max(longest,wall.length)
    }
  }
  return {parts,distance,longest,through:same(end,ps[at])||same(end,ps[at+1])}
}

function split(ps,sign,budget){
  if(ps.length===4){
    const wall=rectangle(ps)
    return wall?[wall]:null
  }
  if((budget.left-=ps.length**2)<0)throw Error('Profilo troppo complesso. Seleziona un tratto di muro più semplice.')
  const candidates=[]
  for(let i=0;i<ps.length;i++){
    const start=ps[i],a=ps[(i+ps.length-1)%ps.length],b=ps[(i+1)%ps.length]
    if(cross(a,start,b)*sign>0)continue
    const ring=ps.slice(i).concat(ps.slice(0,i))
    for(const from of [a,b]){
      const option=cut(ring,from)
      if(option)candidates.push(option)
    }
  }
  // Alle T privilegiamo il taglio tra due angoli rientranti. A parità
  // conserviamo il tratto più lungo per poterci collocare porte e infissi.
  candidates.sort((a,b)=>b.through-a.through||b.longest-a.longest||a.distance-b.distance)
  for(const {parts} of candidates){
    const first=split(parts[0],sign,budget)
    if(!first)continue
    const second=split(parts[1],sign,budget)
    if(second)return first.concat(second)
  }
  return null
}

// Per una spezzata senza rami cerchiamo le due testate e risaliamo lungo
// i fianchi opposti. Anche con angoli fuori squadra l'asse passa per il
// centro di ogni giunto a mitra. Accettiamo solo raccordi che il disegno
// in pianta ricostruisce con gli stessi quattro spigoli per ciascun tratto.
function bentStrip(points){
  const ps=points.filter((b,i)=>{
    const a=points[(i+points.length-1)%points.length],c=points[(i+1)%points.length]
    return Math.abs(cross(a,b,c))>eps*distance(a,c)
  })
  const n=ps.length
  if(n<6||n%2)return null
  for(let i=0;i<n/2;i++){
    const walls=[],parts=[]
    let p=ps[i],q=ps[i+1],a=mid(p,q)
    if(distance(p,q)>.8+eps)continue
    for(let j=1;j<n/2;j++){
      const r=ps[(i+n-j)%n],s=ps[i+1+j],b=mid(r,s)
      const length=distance(a,b)
      if(length<.1-eps)break
      const width=cross(a,b,p)*2/length,t=Math.abs(width)
      if(t<.04-eps||t>.8+eps||Math.abs(width-cross(a,b,r)*2/length)>eps)break
      walls.push({a,b,t:Math.min(.8,Math.max(.04,t))})
      parts.push(width<0?[p,r,s,q]:[q,s,r,p])
      a=b;p=r;q=s
    }
    if(walls.length!==n/2-1)continue
    const items=walls.map((w,k)=>({...w,id:String(k),kind:'wall',h:1,openings:[]}))
    const {faces}=geometry({plan:true,az:0},{items},{})
    if(faces.length===walls.length&&faces.every(f=>f.v.every((v,k)=>distance(v,parts[f.id][k])<eps)))
      return walls
  }
  return null
}

// Anche nei profili obliqui l'origine A delle misure segue il verso
// crescente della coordinata dominante, indipendentemente dal tracciamento.
function orient(walls){
  return walls.map(({a,b,t})=>{
    const k=Math.abs(a.x-b.x)>=Math.abs(a.y-b.y)?'x':'y'
    return a[k]<=b[k]?{a,b,t}:{a:b,b:a,t}
  }).sort((w,v)=>distance(v.a,v.b)-distance(w.a,w.b))
}

function frame(points){
  let longest=0,c=1,s=0,u=0,v=0
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length]
    const x=b.x-a.x,y=b.y-a.y,d=Math.hypot(x,y)
    if(d>longest){longest=d;c=x/d;s=y/d}
    // La media di 4 volte l'angolo riunisce in un'unica direzione
    // i lati ortogonali. I lati lunghi hanno più peso dei ritorni corti.
    const theta=4*Math.atan2(y,x)
    u+=d*d*Math.cos(theta);v+=d*d*Math.sin(theta)
  }
  const angle=Math.atan2(v,u)/4
  return [{c,s},{c:Math.cos(angle),s:Math.sin(angle)}]
}

function orthogonal(points,{c,s},originalArea=0){
  const raw=points.map(({x,y})=>({x:x*c+y*s,y:y*c-x*s}))
  let ps=raw.map(p=>({...p}))
  const range=originalArea?adjustment*2:tolerance
  align(ps,'x',range);align(ps,'y',range)
  if(originalArea){
    if(ps.some((p,i)=>distance(p,raw[i])>adjustment+eps))invalid()
    // Un piccolo smusso o uno scarto di chiusura può essere diventato
    // un punto solo. Verificare poi di nuovo incroci e area della sagoma.
    ps=ps.filter((p,i)=>!same(p,ps[(i+1)%ps.length]))
  }
  const ring=corners(ps),sign=winding(ring)
  if(originalArea){
    const area=ring.reduce((sum,p,i)=>sum+cross(ring[0],p,ring[(i+1)%ring.length]),0)/2
    if(Math.abs(Math.abs(area)-originalArea)>originalArea*.02+eps)invalid()
  }
  if(ring.length>4&&tooWide(ring))limits()
  const walls=split(ring,sign,{left:3000000})
  if(!walls)limits()
  const world=({x,y})=>({x:x*c-y*s,y:x*s+y*c})
  return orient(walls.map(w=>({a:world(w.a),b:world(w.b),t:w.t})))
}

export function profiloMuro(points,{adatta=false}={}){
  if(!Array.isArray(points)||points.length<4||points.length>257||
     points.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||Math.abs(p.x)>200||Math.abs(p.y)>200||
       !Number.isFinite(p.z??0)||Math.abs((p.z??0)-(points[0].z??0))>eps))invalid()
  if(same(points[0],points.at(-1)))points=points.slice(0,-1)
  const frames=frame(points)
  try{return orthogonal(points,frames[0])}
  catch(error){
    if(points.length<6&&!adatta)throw error
    let area
    try{area=planeArea(points.map(p=>({...p,z:0})))}
    catch{throw error}
    const bent=bentStrip(points)
    if(bent)return orient(bent)
    if(adatta){
      for(const axes of frames.reverse()){
        try{return orthogonal(points,axes,area)}
        catch{ /* Il profilo deve essere ricostruibile per intero. */ }
      }
    }
    throw error
  }
}
