import {dist} from './geometry.js'

const eps=1e-8
const bordo=(L,H)=>[{x:0,z:0},{x:L,z:0},{x:L,z:H},{x:0,z:H}]
export const pianoDi=b=>b.line||{nx:0,nz:1,d:b.height}
const distanza=({nx,nz,d},p)=>nx*p.x+nz*p.z-d

// La traccia si prolunga ai bordi del muro. Le quote si riferiscono alla
// base della parete, anche quando il piano è rialzato.
export function divisione(L,H,a,b){
  if(![a,b].every(p=>p&&p.x>=0&&p.x<=L+eps&&p.z>=0&&p.z<=H+eps))
    throw Error('Indica due punti sulla faccia del muro.')
  const x=b.x-a.x,z=b.z-a.z,n=Math.hypot(x,z)
  if(n<.001-eps)throw Error('Allontana il secondo punto dal primo.')
  const sign=(Math.abs(x)>=Math.abs(z)?x:-z)<0?-1:1
  const nx=-sign*z/n,nz=sign*x/n
  const d=nx*a.x+nz*a.z,line={nx,nz,d}
  const valori=bordo(L,H).map(p=>distanza(line,p))
  if(Math.min(...valori)>-.001+eps||Math.max(...valori)<.001-eps)
    throw Error('La linea deve separare due parti del muro. Spostala verso l’interno.')
  return Math.abs(z)<eps?{height:a.z}:{line}
}
export function nomiParti(b){
  const {nx,nz}=pianoDi(b)
  if(Math.abs(nx)>Math.abs(nz))return nx>0?['Verso A','Verso B']:['Verso B','Verso A']
  return nz>0?['Sotto','Sopra']:['Sopra','Sotto']
}
export function contorni(L,H,b){
  const plane=pianoDi(b),points=bordo(L,H),sotto=[],sopra=[],taglio=[]
  for(const [j,p] of points.entries()){
    const q=points[(j+1)%4]
    const v=distanza(plane,p),w=distanza(plane,q)
    if(v<=eps)sotto.push(p)
    if(v>=-eps)sopra.push(p)
    if(Math.abs(v)<=eps)taglio.push(p)
    if(v>eps&&w< -eps||v< -eps&&w>eps){
      const f=v/(v-w),k={x:p.x+(q.x-p.x)*f,z:p.z+(q.z-p.z)*f}
      sotto.push(k);sopra.push(k);taglio.push(k)
    }
  }
  taglio.sort((p,q)=>Math.abs(p.x-q.x)>eps?p.x-q.x:p.z-q.z)
  return {sotto,sopra,taglio}
}
export function orientaLinea(a,b,mode='free'){
  const dx=Math.abs(b.x-a.x),dz=Math.abs(b.z-a.z)
  if(mode==='horizontal'||mode==='ortho'&&dx>=dz)return {...b,z:a.z}
  if(mode==='vertical'||mode==='ortho')return {...b,x:a.x}
  return b
}
export function suFaccia(w,key,cam){
  const L=dist(w.a,w.b),u=(w.b.x-w.a.x)/L,v=(w.b.y-w.a.y)/L
  const t=(key==='side+'?1:-1)*w.t/2
  const pos=({x,z})=>cam.project(w.a.x+u*x-v*t,w.a.y+v*x+u*t,(w.z||0)+z)
  const a=pos({x:0,z:0}),b=pos({x:1,z:0}),h=pos({x:0,z:1})
  const front=(b.x-a.x)*t>0
  function local(p){
    const x=(p.x-a.x)/(b.x-a.x),z=(p.y-a.y-(b.y-a.y)*x)/(h.y-a.y)
    return {x:Math.min(L,Math.max(0,x)),z:Math.min(w.h,Math.max(0,z))}
  }
  return {pos,local,front:front&&Math.abs(b.x-a.x)>.08*cam.unit&&Math.abs(h.y-a.y)>.1*cam.unit}
}
export function guidaFaccia(ctx,cam,w,{side,start,end}){
  if(!start)return
  const {pos}=suFaccia(w,side,cam),L=dist(w.a,w.b)
  ctx.save()
  function linea([a,b],colore,width,dash=[]){
    const p=pos(a),q=pos(b)
    ctx.beginPath();ctx.setLineDash(dash);ctx.lineWidth=width;ctx.strokeStyle=colore
    ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke()
  }
  if(end){
    try{
      const {taglio}=contorni(L,w.h,divisione(L,w.h,start,end))
      linea(taglio,'#fff',5);linea(taglio,'#0759ad',2,[6,4])
    }catch{ /* I due punti possono coincidere durante il gesto. */ }
    linea([start,end],'#ce4c00',3)
  }
  for(const point of [start,end].filter(Boolean)){
    const p=pos(point)
    ctx.fillStyle='#135bb8';ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.setLineDash([])
    ctx.beginPath();ctx.arc(p.x,p.y,5,0,Math.PI*2);ctx.fill();ctx.stroke()
  }
  ctx.restore()
}

// Un taglio aggiuntivo divide una sola porzione. Il lato negativo mantiene
// la chiave e la finitura di partenza. Il lato positivo riceve una nuova
// chiave stabile anche quando due zone hanno lo stesso materiale.
export function tagliFaccia(band){
  if(!band)return []
  return [{region:'lower',key:'upper',...pianoDi(band),finish:band.upper},
    ...(band.cuts||[]).map((b,j)=>({region:b.region,key:'r'+j,...pianoDi(b),finish:b.upper}))]
}
export function zonaDi(face,key){
  if(key==='upper')return face.band?.upper
  if(/^r\d+$/.test(key))return face.band?.cuts?.[Number(key.slice(1))]?.upper
  return face
}
export function zoneFaccia(contorno,coating){
  const zone=[{points:contorno,finish:coating,key:'lower'}]
  for(const t of tagliFaccia(coating?.band)){
    const parte=zone.find(r=>r.key===t.region)
    if(!parte)continue
    const points=parte.points,lo=[],hi=[]
    for(const [i,p] of points.entries()){
      const q=points[(i+1)%points.length],a=distanza(t,p),b=distanza(t,q)
      if(a<=eps)lo.push(p)
      if(a>=-eps)hi.push(p)
      if(a>eps&&b< -eps||a< -eps&&b>eps){
        const f=a/(a-b),mid={x:p.x+(q.x-p.x)*f,z:p.z+(q.z-p.z)*f}
        lo.push(mid);hi.push(mid)
      }
    }
    parte.points=lo
    zone.push({points:hi,finish:t.finish,key:t.key})
  }
  return zone.filter(z=>z.points.length>=3)
}
export function facciaCompleta(L,H,coat){
  return zoneFaccia(bordo(L,H),coat)
}

// Ricostruzione delle zone dopo un taglio del muro in pianta. Una linea
// esterna al frammento viene assorbita dalla finitura che resta visibile.
export function ritagliaZone(coating,left,L,H){
  const res={...coating},keys=new Map([['lower','lower']])
  delete res.band
  for(const t of tagliFaccia(coating.band)){
    const region=keys.get(t.region)
    if(!region)continue
    const points=facciaCompleta(L,H,res).find(p=>p.key===region)?.points
    if(!points)continue
    const {nx,nz}=t,d=t.d-nx*left
    const v=points.map(p=>nx*p.x+nz*p.z-d)
    if(Math.max(...v)<.001-1e-12)continue
    if(Math.min(...v)>-.001+1e-12){
      const target=zonaDi(res,region)
      delete target.finish;delete target.material
      Object.assign(target,t.finish)
      keys.delete(t.region);keys.set(t.key,region)
    }else{
      const b={...(nx===0&&nz===1?{height:d}:{line:{nx,nz,d}}),upper:t.finish}
      if(!res.band){res.band=b;keys.set(t.key,'upper')}
      else{
        const cuts=res.band.cuts??=[]
        keys.set(t.key,'r'+cuts.length)
        cuts.push({...b,region})
      }
    }
  }
  return res
}
