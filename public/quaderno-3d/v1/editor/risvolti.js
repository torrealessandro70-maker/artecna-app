import {planeArea} from './kernel.js'

// Tutte le misure sono in metri. Le testate possono essere inclinate
// rispetto all'asse. Lo spessore è la distanza normale fra i due fianchi.
const eps=1e-8, shift=.005
const sub=(p,q)=>({x:p.x-q.x,y:p.y-q.y})
const mid=(p,q)=>({x:(p.x+q.x)/2,y:(p.y+q.y)/2})
const dot=(u,v)=>u.x*v.x+u.y*v.y
const cross=(u,v)=>u.x*v.y-u.y*v.x
const len=u=>Math.hypot(u.x,u.y)
const signed=ps=>ps.reduce((s,p,i)=>s+cross(sub(p,ps[0]),sub(ps[(i+1)%ps.length],ps[0])),0)/2
const simple=ps=>planeArea(ps.map(({x,y})=>({x,y,z:0})))
const straight=ps=>ps.filter((q,i)=>{
  const p=ps[(i+ps.length-1)%ps.length],r=ps[(i+1)%ps.length]
  return Math.abs(cross(sub(q,p),sub(r,p)))>eps*len(sub(r,p))
})

// p e q sono sul lato -n, r e s sul lato +n. Un cambio di verso
// scambia i tagli ma non ne cambia i segni, poiché inverte anche n.
function section([p,q,r,s],slack,isolated){
  const a=mid(p,s),b=mid(q,r),v=sub(b,a),L=len(v)
  if(L<.1-eps)return null
  const u={x:v.x/L,y:v.y/L},n={x:-u.y,y:u.x}
  const ta=sub(s,p),tb=sub(r,q),t=dot(sub(mid(s,r),mid(p,q)),n)
  const cutA=dot(u,ta)/2,cutB=dot(u,tb)/2
  if(t<.04-eps||t>.8+eps||Math.max(Math.abs(cutA),Math.abs(cutB))>1.5*t+eps||
    Math.abs(cutA)+Math.abs(cutB)>L-.001+eps)return null
  // Una testata quasi a squadra di un rettangolo isolato resta affidata
  // alla rettifica normale. Escludere anche cunei con forte rastremazione.
  const taper=Math.abs(cutB-cutA)
  const square=Math.min(Math.abs(cutA),Math.abs(cutB))<eps
  if(isolated&&taper>eps&&(square&&taper<=Math.max(shift,.04*t)+eps||taper>t/2+eps))return null
  const error=dot(sub(q,p),n)
  if(Math.abs(error)>slack+eps)return null
  const k=Math.abs(v.x)>=Math.abs(v.y)?'x':'y'
  const axis=v[k]<0?{a:b,b:a,cutA:cutB,cutB:cutA}:{a,b,cutA,cutB}
  return {wall:{...axis,t:Math.min(.8,Math.max(.04,t))},n,error}
}

// Ogni spigolo condiviso ha una sola posizione. Avvicinare i fianchi
// al parallelismo sulla normale locale e ricontrollare tutti i giunti.
// Nei profili suddivisi con un prolungamento, il taglio resta fisso.
function recover(ps,start,adjust,isolated,fixed){
  const n=ps.length,coords=ps.map(p=>({...p}))
  const faces=[]
  for(let i=0;i<n/2-1;i++){
    const face=[start+i,start+i+1,start+n-i-2,start+n-i-1].map(k=>k%n)
    if(!section(face.map(k=>coords[k]),adjust?2*shift:0,isolated))return null
    faces.push(face)
  }
  for(let pass=0;pass<(adjust?32:1);pass++){
    let changed=false
    const walls=[]
    for(const face of faces){
      const shape=section(face.map(k=>coords[k]),adjust?2*shift:0,isolated)
      if(!shape)return null
      const {wall,n:normal,error}=shape
      walls.push(wall)
      if(!adjust||Math.abs(error)<1e-11)continue
      changed=true
      for(const [a,b] of [[face[0],face[1]],[face[2],face[3]]]){
        const left=fixed.has(ps[a]),right=fixed.has(ps[b])
        if(left&&right)continue
        const d=error/(left||right?1:2)
        for(const [k,amount] of [[a,d],[b,-d]]){
          if(fixed.has(ps[k]))continue
          const p=coords[k]
          // Preferire lo scorrimento sul tratto vicino per conservare
          // la direzione dei risvolti anche se il fianco è fuori asse.
          const step=k===a?-1:1,dir=sub(coords[(k+coords.length+step)%coords.length],p)
          const ratio=dot(dir,normal),axis=Math.abs(ratio)>.55*len(dir)?dir:normal
          const stepSize=amount/dot(axis,normal)
          p.x+=axis.x*stepSize;p.y+=axis.y*stepSize
          if(len(sub(p,ps[k]))>shift+eps)return null
        }
      }
    }
    if(!changed){
      if(pass){
        if(Math.abs(signed(coords)/signed(ps)-1)>.02+eps)return null
        try{simple(coords)}catch{return null}
      }
      return walls
    }
  }
  return null
}

// Prolungare uno dei lati di un gradino fino al primo bordo, anche
// obliquo. Il taglio divide il poligono senza riempire i rientri.
function divide(ps,from){
  const p=ps[0],v=sub(p,from)
  let hit=null
  for(let j=1;j<ps.length-1;j++){
    const a=ps[j],b=ps[j+1],e=sub(b,a),delta=sub(a,p)
    const den=cross(v,e)
    if(Math.abs(den)<=eps*len(v)*len(e))continue
    const d=cross(delta,e)/den,u=cross(delta,v)/den
    if(d<=eps||u< -eps||u>1+eps||hit&&d>=hit.d)continue
    hit={a,b,d,u,j}
  }
  if(!hit||hit.d*len(v)>.8+eps)return null
  const {a,b,d,u,j}=hit
  const q=u<=eps?a:u>=1-eps?b:{x:p.x+d*v.x,y:p.y+d*v.y}
  const first=ps.slice(0,j+1),second=ps.slice(j+1)
  if(q!==a)first.push(q)
  if(q!==b)second.unshift(q)
  second.unshift(p)
  const parts=[straight(first),straight(second)]
  if(parts.some(r=>r.length<4||r.length>=ps.length||signed(r)<=eps))return null
  return {parts,lock:q===a||q===b?[q,p,from]:[a,b,q,p,from]}
}

function solve(ps,adjust,budget,fixed=new Set()){
  const n=ps.length
  if((budget.left-=n*n)<0)return null
  const u=sub(ps[1],ps[0])
  const square=ps.every((p,i)=>{
    const v=sub(p,ps[(i+1)%n])
    return Math.min(Math.abs(cross(u,v)),Math.abs(dot(u,v)))<=eps*len(u)
  })
  if(n%2===0&&(n===4||!square)){
    // Preferire il lato lungo quando entrambi gli assi sono ammissibili.
    const starts=Array.from({length:n/2},(_,i)=>i)
    if(n===4&&len(sub(ps[2],ps[1]))>len(sub(ps[1],ps[0])))starts.reverse()
    for(const start of starts){
      const walls=recover(ps,start,adjust,n===4&&!fixed.size,fixed)
      if(walls)return walls
    }
  }
  for(let i=0;i<n&&budget.left>0;i++){
    const p=ps[i],a=ps[(i+n-1)%n],b=ps[(i+1)%n]
    if(cross(sub(p,a),sub(b,p))>=0)continue
    const ring=ps.slice(i).concat(ps.slice(0,i))
    for(const from of [a,b]){
      const division=divide(ring,from)
      if(!division)continue
      const {parts,lock}=division,locked=new Set([...fixed,...lock])
      const first=solve(parts[0],adjust,budget,locked)
      if(!first)continue
      const second=solve(parts[1],adjust,budget,locked)
      if(second)return first.concat(second)
    }
  }
  return null
}

// Un gradino di pochi millimetri può interrompere un fianco, oppure
// lasciare due testate quasi in linea. Usa gli assi dei risvolti veri:
// non si presuppone che la pianta sia allineata alla griglia.
function alignSteps(ps){
  const dirs=ps.map((p,i)=>sub(ps[(i+1)%ps.length],p)).filter(v=>len(v)>=.04)
  let best=2,axis
  for(const d of dirs){
    const u={x:d.x/len(d),y:d.y/len(d)}
    const count=dirs.filter(v=>Math.min(Math.abs(cross(u,v)),Math.abs(dot(u,v)))<=eps).length
    if(count>best){best=count;axis=u}
  }
  if(!axis)return null
  const pts=ps.map(p=>({x:dot(axis,p),y:cross(axis,p)}))
  let changed=false
  for(const k of ['x','y']){
    const order=pts.slice().sort((a,b)=>a[k]-b[k])
    for(let i=0;i<order.length;){
      let end=i+1
      while(end<order.length&&order[end][k]-order[i][k]<=shift)end++
      const lo=order[i][k],hi=order[end-1][k]
      if(hi-lo>eps)changed=true
      while(i<end)order[i++][k]=(lo+hi)/2
    }
  }
  if(!changed)return null
  const aligned=pts.map(({x,y})=>({x:axis.x*x-axis.y*y,y:axis.y*x+axis.x*y}))
    .filter((p,i,a)=>len(sub(p,a[(i+a.length-1)%a.length]))>eps)
  try{simple(aligned)}catch{return null}
  return signed(aligned)>eps?straight(aligned):null
}

function closeToWalls(ps,walls){
  const edges=[]
  for(const {a,b,t,cutA,cutB} of walls){
    const u=sub(b,a),d=len(u)
    const corner=(p,c,s)=>({x:p.x+s*(u.x*c-u.y*t/2)/d,y:p.y+s*(u.y*c+u.x*t/2)/d})
    for(const s of [-1,1]){
      edges.push([corner(a,cutA,s),corner(b,cutB,s)])
      const p=s===1?a:b,c=s===1?cutA:cutB
      edges.push([corner(p,c,-1),corner(p,c,1)])
    }
  }
  return ps.every(p=>edges.some(([a,b])=>{
    const d=sub(b,a),v=sub(p,a),k=Math.max(0,Math.min(1,dot(v,d)/dot(d,d)))
    return Math.hypot(v.x-k*d.x,v.y-k*d.y)<=shift+eps
  }))
}

export function risvolti(points,{adatta=false}={}){
  if(!Array.isArray(points)||points.length<4||points.length>257||
     points.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||
       Math.abs(p.x)>200||Math.abs(p.y)>200||!Number.isFinite(p.z??0)||
       Math.abs((p.z??0)-(points[0].z??0))>eps))return null
  if(len(sub(points[0],points.at(-1)))<eps)points=points.slice(0,-1)
  let area
  try{area=simple(points)}catch{return null}
  const outline=straight(points)
  if(outline.length<4)return null
  if(signed(outline)<0)outline.reverse()
  // Partire dal lato dominante rende indipendente il risultato dalla
  // posizione del primo clic per i profili con più scomposizioni valide.
  const lengths=outline.map((p,i)=>len(sub(outline[(i+1)%outline.length],p)))
  const start=lengths.indexOf(Math.max(...lengths))
  const ps=outline.slice(start).concat(outline.slice(0,start))
  const length=w=>len(sub(w.a,w.b))
  for(const step of adatta?[0,2,1]:[0]){
    const ring=step===2?alignSteps(ps):ps
    if(!ring||ring.length<4)continue
    const walls=solve(ring,step>0,{left:200000})
    if(!walls)continue
    const total=walls.reduce((sum,w)=>sum+length(w)*w.t,0)
    if(Math.abs(total-area)>eps+(step ? .02*area : 0))continue
    if(step&&!closeToWalls(points,walls))continue
    return walls.sort((a,b)=>length(b)-length(a))
  }
  return null
}
