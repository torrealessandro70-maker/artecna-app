import {geometry,painter} from './render.js'
import {dist,area} from './geometry.js'
import {preparaFianchi} from './fianchi.js'
import {buildingScene} from './edificio.js'
import {storeys} from './livelli.js'
import {vistaFasi} from './fasi.js'
import {pointsOf} from './project.js'
import {zoneFaccia} from './linea-faccia.js'

const eps=1e-7
const punto=(x,y)=>({x,y})
const assi={nord:[1,0],est:[0,1],sud:[-1,0],ovest:[0,-1]}
const centro=r=>punto((r.x+r.X)/2,(r.y+r.Y)/2)
const pianta={plan:true,el:Math.PI/2,az:0,unit:100,project:punto}
function limiti(pts){
  let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity
  for(const p of pts){x=Math.min(x,p.x);y=Math.min(y,p.y);X=Math.max(X,p.x);Y=Math.max(Y,p.y)}
  return Number.isFinite(x)?{x,y,X,Y}:null
}
export function tracceIniziali(scene){
  const r=limiti(scene.items.flatMap(pointsOf))
  if(!r)throw Error('Disegna prima una parete, una linea o un solido.')
  const c=centro(r)
  return {A:[punto(r.x-.2,c.y),punto(r.X+.2,c.y)],B:[punto(c.x,r.y-.2),punto(c.x,r.Y+.2)],interno:c}
}

// In pianta X va verso est, Y verso sud. La normale indica
// l'osservatore. In alzato l'asse verticale della carta è -Z.
function riferimento([a,b]){
  const L=dist(a,b)
  if(!(L>.0001))throw Error('Indica due punti distinti per la sezione.')
  const x=(b.x-a.x)/L,y=(b.y-a.y)/L
  const proietta=p=>({x:(p.x-a.x)*x+(p.y-a.y)*y,y:-(p.z??0),z:(p.y-a.y)*x-(p.x-a.x)*y})
  return {x,y,proietta,cam:{plan:false,el:0,az:Math.atan2(-y,x),unit:100,project:(u,v,z)=>proietta({x:u,y:v,z})}}
}
function limato(ps,distanza){
  const v=[]
  for(let i=0;i<ps.length;i++){
    const p=ps[i],q=ps[(i+1)%ps.length],a=distanza(p),b=distanza(q)
    if(a<=eps)v.push(p)
    if((a< -eps&&b>eps)||(a>eps&&b< -eps)){
      const k=a/(a-b)
      v.push({x:p.x+(q.x-p.x)*k,y:p.y+(q.y-p.y)*k,z:p.z+(q.z-p.z)*k,edge:a>0&&p.edge})
    }
  }
  return v
}
// Parità degli attraversamenti, anche per un pavimento concavo.
// Il lato coincidente con la traccia appartiene al semispazio conservato.
function intervalli(poligono,proietta){
  const ps=poligono.map(proietta),xs=[]
  for(let i=0;i<ps.length;i++){
    const p=ps[i],q=ps[(i+1)%ps.length]
    if((p.z< -eps)!==(q.z< -eps))xs.push(p.x+(q.x-p.x)*p.z/(p.z-q.z))
  }
  xs.sort((a,b)=>a-b)
  const parti=[]
  for(let i=1;i<xs.length;i+=2)if(xs[i]-xs[i-1]>eps)parti.push([xs[i-1],xs[i]])
  return parti
}

export function sezione(items,traccia){
  const {proietta}=riferimento(traccia),forme=[],mesh=[]
  const profili=preparaFianchi(items.filter(i=>i.kind==='wall'))
  for(const i of items){
    const base=i.z??0
    function prisma(poly,b,h,tinta){
      if(h-b<=eps)return
      for(const [x,X] of intervalli(poly,proietta))forme.push({id:i.id,cut:true,tinta,
        v:[punto(x,-b),punto(X,-b),punto(X,-h),punto(x,-h)]})
    }
    if(i.kind==='floor'){
      let quota=base
      for(const strato of i.strata||[{ratio:1}]){
        const sotto=quota-i.h*strato.ratio
        prisma(i.points,sotto,quota,strato)
        quota=sotto
      }
    }
    if(i.kind==='solid')prisma(i.points,base,base+i.h)
    if(i.kind==='mesh')mesh.push({...i,vertices:i.vertices.map(proietta)})
    if(i.kind!=='wall')continue
    // I due fianchi non hanno sempre la stessa lunghezza. Mantieni i
    // raccordi obliqui originali e ritaglia separatamente ciascun vano.
    const corners=profili.spigoli(i),L=dist(i.a,i.b)
    const u=punto((i.b.x-i.a.x)/L,(i.b.y-i.a.y)/L)
    function lato(s,k){
      if(s===0||s===L){
        const a=corners[s===0?3:2],b=corners[s===0?0:1],t=(k+1)/2
        return punto(a.x+t*(b.x-a.x),a.y+t*(b.y-a.y))
      }
      return punto(i.a.x+s*u.x-k*u.y*i.t/2,i.a.y+s*u.y+k*u.x*i.t/2)
    }
    function blocco(a,b,z,H){
      if(b-a<=eps)return
      let bordo=-1
      for(const strato of i.strata||[{ratio:1}]){
        const fine=bordo+2*strato.ratio
        prisma([lato(a,fine),lato(b,fine),lato(b,bordo),lato(a,bordo)],base+z,base+H,strato)
        bordo=fine
      }
    }
    let da=0
    for(const o of [...i.openings].sort((a,b)=>a.at-b.at)){
      const l=o.at-o.w/2,r=o.at+o.w/2,z=o.sill??0
      blocco(da,l,0,i.h);blocco(l,r,0,z);blocco(l,r,z+o.h,i.h)
      da=r
    }
    blocco(da,L,0,i.h)
  }
  // Il cambio di base è una rotazione propria. Il motore delle sezioni
  // orizzontali può quindi ricostruire qui anche i fori interni delle mesh.
  if(mesh.length){
    const {faces}=geometry(pianta,{items:mesh},{section:0,building:true})
    for(const f of faces)if(f.faceIndex===null)forme.push({id:f.id,v:f.v,cut:true})
  }
  return forme
}

function piantaPiano(scene,aggiungi){
  const {faces,floors,symbols}=geometry(pianta,scene,{})
  const quota=f=>f.v.reduce((s,p)=>s+p.z,0)/f.v.length
  const ordine=f=>scene.byId.get(f.id)?.kind==='wall'?1:0
  for(const f of [...floors,...faces].sort((a,b)=>ordine(a)-ordine(b)||quota(a)-quota(b))){
    aggiungi({...f,cut:ordine(f)===1})
  }
  for(const {o,i,j,pt,arc,tilt,base,second} of symbols){
    if(o.kind==='void')continue
    const linea=v=>aggiungi({id:o.id,v,line:true})
    linea([pt(i,0),pt(j,0)])
    if(o.kind==='window')for(const s of [-.32,.32])linea([pt(i,s),pt(j,s)])
    else if(arc?.length>2){linea([base,...arc.slice().reverse()]);if(second)linea([second[0],...second.slice(1).reverse()])}
    else if(tilt)linea(tilt)
  }
}
function alzato(scene,traccia,modo,aggiungi){
  const {cam,proietta}=riferimento(traccia)
  const {faces}=geometry(cam,scene,{building:true})
  const avanti=p=>proietta(p).z
  const limitiInterni=[]
  if(modo==='interno'){
    // Taglia ai due ritorni laterali più vicini alla postazione di vista.
    let x=-Infinity,X=Infinity
    const muri=scene.items.filter(i=>i.kind==='wall')
    const profili=preparaFianchi(muri)
    for(const i of muri)for(const [a,b] of intervalli(profili.spigoli(i),proietta)){
      if(b< -eps)x=Math.max(x,b)
      if(a>eps)X=Math.min(X,a)
    }
    if(Number.isFinite(x))limitiInterni.push(p=>x-proietta(p).x)
    if(Number.isFinite(X))limitiInterni.push(p=>proietta(p).x-X)
  }
  const filtri=modo==='esterno'?[]:[avanti,...limitiInterni]
  const visibili=[]
  for(const f of faces){
    let v=f.v
    for(const fn of filtri)v=limato(v,fn)
    if(v.length>=3&&area(v.map(proietta))>eps*eps)visibili.push({...f,v})
  }
  painter(visibili,f=>{
    const muro=scene.byId.get(f.id),faccia=muro?.coatings?.[f.faceIndex]
    if(!faccia?.band){
      aggiungi({...f,tinta:faccia,v:f.v.map(p=>({...proietta(p),edge:p.edge}))})
      return
    }
    const {a,b,t}=muro,L=dist(a,b),u=(b.x-a.x)/L,v=(b.y-a.y)/L
    const d=(f.faceIndex==='side+'?1:-1)*t/2,z0=muro.z??0
    const locali=f.v.map(p=>({x:(p.x-a.x)*u+(p.y-a.y)*v,z:p.z-z0}))
    for(const zona of zoneFaccia(locali,faccia))aggiungi({...f,tinta:zona.finish,
      v:zona.points.map(({x,z})=>proietta({x:a.x+x*u-v*d,y:a.y+x*v+u*d,z:z+z0}))})
  })
  if(modo==='sezione')for(const f of sezione(scene.items,traccia))aggiungi(f)
  return {proietta,filtri}
}

export function preparaTavole(scene,fase,piano){
  const livelli=storeys(scene).filter(p=>!p.hidden)
  const livello=livelli.find(p=>p.id===piano)||livelli[0]
  if(!livello)throw Error('Accendi almeno un piano in Livelli.')
  const edificio=buildingScene(vistaFasi({...scene,underlay:undefined},fase))
  if(!edificio.items.length)throw Error('Nessun elemento visibile in questa fase.')
  const byId=new Map(),ids=new Set(livello.ids)
  for(const i of edificio.items){
    byId.set(i.id,i)
    for(const o of i.openings||[])byId.set(o.id,{...o,phase:i.phase})
  }
  edificio.byId=byId
  const livelloAttivo={items:edificio.items.filter(i=>ids.has(i.id)),byId}
  return {edificio,livelloAttivo,livello,livelli,byId,fase}
}

export function proiezione(modello,codice,tracce){
  const {edificio,livelloAttivo,livello,byId}=modello
  const piano=codice==='pianta',sez=codice==='A'||codice==='B'
  const interno=codice.startsWith('i-')
  const scene=piano||interno?livelloAttivo:edificio
  const forme=[],quoteX=[],quoteY=[]
  const aggiungi=f=>{
    if(!f.v.length)return
    const i=byId.get(f.id)
    if(i?.kind==='wall'||i?.kind==='floor'||f.cut){
      for(const p of f.v){quoteX.push(p.x);quoteY.push(p.y)}
    }
    forme.push(f)
  }
  let nome='Pianta · '+livello.name,proietta=p=>p,filtri=[]
  if(piano)piantaPiano(scene,aggiungi)
  else{
    const direzione=codice.split('-').at(-1)
    const origine=interno?tracce.interno:punto(0,0)
    const verso=assi[direzione]
    if(!sez&&!verso)throw Error('Prospetto non valido.')
    const segno=interno?1:-1
    const traccia=sez?tracce[codice]:[origine,punto(origine.x+segno*verso[0],origine.y+segno*verso[1])]
    const modo=sez?'sezione':interno?'interno':'esterno'
    nome=sez?'Sezione '+codice+'–'+codice:interno?'Interno verso '+direzione+' · '+livello.name:'Prospetto '+direzione
    ;({proietta,filtri}=alzato(scene,traccia,modo,aggiungi))
  }
  for(const i of scene.items)if(i.kind==='path'){
    for(let n=1;n<i.points.length;n++){
      let v=[i.points[n-1],i.points[n]].map(p=>({...p,z:p.z??0}))
      for(const fn of filtri)v=limato(v,fn).slice(0,2)
      if(v.length>1)aggiungi({id:i.id,v:v.map(proietta),line:true})
    }
  }
  return {nome,codice,forme,quoteX,quoteY,r:limiti(forme.flatMap(f=>f.v))}
}
