// In pianta Y cresce verso il basso. La normale (-dy, dx) punta a destra.
const EPS=1e-8
const delta=(a,b)=>({x:b.x-a.x,y:b.y-a.y})
const cross=(a,b)=>a.x*b.y-a.y*b.x
const dot=(a,b)=>a.x*b.x+a.y*b.y
const shift=(p,u,d)=>({x:p.x+d*u.x,y:p.y+d*u.y})

export function wallAxisPoints(a,b,t,side='center'){
  const u=delta(a,b),length=Math.hypot(u.x,u.y)
  const sign=side==='right'?1:side==='left'?-1:0
  if(!sign||length<EPS)return {a:{x:a.x,y:a.y},b:{x:b.x,y:b.y}}
  const n={x:-u.y/length,y:u.x/length},d=sign*t/2
  return {a:shift(a,n,d),b:shift(b,n,d)}
}

// Controlla che la testata sia ancora sul vertice tracciato, prima di
// raccordare i soli muri consecutivi. I vani dipendono dalla posizione di A.
function end(w,p,pivot){
  if(!(w.t>=.04&&w.t<=.8)||w.openings?.length)return null
  const d=delta(w.a,w.b),length=Math.hypot(d.x,d.y)
  if(!(length>=.1-EPS))return null
  const u={x:d.x/length,y:d.y/length},offset=delta(pivot,p)
  if(Math.abs(dot(u,offset))>EPS)return null
  const distance=cross(u,offset)
  if(Math.abs(distance)<EPS)return {u,length,side:0}
  if(Math.abs(Math.abs(distance)-w.t/2)>EPS)return null
  return {u,length,side:Math.sign(distance)}
}

// Stessi limiti di wallJoins in render.js. Ogni testata può impegnare
// meno di metà della lunghezza residua, anche se il tratto viene accorciato.
const safe=(length,t,cut)=>length>=.1-EPS&&Math.abs(cut)<Math.min(2*t,length/2-.0001)

export function joinWallAxes(previous,next,pivot){
  if(!previous||!next||previous===next||!pivot)return false
  const a=end(previous,previous.b,pivot),b=end(next,next.a,pivot)
  if(!a||!b||a.side!==b.side)return false
  const sin=cross(a.u,b.u),cos=dot(a.u,b.u)
  const gap=delta(previous.b,next.a)
  if(Math.abs(sin)<.05){
    // In prosecuzione rettilinea non serve un taglio. Nessun raccordo a U.
    return cos>0&&Math.hypot(gap.x,gap.y)<EPS
  }
  const da=cross(gap,b.u)/sin,db=cross(gap,a.u)/sin
  const cutA=(cos*previous.t-next.t)/(2*sin)
  const cutB=(previous.t-cos*next.t)/(2*sin)
  if(!safe(a.length+da,previous.t,cutA)||!safe(b.length-db,next.t,cutB))return false
  const joint=shift(previous.b,a.u,da)
  if(!(Math.abs(joint.x)<=200&&Math.abs(joint.y)<=200))return false
  previous.b=joint
  next.a={...joint}
  return true
}
