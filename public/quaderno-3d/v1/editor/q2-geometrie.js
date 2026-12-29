import {id,dist,area,makeWall,wallCorners} from './geometry.js'
import {center,pointsOf,finishes} from './project.js'
import {asMesh,planeArea,convexParts,offset,follow,boolean,extrudePlane} from './kernel.js'
import {doorSwing} from './render.js'

const eps=1e-7
const fail=message=>{throw Error(message)}
const sum=(a,u,d)=>({x:a.x+u.x*d,y:a.y+u.y*d})
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y})
const unit=(a,b)=>({x:(b.x-a.x)/dist(a,b),y:(b.y-a.y)/dist(a,b)})
const normal=u=>({x:-u.y,y:u.x})
const cross=(u,v)=>u.x*v.y-u.y*v.x
const dot=(u,v)=>u.x*v.x+u.y*v.y
const xy=({x,y})=>({x,y})
const mix=(p,q,t)=>({x:p.x+t*(q.x-p.x),y:p.y+t*(q.y-p.y)})
const finite=(x,lo,hi)=>Number.isFinite(x)&&x>=lo&&x<=hi
const livello=i=>i.z??i.points?.[0]?.z??0

function piana(i){
  if(!i?.points||i.points.some(p=>Math.abs((p.z??livello(i))-livello(i))>eps))
    fail('Scegli una linea o un contorno orizzontale.')
  return i.points.map(xy)
}
export function impronta(i){
  const ps=piana(i)
  if(i.kind==='path'){
    if(dist(ps[0],ps.at(-1))>eps)fail('Chiudi la linea prima di usarla come perimetro.')
    ps.pop()
  }
  planeArea(ps.map(p=>({...p,z:0})))
  return ps
}

export function stratigrafia(source,rows){
  const wall=source.kind==='wall'
  if(!rows.length||rows.length>12)fail('Indica da 1 a 12 strati.')
  const total=rows.reduce((s,l)=>s+l.width,0)
  if(rows.some(l=>!finite(l.width,.0001,20)||!Object.hasOwn(finishes,l.material)||!/^#[0-9a-f]{6}$/i.test(l.color)))
    fail('Controlla gli spessori e i materiali di tutti gli strati.')
  if(wall?!finite(total,.04-eps,.8+eps):!finite(total,.02-eps,20+eps))
    fail(wall?'Lo spessore totale del muro deve essere tra 4 e 80 cm.':'Lo spessore del solaio deve essere tra 2 cm e 20 m.')
  const tal=Math.min(wall?.8:20,Math.max(wall?.04:.02,Math.abs((wall?source.t:source.h)-total)<1e-12?(wall?source.t:source.h):total))
  const strata=rows.map(({width,color,material})=>({ratio:width/total,color,material}))
  if(wall)return {...source,t:tal,strata}
  if(source.kind==='solid'&&source.h>0)fail('Seleziona un pavimento oppure il contorno piano del solaio.')
  const {color,material}=strata[0]
  return {id:source.id,kind:'floor',points:impronta(source),z:livello(source),h:tal,color,material,strata,
    label:source.label||'Solaio',...(source.display?.mode==='transparent'?{display:source.display}:{}),
    ...(source.phase?{phase:source.phase}:{}),...(source.finish&&source.material===material?{finish:source.finish}:{})}
}

function semplice(w){
  if(w?.kind!=='wall')fail('Seleziona un muro.')
  if(w.openings.length||w.coatings||w.cutA||w.cutB)
    fail('Usa un muro senza aperture, facce personalizzate o testate oblique.')
}

// Arco dalla corda AB e dalla freccia con segno. Gli assi si toccano
// esattamente agli estremi. I segmenti restano muri nativi, con raccordi.
export function muroCurvo(w,{sag,segments}){
  semplice(w)
  const L=dist(w.a,w.b),r=Math.abs(sag)
  if(!finite(r,.001,L/2+eps))fail('La freccia deve essere almeno 1 mm e non superare metà della corda.')
  if(!Number.isInteger(segments)||segments<2||segments>96)fail('Usa da 2 a 96 segmenti.')
  const R=L*L/(8*r)+r/2,angle=2*Math.atan2(2*r,L)
  if(R<=w.t/2+eps||2*R*Math.sin(angle/segments)<.1-eps)
    fail('Riduci il numero di segmenti o lo spessore. Ogni tratto deve misurare almeno 10 cm.')
  const u=unit(w.a,w.b),n=normal(u)
  function point(j){
    if(j===0)return w.a
    if(j===segments)return w.b
    const a=angle*(2*j/segments-1)
    return sum(sum(w.a,u,L/2+R*Math.sin(a)),n,Math.sign(sag)*(r-2*R*Math.sin(a/2)**2))
  }
  const points=Array.from({length:segments+1},(_,j)=>point(j))
  return points.slice(1).map((b,j)=>({...structuredClone(w),a:xy(points[j]),b:xy(b),id:id(),label:'Muro curvo'}))
}

// Il solido conserva lo spessore nel piano XY. Lo scarto laterale è la
// traslazione della testa a 1 m di altezza, per mantenere le facce planari.
export function muroSagomato(w,{tipo,hA=w.h,hB=w.h,slope=0,at,width,height,sill,depth,side=1,rise}){
  semplice(w)
  if(w.strata)fail('Per la sagomatura scegli un muro monostrato.')
  const L=dist(w.a,w.b),u=unit(w.a,w.b),n=normal(u),z=w.z??0,T=w.t/2
  if(!finite(hA,.1,20)||!finite(hB,.1,20)||!finite(slope,-5,5))fail('Controlla le altezze e l’inclinazione.')
  const solid={...w,kind:'solid',points:wallCorners(w)}
  const m=asMesh(solid)
  if(tipo==='inclina'){
    for(const p of m.vertices)if(p.z>z+eps){
      const h=dot(u,sub(p,w.a))<L/2?hA:hB
      Object.assign(p,sum(p,n,h*slope),{z:z+h})
    }
    return asMesh({...m,label:'Parete inclinata'})
  }
  const arch=tipo==='arco',left=at-width/2,right=at+width/2
  if(!finite(width,.01,L)||!finite(at,width/2+.001,L-width/2-.001)||!finite(sill,0,w.h)||!finite(height,.01,w.h-.001-sill))
    fail('Il vano deve rientrare nella parete. Controlla posizione, altezza e larghezza.')
  if(!arch&&!finite(depth,.001,w.t-.001))fail('Lascia almeno 1 mm di fondo per la nicchia.')
  if(arch&&!finite(rise,.005,height-.001))fail('La freccia dell’arco deve essere inferiore all’altezza del vano.')
  const xz=[[left,sill===0?-.01:sill],[right,sill===0?-.01:sill]]
  if(arch){
    for(let i=0;i<=32;i++){
      const a=i*Math.PI/32
      xz.push([at+width/2*Math.cos(a),sill+height-rise+rise*Math.sin(a)])
    }
  }else xz.push([right,sill+height],[left,sill+height])
  // Il contorno XZ è antiorario. La normale locale punta verso −n.
  const a=arch||side>0?T+.01:-T+depth
  const b=arch||side<0?-T-.01:T-depth
  const points=xz.map(([x,h])=>({...sum(sum(w.a,u,x),n,a),z:z+h}))
  const cutter=extrudePlane({kind:'face',points},a-b)
  return {...boolean(m,cutter,'subtract'),label:arch?'Parete con arco':'Parete con nicchia'}
}

export function veletta(i,{z,width,height}){
  if(!finite(width,.001,20)||!finite(height,.001,20)||!finite(z,-100,100))fail('Controlla le misure della veletta.')
  const path=i.kind==='wall'?[i.a,i.b]:piana(i)
  if(!['wall','path'].includes(i.kind))path.push(path[0])
  const p=width/2
  const mesh=follow(path,[{x:-p,y:z},{x:p,y:z},{x:p,y:z+height},{x:-p,y:z+height}])
  return {...mesh,label:'Veletta',material:'intonaco',color:finishes.intonaco[1]}
}
export function controsoffitto(i,{z,thickness}){
  if(!finite(thickness,.001,20)||!finite(z,-100,100))fail('Verifica spessore e quota del controsoffitto.')
  const m={kind:'solid',id:id(),points:impronta(i),h:thickness,z,
    label:'Controsoffitto',material:'intonaco',color:finishes.intonaco[1]}
  return thickness>=.02?m:asMesh(m)
}

// Le falde sono piani ottenuti per intersezione di semispazi. Un perimetro
// concavo si suddivide prima in porzioni convesse, con bordi coincidenti.
function clip(ps,dist){
  const out=[]
  for(const [j,p] of ps.entries()){
    const q=ps[(j+1)%ps.length],a=dist(p),b=dist(q)
    if(a<=eps)out.push(p)
    if(a>eps&&b< -eps||a< -eps&&b>eps)out.push(mix(p,q,a/(a-b)))
  }
  return out
}
export function tetto(i,{z,rise,thickness,overhang=0,shape='due',angle=0}){
  if(!finite(z,-100,100)||!finite(rise,.01,100)||!finite(thickness,.001,20)||!finite(overhang,0,20)||!finite(angle,-360,360))
    fail('Controlla quota, rialzo, spessore, sporgenza e direzione del tetto.')
  let ps=impronta(i)
  if(overhang)ps=offset(ps,-overhang)
  const a=angle*Math.PI/180,u={x:Math.cos(a),y:Math.sin(a)},n=normal(u)
  const coord=v=>{
    const values=ps.map(p=>dot(p,v)),l=Math.min(...values),L=Math.max(...values)-l
    return p=>(dot(p,v)-l)/L
  }
  const x=coord(u),y=coord(n)
  const planes=shape==='una'?[x]:[p=>2*x(p),p=>2*(1-x(p))]
  if(shape==='quattro'){
    const span=v=>{const values=ps.map(p=>dot(p,v));return Math.max(...values)-Math.min(...values)}
    const X=span(u),Y=span(n),k=2/Math.min(X,Y)
    planes.splice(0,2,p=>k*X*x(p),p=>k*X*(1-x(p)),p=>k*Y*y(p),p=>k*Y*(1-y(p)))
  }
  const top=p=>z+rise*Math.min(...planes.map(f=>f(p)))
  const vertices=[],faces=[],edges=new Map()
  function index(p){
    let j=vertices.findIndex(v=>dist(v,p)<eps)
    if(j<0){
      const h=top(p)
      j=vertices.push({...xy(p),z:h-thickness},{...xy(p),z:h})-2
    }
    return j
  }
  for(const part of convexParts(ps.map(p=>({...p,z:0})))){
    for(const f of planes){
      let poly=part
      for(const g of planes)if(f!==g)poly=clip(poly,p=>f(p)-g(p))
      if(poly.length<3||area(poly)<eps*eps)continue
      const ring=poly.map(index)
      faces.push(ring.map(j=>j+1),[...ring].reverse())
      for(const [k,v] of ring.entries()){
        const w=ring[(k+1)%ring.length]
        if(!edges.delete(w+':'+v))edges.set(v+':'+w,[v,w])
      }
    }
  }
  for(const [v,w] of edges.values())faces.push([v,w,w+1,v+1])
  return asMesh({kind:'mesh',id:id(),vertices,faces,label:'Tetto dal perimetro',material:'tegole',color:finishes.tegole[1]})
}

export function specchia(scene,items,{angle=90,distance=0}={}){
  if(!finite(angle,-360,360)||!finite(distance,-400,400))fail('Verifica l’asse di simmetria.')
  const a=angle*Math.PI/180,n={x:Math.sin(a),y:-Math.cos(a)},c=center(items)
  const transforms=items.map(i=>i.kind==='wall'?i.openings.map(o=>o.kind==='door'?doorSwing(scene,i,o):o.swing??1):null)
  for(const [j,i] of items.entries()){
    for(const p of pointsOf(i))Object.assign(p,sum(p,n,2*(distance-dot(n,sub(p,c)))))
    if(i.kind==='mesh')for(const f of i.faces)f.reverse()
    if(i.kind==='wall'){
      if('cutA'in i){i.cutA=-i.cutA;i.cutB=-i.cutB}
      if(i.strata)i.strata.reverse()
      if(i.coatings){
        const c=i.coatings
        i.coatings=Object.fromEntries(Object.entries(c).map(([k,v])=>[k==='side+'?'side-':k==='side-'?'side+':k,v]))
      }
      for(const [k,o] of i.openings.entries())if(o.kind!=='void')o.swing=-transforms[j][k]
    }
  }
  return items
}

export function raccordo(item,{vertex,radius,tipo}){
  const points=piana(item),n=points.length,j=vertex-1
  const closed=item.kind!=='path'||dist(points[0],points.at(-1))<eps
  if(!Number.isInteger(j)||j<0||j>=n||!closed&&(j===0||j===n-1)||!finite(radius,.001,200))
    fail('Scegli un vertice interno alla spezzata e una misura positiva.')
  const repeat=item.kind==='path'&&closed
  if(repeat)points.pop()
  const i=j%points.length,b=points[i],a=points[(i+points.length-1)%points.length],c=points[(i+1)%points.length]
  const u=unit(b,a),v=unit(b,c),t=Math.acos(Math.max(-1,Math.min(1,dot(u,v))))
  if(!(t>eps&&t<Math.PI-eps))fail('Il vertice deve individuare un angolo.')
  const d=tipo==='raccorda'?radius/Math.tan(t/2):radius
  if(d>=Math.min(dist(a,b),dist(c,b))-eps)fail('Riduci la misura per lasciare due lati non nulli.')
  const A=sum(b,u,d),B=sum(b,v,d)
  const mid=[]
  if(tipo==='raccorda'){
    const O=sum(A,normal(u),Math.sign(cross(u,v))*radius)
    const start=Math.atan2(A.y-O.y,A.x-O.x),sweep=-Math.sign(cross(u,v))*(Math.PI-t)
    const m=Math.ceil(Math.abs(sweep)*18/Math.PI)
    for(let k=1;k<m;k++){
      const angle=start+sweep*k/m
      mid.push({x:O.x+radius*Math.cos(angle),y:O.y+radius*Math.sin(angle)})
    }
  }
  points.splice(i,1,A,...mid,B)
  if(repeat)points.push({...points[0]})
  if(['path','face'].includes(item.kind))for(const p of points)p.z=livello(item)
  return {...item,points}
}

function segmento(i){
  if(i.kind==='wall')return [i.a,i.b]
  if(i.kind==='path'&&i.points.length===2)return piana(i)
  fail('Seleziona due segmenti oppure due muri rettilinei.')
}
export function rifila(source,limit,{tipo,end='b'}){
  const [a,b]=segmento(source),[p,q]=segmento(limit)
  const u=sub(b,a),v=sub(q,p),d=cross(u,v)
  if(Math.abs(d)<eps)fail('Le direzioni sono parallele.')
  const t=cross(sub(p,a),v)/d
  if(tipo==='taglia'?!finite(t,eps,1-eps):end==='a'?t>=-eps:t<=1+eps)
    fail('Controlla l’estremità. L’intersezione deve accorciare o prolungare il tratto indicato.')
  const point=mix(a,b,t),first=end==='a'
  if(source.kind==='wall'){
    if(source.cutA||source.cutB||first&&source.coatings)fail('Rimuovi le testate oblique e, se sposti A, le divisioni della faccia.')
    return {...source,[end]:point,openings:source.openings.map(o=>({...o,at:o.at-(first?t*dist(a,b):0)}))}
  }
  point.z=livello(source)
  return {...source,points:first?[point,source.points[1]]:[source.points[0],point]}
}
export function daTraccia(item,{height,width}){
  if(item.kind==='wall')return item
  const [a,b]=segmento(item)
  return {...makeWall(a,b,height,width),z:livello(item),...(item.phase?{phase:item.phase}:{})}
}
