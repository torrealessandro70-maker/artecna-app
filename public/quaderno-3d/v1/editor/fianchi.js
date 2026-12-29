// Coordinate locali in metri. x segue il verso A → B, z parte dalla base
// del muro. Le estremità dei due fianchi non coincidono con quelle in asse.
import {area,dist,wallCorners} from './geometry.js'
import {wallJoins} from './render.js'
import {pianoDi,zoneFaccia} from './linea-faccia.js'

const EPS=1e-8
const dot=(u,v)=>u.x*v.x+u.y*v.y

function profilo(w,join,index){
  const {a,b,t}=w,L=dist(a,b)
  const u={x:(b.x-a.x)/L,y:(b.y-a.y)/L},n={x:-u.y,y:u.x}
  const openings=[...(w.openings||[])].sort((a,b)=>a.at-b.at)
  const first=openings[0],last=openings.at(-1)
  // Gli stessi vincoli di render.js evitano di raccordare oltre lo stipite.
  const cutA=w.cutA??join(w,a,1,u,n,first?first.at-first.w/2:L/2)
  const cutB=w.cutB??join(w,b,-1,u,n,last?L-last.at-last.w/2:L/2)
  const corners=wallCorners({...w,cutA,cutB})
  const px=corners.map(p=>p.x),py=corners.map(p=>p.y)
  return {w,index,L,u,n,t,openings,cutA,cutB,corners,z:w.z??0,
    minX:Math.min(...px),maxX:Math.max(...px),minY:Math.min(...py),maxY:Math.max(...py)}
}

// Intersezione della retta del fianco con il quadrilatero dell'altro muro.
// Nei contatti a filo conta solo il lato verso cui è rivolta la normale.
// Due fianchi sovrapposti con la stessa normale si computano una volta,
// mantenendo la finitura e i vani del primo muro in ordine di disegno.
function contatto(p,normal,u,left,right,other,index){
  let coincidente=false
  for(let i=0;i<4;i++){
    const a=other.corners[i],b=other.corners[(i+1)%4]
    // Normale esterna unitaria, dato l'ordine A+, B+, B−, A−.
    const len=dist(a,b),nx=(a.y-b.y)/len,ny=(b.x-a.x)/len
    const gap=nx*(p.x-a.x)+ny*(p.y-a.y),slope=nx*u.x+ny*u.y
    if(Math.abs(slope)<1e-12){
      if(gap>EPS)return
      if(gap>=-EPS&&nx*normal.x+ny*normal.y>0){
        if(i%2!==0||index<other.index)return
        coincidente=true
      }
    }else{
      const x=-gap/slope
      if(slope<0)left=Math.max(left,x)
      else right=Math.min(right,x)
      if(right-left<=EPS)return
    }
  }
  return {left,right,coincidente}
}

// Un muro a T o in attraversamento copre solo i tratti pieni. Intersechiamo
// anche i suoi vani con il piano del fianco, comprese le pareti oblique.
function ostacolo(events,own,other,p,normal,a,b){
  if(own===other||other.z>=own.z+own.w.h-EPS||other.z+other.w.h<=own.z+EPS||
    other.minX>own.maxX+EPS||other.maxX<own.minX-EPS||
    other.minY>own.maxY+EPS||other.maxY<own.minY-EPS)return
  const hit=contatto(p,normal,own.u,a,b,other,own.index)
  if(!hit)return
  const {left,right,coincidente}=hit
  const z=other.z-own.z,H=other.w.h
  function pieno(x0,x1,z0=0,z1=H){
    const low=Math.max(0,z+z0),high=Math.min(own.w.h,z+z1)
    if(x1-x0>EPS&&high-low>EPS)intervallo(events,x0,x1,{low,high})
  }
  if(coincidente||!other.openings.length)return pieno(left,right)
  // Ascissa nell'altro muro = start + x * slope.
  const start=(p.x-other.w.a.x)*other.u.x+(p.y-other.w.a.y)*other.u.y
  const slope=dot(own.u,other.u)
  const openings=slope<0?[...other.openings].reverse():other.openings
  let prev=left
  for(const o of openings){
    const l=o.at-o.w/2,r=o.at+o.w/2
    let begin=left,end=right
    if(Math.abs(slope)<1e-12){
      if(start<l-EPS||start>r+EPS)continue
      // Se il contatto giace sullo stipite, guarda verso il pieno o il vano?
      const dir=dot(normal,other.u)
      if(start<=l+EPS&&dir<0||start>=r-EPS&&dir>0)continue
    }else{
      begin=Math.max(left,((slope>0?l:r)-start)/slope)
      end=Math.min(right,((slope>0?r:l)-start)/slope)
      if(end-begin<=EPS)continue
    }
    pieno(prev,begin)
    pieno(begin,end,0,o.sill)
    pieno(begin,end,o.sill+o.h,H)
    prev=end
  }
  pieno(prev,right)
}

// Intersezione esatta di un rettangolo con la parte inferiore della
// divisione. La stessa formula vale per tagli verticali e inclinati.
function sotto({nx,nz,d},a,b,z0,z1){
  const vertici=[{x:a,y:z0},{x:b,y:z0},{x:b,y:z1},{x:a,y:z1}]
  const parte=[]
  const distanza=p=>nx*p.x+nz*p.y-d
  let p=vertici.at(-1),v=distanza(p)
  for(const q of vertici){
    const t=distanza(q)
    if(v*t<0){
      const k=v/(v-t)
      parte.push({x:p.x+(q.x-p.x)*k,y:p.y+(q.y-p.y)*k})
    }
    if(t<=0)parte.push(q)
    p=q;v=t
  }
  return area(parte)
}

function intervallo(events,left,right,rect){
  events.push({x:left,rect,open:true},{x:right,rect,open:false})
}

// Procedendo da A a B ordiniamo i tratti coperti in verticale e sommiamo
// solo gli intervalli liberi. Più intersezioni sulla stessa zona, o un vano
// in parte nascosto, non producono mai due detrazioni dello stesso tratto.
function esposto(events,a,b,h,line,coat){
  const zones=coat?.band?.cuts?{}:null
  function accumula(x,X,z,Z,sign){
    for(const part of zoneFaccia([{x,z},{x:X,z},{x:X,z:Z},{x,z:Z}],coat)){
      const n=area(part.points.map(({x,z})=>({x,y:z})))
      zones[part.key]=(zones[part.key]||0)+sign*n
    }
  }
  events.sort((p,q)=>p.x-q.x)
  const active=new Set()
  let prev=a,gross=0,net=0,effective=0,lower=0,skirting=0,opening=null
  function libero(end,low,high){
    if(high-low<=EPS)return
    const width=end-prev,total=width*(high-low)
    const lo=opening?Math.max(low,opening.low):0
    const hi=opening?Math.min(high,opening.high):0
    const gap=Math.max(0,hi-lo)*width
    gross+=total
    net+=total-gap
    effective+=total-(opening?.keep?0:gap)
    if(zones){
      accumula(prev,end,low,high,1)
      if(gap>0&&!opening.keep)accumula(prev,end,lo,hi,-1)
    }
    if(line){
      lower+=sotto(line,prev,end,low,high)
      if(gap>0&&!opening.keep)lower-=sotto(line,prev,end,lo,hi)
    }
    if(low<=EPS&&!(opening&&opening.low<=EPS))skirting+=width
  }
  events.push({x:b})
  for(const {x,rect,open} of events){
    if(x-prev>EPS){
      let level=0
      for(const r of [...active].sort((i,j)=>i.low-j.low)){
        libero(x,level,r.low)
        level=Math.max(level,r.high)
        if(level>=h-EPS)break
      }
      libero(x,level,h)
    }
    prev=x
    if(!rect)break
    if(rect.vano){
      if(open)opening=rect
      else if(opening===rect)opening=null
    }else if(open)active.add(rect)
    else active.delete(rect)
  }
  return {gross,net,effective,...(zones?{zones}:{}),lower:line?Math.max(0,Math.min(effective,lower)):effective,
    skirting,covered:Math.max(0,(b-a)*h-gross)}
}

// I profili sono condivisi solo durante una lettura dello stesso modello.
// Alla modifica successiva si ricostruiscono anche i raccordi dei vicini.
export function preparaFianchi(walls){
  const join=wallJoins(walls),profiles=walls.map((w,i)=>profilo(w,join,i))
  const byWall=new Map(profiles.map(r=>[r.w,r]))
  const byId=new Map(profiles.filter(r=>r.w.id).map(r=>[r.w.id,r]))
  const get=w=>byWall.get(w)||byId.get(w.id)||profilo(w,wallJoins([...walls,w]),profiles.length)
  function misura(w,side,lordo=false){
    const own=get(w),s=side==='side+'?1:-1
    const normal={x:s*own.n.x,y:s*own.n.y}
    const p={x:w.a.x+normal.x*w.t/2,y:w.a.y+normal.y*w.t/2}
    const a=s*own.cutA,b=own.L+s*own.cutB
    const events=[],band=w.coatings?.[side]?.band
    for(const o of own.openings){
      const left=Math.max(a,o.at-o.w/2),right=Math.min(b,o.at+o.w/2)
      const keep=typeof lordo==='function'?lordo(o):lordo
      if(right-left>EPS)intervallo(events,left,right,{vano:true,low:o.sill,high:o.sill+o.h,keep})
    }
    for(const other of profiles)ostacolo(events,own,other,p,normal,a,b)
    return esposto(events,a,b,w.h,band&&pianoDi(band),w.coatings?.[side])
  }
  misura.spigoli=w=>get(w).corners
  return misura
}
