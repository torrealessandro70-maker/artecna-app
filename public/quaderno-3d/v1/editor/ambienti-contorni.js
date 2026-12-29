import {dist} from './geometry.js'
import {preparaFianchi} from './fianchi.js'

const eps=1e-8
const between=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})
const cross=(a,b,p)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
const sides=['side+','b','side-','a']

// I quattro spigoli di ogni muro seguono il verso orario in coordinate
// cartesiane. Per ciascun bordo ricaviamo l'intervallo coperto dall'altro
// muro, comprese testate in battuta e sovrapposizioni collineari.
function copertura(a,b,other,first){
  let lo=0,hi=1
  for(const [j,p] of other.entries()){
    const q=other[(j+1)%4],tolerance=eps*dist(p,q)
    const v=cross(p,q,a),w=cross(p,q,b)
    if(v>tolerance&&w>tolerance)return
    if(Math.abs(v)<=tolerance&&Math.abs(w)<=tolerance){
      if(first&&(b.x-a.x)*(q.x-p.x)+(b.y-a.y)*(q.y-p.y)>0)return
    }else if(v>tolerance)lo=Math.max(lo,v/(v-w))
    else if(w>tolerance)hi=Math.min(hi,v/(v-w))
    if(lo>=hi)return
  }
  return {lo,hi}
}

function fianchiLiberi(walls){
  const profili=preparaFianchi(walls)
  const list=walls.map((w,index)=>{
    const points=profili.spigoli(w),xs=points.map(p=>p.x),ys=points.map(p=>p.y)
    return {w,index,points,x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys)}
  })
  const edges=[]
  for(const i of list){
    const others=list.filter(t=>t!==i&&t.x1>=i.x0-eps&&t.x0<=i.x1+eps&&t.y1>=i.y0-eps&&t.y0<=i.y1+eps)
    for(const [j,a] of i.points.entries()){
      const b=i.points[(j+1)%4],cuts=[]
      for(const other of others){
        const cut=copertura(a,b,other.points,i.index<other.index)
        if(cut)cuts.push(cut)
      }
      cuts.sort((p,q)=>p.lo-q.lo)
      let at=0
      for(const {lo,hi} of [...cuts,{lo:1,hi:1}]){
        if((lo-at)*dist(a,b)>eps)edges.push({a:between(a,b,at),b:between(a,b,lo),wall:i.w,side:sides[j]})
        at=Math.max(at,hi)
      }
    }
  }
  if(edges.length>30000)throw Error('Troppi incroci sul piano. Isola una parte del disegno con Livelli.')
  return edges
}

// La faccia libera è sempre a sinistra. Dove due spigoli si toccano si
// prosegue col primo bordo in senso orario rispetto al raggio di ritorno.
function cicli(edges){
  const cells=new Map(),fixed=1e7
  function vertex(p){
    const x=Math.round(p.x*fixed),y=Math.round(p.y*fixed)
    for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
      const v=cells.get(i+','+j)
      if(v&&dist(v.p,p)<1/fixed)return v
    }
    const v={p,out:[]}
    cells.set(x+','+y,v)
    return v
  }
  for(const e of edges){
    e.start=vertex(e.a)
    e.end=vertex(e.b)
    e.angle=Math.atan2(e.b.y-e.a.y,e.b.x-e.a.x)
    if(e.start!==e.end)e.start.out.push(e)
  }
  const rings=[],seen=new Set()
  for(const start of edges){
    if(seen.has(start)||start.start===start.end)continue
    let e=start,area=0
    const path=[]
    while(e&&!seen.has(e)){
      seen.add(e)
      path.push(e)
      area+=cross(start.a,e.a,e.b)/2
      let min=Infinity,next
      for(const n of e.end.out){
        const angle=(e.angle+3*Math.PI-n.angle)%(2*Math.PI)
        if(angle<min){min=angle;next=n}
      }
      e=next
    }
    if(e===start&&Math.abs(area)>eps)rings.push({path,area,points:path.map(e=>e.a)})
  }
  return rings
}

export function contiene(points,p){
  let inside=false,q=points.at(-1)
  for(const r of points){
    if((r.y>p.y)!==(q.y>p.y)&&p.x<(q.x-r.x)*(p.y-r.y)/(q.y-r.y)+r.x)inside=!inside
    q=r
  }
  return inside
}

// Anche una parete isolata in mezzo al locale sottrae pavimento e aggiunge
// due fianchi e le testate. Non si assegna l'isola anche alla stanza esterna.
export function vaniChiusi(walls){
  const rings=cicli(fianchiLiberi(walls))
  const rooms=rings.filter(r=>r.area>0).sort((a,b)=>a.area-b.area).map(r=>({...r,islands:[]}))
  for(const island of rings){
    if(island.area>=0)continue
    const owner=rooms.find(r=>r.area>-island.area&&contiene(r.points,island.points[0]))
    if(owner)owner.islands.push(island)
  }
  return rooms
}
