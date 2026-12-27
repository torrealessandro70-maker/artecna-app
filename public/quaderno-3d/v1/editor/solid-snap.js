import {asMesh,faceNormal} from './kernel.js'

const eps=1e-7
const diff=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z})
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x})
const unit=p=>{const s=Math.hypot(p.x,p.y,p.z);return {x:p.x/s,y:p.y/s,z:p.z/s}}
const top=i=>i.points.map(p=>({...p,z:(i.z||0)+i.h}))

export function pullingPlane(i,fi){
  if(i.kind==='solid'&&(!i.h||fi===1||fi===null))return {points:top(i),normal:{x:0,y:0,z:1}}
  if(i.kind==='face')return {points:i.points,normal:faceNormal(i.points)}
  const m=asMesh(i),loop=m.faces[fi]
  if(!loop)throw Error('Scegli una faccia visibile.')
  const points=loop.map(k=>m.vertices[k])
  return {points,normal:faceNormal(points)}
}

// Lavoriamo sulla geometria intera anche dal lato posteriore del solido.
// Il piano va raggiunto nella direzione di spinta, indipendentemente da
// come appare sullo schermo o dal verso in cui è stato disegnato il profilo.
function* surfaces(i){
  if(i.kind==='face'){yield i.points;return}
  if(i.kind==='mesh'){
    for(const f of i.faces)yield f.map(k=>i.vertices[k])
    return
  }
  if(!['floor','solid'].includes(i.kind))return
  const z=(i.z||0)-(i.kind==='floor'?i.h:0)
  const low=i.points.map(p=>({...p,z}))
  yield low
  if(!i.h)return
  const high=low.map(p=>({...p,z:z+i.h}))
  yield high
  for(let j=0;j<low.length;j++){
    const k=(j+1)%low.length
    yield [low[j],low[k],high[k],high[j]]
  }
}

function inside(p,loop){
  let odd=false
  for(let j=0,k=loop.length-1;j<loop.length;k=j++){
    const a=loop[k],b=loop[j]
    if((a.y>p.y)!==(b.y>p.y)&&p.x<a.x+(b.x-a.x)*(p.y-a.y)/(b.y-a.y))odd=!odd
  }
  return odd
}
const det=(a,b,p)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
function pointGap(p,a,b){
  const x=b.x-a.x,y=b.y-a.y
  const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1)))
  return Math.hypot(p.x-a.x-t*x,p.y-a.y-t*y)
}
function gap(A,B,limit){
  if(inside(A[0],B)||inside(B[0],A))return 0
  let best=Infinity
  for(let i=0;i<A.length;i++){
    const a=A[i],b=A[(i+1)%A.length]
    for(let j=0;j<B.length;j++){
      const c=B[j],d=B[(j+1)%B.length]
      if(Math.max(a.x,b.x)+limit<Math.min(c.x,d.x)||Math.max(c.x,d.x)+limit<Math.min(a.x,b.x)||
        Math.max(a.y,b.y)+limit<Math.min(c.y,d.y)||Math.max(c.y,d.y)+limit<Math.min(a.y,b.y))continue
      if(det(a,b,c)*det(a,b,d)<0&&det(c,d,a)*det(c,d,b)<0)return 0
      best=Math.min(best,pointGap(a,c,d),pointGap(b,c,d),pointGap(c,a,b),pointGap(d,a,b))
      if(best<eps)return 0
    }
  }
  return best
}

// Preparazione una sola volta per trascinamento. Una faccia distante è
// un riferimento solo se si vede il punto di arrivo della guida.
export function parallelPlanes({points,normal:n},id,items,reach,cam=null){
  const origin=points[0],u=unit(diff(points[1],origin)),v=cross(n,u)
  const uv=p=>({x:dot(diff(p,origin),u),y:dot(diff(p,origin),v)})
  const source=points.map(uv),planes=[]
  for(const other of items){
    if(other.id===id)continue
    let index=other.kind==='solid'&&!other.h?1:0
    for(const loop of surfaces(other)){
      const fi=index++
      const delta=dot(diff(loop[0],origin),n)
      if(Math.abs(delta)<eps||loop.some(p=>Math.abs(dot(diff(p,origin),n)-delta)>eps))continue
      const flat=loop.map(uv),distance=gap(source,flat,reach),far=distance>reach
      if(far&&!cam)continue
      let point=null,best=Infinity
      for(const [k,p] of flat.entries()){
        const length=Math.hypot(p.x,p.y)
        if(length>=best)continue
        if(far){
          const a=loop[k],q=cam.project(a.x,a.y,a.z)
          if(q.x<0||q.y<0||q.x>cam.w||q.y>cam.h)continue
        }
        best=length;point=loop[k]
      }
      if(point)planes.push({id:other.id,fi,delta,distance:far?best:distance,far,loop,point})
    }
  }
  return planes
}

export function solidSnap(planes,proposed,pixels,min=-Infinity,max=Infinity,reference=null){
  let best=null,score=Infinity
  for(const plane of planes){
    const {delta,distance}=plane
    if(delta<min||delta>max||delta*proposed<=0)continue
    const miss=Math.abs(proposed-delta)
    const tolerance=Math.min(.2,(plane.far&&plane!==reference?7:10)/pixels)
    if(miss>tolerance+eps)continue
    if(plane===reference)return plane
    const rank=miss*pixels+(plane.far?1:0)+Math.min(.9,distance*.01)
    if(rank<score){score=rank;best=plane}
  }
  return best
}
