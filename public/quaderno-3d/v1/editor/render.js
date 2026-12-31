import {originale} from './dati-skp.js'
import {aspettoFaccia,tramaSKP} from './texture-skp.js'
import {tagliFaccia,zonaDi} from './linea-faccia.js'
// Orthographic solid modelling on Canvas 2D. Geometry is in metres, picking in CSS pixels.
import { convexParts, faceNormal } from './kernel.js'
import {rivestimenti,disegnaFinitura,campionePosa,assiPosa} from './texture-superfici.js'
import {porte,coloreTelaio,sezioniInfisso,scorre,solleva,fissa} from './porte.js'
import {coloriInfissi,finestre,anteFinestra,manigliaStandard} from './finestre.js'
import {paintBase} from './base-pdf.js'
import { ShapeUtils, Vector2 } from '../vendor/three.triangulation.min.js'

const EPS = 1e-7
const point = (x, y, z = 0, edge = true) => ({x, y, z, edge})
const bound = (x, a, b) => Math.min(b, Math.max(a, x))
const dot = (a, b) => a.x*b.x + a.y*b.y
const planeDot = (a,b) => dot(a,b)+(a.z||0)*(b.z||0)
const eye = c => ({x: Math.sin(c.az), y: Math.cos(c.az)})
const cross = (a, b) => a.x*b.y - a.y*b.x
const sub = (a, b) => ({x: a.x - b.x, y: a.y - b.y})
const norm = v => Math.hypot(v.x, v.y)
const vector = (a,b) => {const v = sub(b,a), s = norm(v) || 1; return {x:v.x/s,y:v.y/s}}
const normal = v => ({x:-v.y,y:v.x})
const P = (c, a) => c.project(a.x, a.y, a.z || 0)
const key = (p,wall) => Math.round(p.x*1e4)+':'+Math.round(p.y*1e4)+':'+(wall.z??0)
function tint(hex, light, white = 0) {
  const rgb = parseInt(hex.slice(1),16)
  return 'rgb('+[16,8,0].map(k=>Math.round(bound(((rgb>>k)&255)*light + white,0,255))).join(',')+')'
}
function path(ctx, pts) {
  ctx.beginPath()
  ctx.moveTo(pts[0].x,pts[0].y)
  for(let i=1;i<pts.length;i++) ctx.lineTo(pts[i].x,pts[i].y)
  ctx.closePath()
}
function grid(ctx, c, guide) {
  const {w,h,unit} = c, o=c.project(0,0,0)
  ctx.fillStyle='#f1f5f8'; ctx.fillRect(0,0,w,h)
  if(!guide || !(unit>0)) return
  const x = sub(c.project(1,0,0),o), y = sub(c.project(0,1,0),o)
  const det = cross(x,y)
  if(Math.abs(det) < EPS) return
  const corners = [[0,0],[w,0],[w,h],[0,h]].map(([i,j])=>({x:i-o.x,y:j-o.y}))
  // Transform the viewport corners to model space first, even at very large pans.
  function lines(a,b,col) {
    const d = cross(a,b)
    const coords = corners.map(p=>cross(p,b)/d)
    const lo = Math.min(...coords),hi = Math.max(...coords)
    const scale = Math.abs(d)/unit
    const target = Math.max(7/scale,(hi-lo)/400)
    const power = 10**Math.floor(Math.log10(target))
    const step = [1,2,5,10].find(i=>power*i>=target)*power
    const reach=2*Math.hypot(w,h)/Math.max(EPS,norm(b))
    function line(k) {
      const px = o.x + k*a.x, py = o.y + k*a.y
      const t = ((w/2-px)*b.x+(h/2-py)*b.y)/Math.max(EPS,dot(b,b))
      ctx.moveTo(px+(t-reach)*b.x,py+(t-reach)*b.y)
      ctx.lineTo(px+(t+reach)*b.x,py+(t+reach)*b.y)
    }
    for(const major of [false,true]) {
      ctx.beginPath()
      for(let j=0,from=Math.floor(lo/step);j<402 && j+from<=hi/step;j++){
        const i=j+from
        if(i!==0 && (i%5===0)===major)line(i*step)
      }
      ctx.strokeStyle=major?'#c3d0db':'#dae3eb';ctx.lineWidth=major?.85:.6;ctx.stroke()
    }
    if(lo<=0&&hi>=0){ctx.beginPath();line(0);ctx.lineWidth=1.35;ctx.strokeStyle=col;ctx.stroke()}
  }
  lines(x,y,'#4aaf79'); lines(y,x,'#e27768')
}

function bounds(items) {
  let x=Infinity,y=Infinity,X=-Infinity,Y=-Infinity
  const ends=[]
  for(const item of items) {
    const pts=item.kind==='wall'?[item.a,item.b]:item.vertices||item.points||[]
    if(item.kind==='wall')ends.push(item.a,item.b)
    for(const p of pts){x=Math.min(x,p.x);y=Math.min(y,p.y);X=Math.max(X,p.x);Y=Math.max(Y,p.y)}
  }
  return {x:(x+X)/2,y:(y+Y)/2,ends}
}
// Senza scelta esplicita, le porte aprono verso il centro della pianta.
// Le finestre mantengono la maniglia sul lato positivo della normale.
const swingSide=(o,n,a,center)=>o.swing??(o.kind==='window'?1:dot(n,sub(center,a))>=0?1:-1)
export function doorSwing(scene,wall,door){
  return swingSide(door,normal(vector(wall.a,wall.b)),wall.a,bounds(scene.items))
}
function height(w,c,opts,center) {
  if(Number.isFinite(opts.section))return Math.min(w.h,Math.max(0,opts.section-(w.z??0)))
  if(!opts.cut || c.plan) return w.h
  const n=normal(vector(w.a,w.b)), front=dot(n,eye(c))
  // Internal partitions have other walls on both sides. Retain them.
  const behind = p => dot(n,sub(w.a,p))*Math.sign(front)
  const external = Math.abs(front)>.08 && behind(center)>w.t &&
    center.ends.every(p=>behind(p)>=-w.t/2-EPS)
  return external?Math.min(w.h,.28):w.h
}
export function wallHeight(wall, scene, camera, opts={}) {
  return height(wall,camera,opts,bounds(scene.items))
}

// Camera-facing planes split intersecting faces in model space. Generated
// edges remain unstroked. Horizontal fragments at a leaf are ordered by height.
function side(p,n,d) {
  const t = planeDot(p,n)-d
  return t>EPS?1:t<-EPS?-1:0
}
function split(face,n,d,front,back,on) {
  let positive=false,negative=false
  const vs=face.v, signs=vs.map(p=>side(p,n,d))
  for(const v of signs){if(v===1)positive=true;if(v===-1)negative=true}
  if(!negative || !positive){
    ;(positive?front:negative?back:on).push(face)
    return
  }
  const f=[],b=[]
  for(let i=0;i<vs.length;i++) {
    const j=(i+1)%vs.length, p=vs[i], q=vs[j], a=signs[i], z=signs[j]
    if(a>=0) f.push(a===0 && z<0?{...p,edge:false}:p)
    if(a<=0) b.push(a===0 && z>0?{...p,edge:false}:p)
    if(a*z<0){
      const t=(d-planeDot(n,p))/(planeDot(n,q)-planeDot(n,p))
      const v=point(p.x+(q.x-p.x)*t,p.y+(q.y-p.y)*t,p.z+(q.z-p.z)*t)
      f.push({...v,edge:z>0&&p.edge}); b.push({...v,edge:z<0&&p.edge})
    }
  }
  front.push({...face,v:f});back.push({...face,v:b})
}
export function painter(faces,paint) {
  let budget=18000
  function walk(list,depth) {
    if(list.length<2){if(list.length)paint(list[0]);return}
    // Le prese dei fori seguono l'ordinamento, senza suddividere le superfici.
    const planes=list.filter(f=>f.n&&!f.voidHit)
    if(!planes.length || depth>70 || budget<0){
      list.sort((a,b)=>a.v[0].z-b.v[0].z).forEach(paint);return
    }
    let cut=planes[0],best=Infinity
    // Prefer a balanced partition with few cuts. Limit work on large models.
    for(let i=0;i<planes.length;i+=Math.ceil(planes.length/6)) {
      const s=planes[i]
      let bias=0, cuts=0
      for(const f of list){
        if(f.voidHit)continue
        let front=false, back=false
        for(const v of f.v){
          const k=side(v,s.n,s.d)
          if(k>0)front=true;else if(k<0)back=true
          if(front&&back)break
        }
        if(front&&back)cuts++
        else if(front)bias++; else if(back)bias--
      }
      const score=Math.abs(bias)+cuts*3
      if(score<best){best=score; cut=s}
    }
    const front=[],back=[],on=[]
    for(const f of list)split(f,cut.n,cut.d,front,back,on)
    budget-=front.length+back.length+on.length-list.length
    walk(back,depth+1);on.forEach(paint);walk(front,depth+1)
  }
  walk(faces,0)
}
function inside(x,y,pts) {
  let hit=false
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
    const a=pts[i], b=pts[j]
    if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)hit=!hit
  }
  return hit
}
function plank(ctx,c,face) {
  const z=face.v[0].z
  const o=c.project(0,0,z),a=sub(c.project(1,0,z),o),b=sub(c.project(0,1,z),o)
  ctx.transform(a.x,a.y,b.x,b.y,o.x,o.y)
  const xs=face.v.map(p=>p.x),ys=face.v.map(p=>p.y)
  const lo=Math.min(...xs),hi=Math.max(...xs),low=Math.min(...ys),high=Math.max(...ys)
  if(face.material==='pietra'||face.fill.toLowerCase()==='#c9c8c3') {
    const size=.6*Math.max(1,Math.ceil(Math.max(hi-lo,high-low)/48))
    ctx.fillStyle='#41474c3d'
    for(let i=0,x=Math.floor(lo/size)*size;i<82&&x<hi;i++,x+=size)ctx.fillRect(x,low,.008,high-low)
    for(let i=0,y=Math.floor(low/size)*size;i<82&&y<high;i++,y+=size)ctx.fillRect(lo,y,hi-lo,.008)
    return
  }
  // Adapt board density at small scales or large extents.
  const width=Math.max(.18,5/c.unit,(high-low)/100,(hi-lo)/350)
  for(let j=Math.floor(low/width),i=0;i<103&&j*width<high;j++,i++){
    const y=j*width
    ctx.fillStyle=j%3===0?'#69361312':'#fff9de12';ctx.fillRect(lo,y,hi-lo,width)
    ctx.fillStyle='#6438103b';ctx.fillRect(lo,y,hi-lo,.005)
    ctx.fillStyle='#fff9db4f';ctx.fillRect(lo,y+.005,hi-lo,.005)
    const length=width*7
    const off=length*((j*13%17+17)%17)/17
    for(let x=Math.floor((lo-off)/length)*length+off,k=0;x<hi&&k<54;x+=length,k++){
      ctx.fillStyle='#6d41173d';ctx.fillRect(x,y,.006,width)
      ctx.fillStyle=(j+k)%3===0?'#fff6de21':'#87471d0d'
      ctx.fillRect(x,y,length,width*.84)
    }
  }
}
function frame(ctx,c,a,b,z,opening) {
  const o=P(c,a),u=sub(P(c,b),o),v=sub(c.project(a.x,a.y,a.z-z),o)
  const W=opening.w,H=opening.h
  ctx.transform(u.x/W,u.y/W,v.x/z,v.y/z,o.x,o.y)
  function rect(x,y,w,h,fill) {ctx.fillStyle=fill;ctx.fillRect(x,y,w,h)}
  function grad(x,y) {return ctx.createLinearGradient(0,0,x,y)}
  const m=Math.min(W*.11,H*.1,.065)
  const handleSide=dot(normal(vector(a,b)),eye(c))*(opening.swing??1)>0
  if(opening.windowType||opening.doorType){
    // A scala ridotta proietta sul piano del vano gli stessi pezzi di libreria.
    const glass=grad(W,H*.66)
    for(const [t,col] of [[0,'#74abc36e'],[.32,'#ffffff8c'],[.35,'#c7e6fb44'],[1,'#4e8cab77']])glass.addColorStop(t,col)
    const draw=(l,r,b,h,fill)=>rect(l-opening.at+W/2,opening.sill+H-h,r-l,h-b,fill)
    sezioniInfisso(opening,Infinity,(l,r,b,h,y,Y,mat)=>{
      if(handleSide||y*Y<=0)draw(l,r,b,h,coloreTelaio(opening,mat))
    },(l,r,b,h)=>draw(l,r,b,h,opening.glazing==='frosted'||opening.paneTone?'#d8eceecf':glass))
  }else if(opening.kind==='door'&&opening.glazing){
    // Il vano è già ritagliato nel muro. Dipingi solo i montanti e i
    // traversi opachi, lasciando trasparente la superficie della lastra.
    const s=Math.min(.047,W*.11,H*.09)
    const l=3.25*s,r=W-l,t=2.2*s,b=H-.008-2.8*s
    const wood=grad(W,H)
    wood.addColorStop(0,'#a16d47');wood.addColorStop(.54,'#d7ad84');wood.addColorStop(1,'#a47955')
    rect(0,0,l,H,wood);rect(r,0,l,H,wood)
    rect(l,0,r-l,t,wood);rect(l,b,r-l,H-b,wood)
    rect(0,0,W,s,'#976443');rect(0,s,s,H-s,'#805233');rect(W-s,s,s,H-s,'#885839')
    rect(s,s,W-2*s,s*.16,'#f3d9b8')
    rect(s,s,s*.15,H-s,'#604633');rect(W-s*1.15,s,s*.15,H-s,'#604633')
    const satin=opening.glazing==='frosted',glass=grad(W*.92,H*.23)
    const stops=satin?[[0,'#bbd2dfd9'],[.46,'#eff8ffda'],[1,'#acc8d4de']]:
      [[0,'#74abc34d'],[.26,'#d5efff32'],[.32,'#ffffff8c'],[.345,'#e1f6ff33'],[.62,'#83bed625'],[1,'#4e8cab52']]
    for(const [at,color] of stops)glass.addColorStop(at,color)
    rect(l,t,r-l,b-t,glass)
    const trim=.20*s
    rect(l-trim,t-trim,r-l+2*trim,trim,'#513828')
    rect(l-trim,t,trim,b-t,'#694631');rect(r,t,trim,b-t,'#f6dab7')
    rect(l-trim,b,r-l+2*trim,trim,'#f6dab7')
    if(opening.hinge==='end'){ctx.translate(W,0);ctx.scale(-1,1)}
    if(H>.93){
      const x=W-3*s,y=H-.96
      rect(x,y,s,.11,'#556068');rect(x-2*s,y+.03,3*s,.022,'#3b454b')
      rect(x-2*s,y+.03,3*s,.007,'#e7edf1')
    }
  }else if(opening.kind==='door') {
    rect(0,0,W,H,'#704f39')
    rect(.009,.009,W-.018,H,'#b38962')
    rect(m,m,W-2*m,H,'#59422e')
    const wood=grad(W,H)
    wood.addColorStop(0,'#b7885b');wood.addColorStop(.58,'#d7ad84');wood.addColorStop(1,'#a47955')
    rect(m+.012,m+.012,W-2*m-.024,H-m-.028,wood)
    for(let i=0;i<18;i++)rect(m+.016+(W-2*m-.035)*i/18,m+.02,.003,H-m-.04,'#422a1d1b')
    for(let i=1;i<=3;i++)rect(m+.012,(H-m)*i/4+m,W-2*m-.024,.009,'#78533475')
    if(opening.hinge==='end'){ctx.translate(W,0);ctx.scale(-1,1)}
    const y=H-Math.min(1.02,H*.53),x=Math.max(.06,W-m-.09)
    rect(x-.018,y-.035,.039,.127,'#5d6161')
    rect(x-.13,y,.16,.031,'#404a51');rect(x-.13,y,.16,.011,'#e4e6df')
  } else {
    const sky=grad(W*.19,H)
    sky.addColorStop(0,'#87b8d3');sky.addColorStop(.65,'#d7e9ef');sky.addColorStop(1,'#b5ced3')
    rect(0,0,W,H,'#677e88');rect(.009,.009,W-.018,H-.018,'#fdfbf4')
    rect(m,m,W-2*m,H-2*m,sky)
    const shine=grad(W,H*.66)
    for(const [t,col] of [[0,'#ffffff00'],[.25,'#ffffff11'],[.26,'#ffffff88'],[.4,'#ffffff66'],[.41,'#ffffff00'],[.45,'#ffffff00'],[.46,'#ffffff88'],[.49,'#ffffff55'],[.5,'#ffffff00']])shine.addColorStop(t,col)
    rect(m,m,W-2*m,H-2*m,shine)
    rect(m,m,W-2*m,.025,'#425c6840')
    if(W>.88){rect(W/2-m*.52,m,m*1.14,H-2*m,'#647e88');rect(W/2-m*.5,m,m,H-2*m,'#fffdf7')}
    rect(0,H-m,W,m,'#c1c6c5')
    rect(0,H-m,W,m*.42,'#fffdf8')
    if(handleSide){
      const {x,z,dir,length}=manigliaStandard(opening)
      rect(x-.012,H-z-.024,.024,.048,coloriInfissi.metallo)
      rect(x,H-z-.009,dir*length,.018,coloriInfissi.grafite)
    }
  }
}

export function wallJoins(walls) {
  const links=new Map()
  for(const w of walls) {
    // Un profilo ricostruito ha già le sue testate, anche quando una
    // delle due è diritta. Non raccordare nuovamente il muro adiacente.
    if('cutA' in w)continue
    for(const [a,b] of [[w.a,w.b],[w.b,w.a]]) {
      const k=key(a,w)
      if(!links.has(k))links.set(k,[])
      links.get(k).push({w,v:vector(a,b)})
    }
  }
  // Mitre joints only at a shared endpoint. T joints keep their square cut.
  return (wall,at,dir,u,n,max)=>{
    const pair=links.get(key(at,wall))
    if(pair.length!==2)return 0
    const adj=pair.find(x=>x.w!==wall)
    if(!adj)return 0
    const c=dot(n,adj.v)
    if(Math.abs(c)<.05)return 0
    const offset=(dir*adj.w.t + dot(adj.v,u)*wall.t)/c/2
    return Math.abs(offset)<Math.min(2*wall.t,max-.0001)?offset:0
  }
}

// Il calcolo per gli agganci, la stampa e la selezione a riquadro continua
// a usare le sole superfici anteriori, indipendentemente dallo stile.
export function geometry(c,scene,opts) {
  return build(c,scene,opts)
}

function tracciato(i){
  if(!i.finish)return null
  const sample=campionePosa(i.material,i.finish)
  return sample.layout!=='plain'||i.material==='cemento'?sample:null
}

function build(c,scene,opts,styles) {
  const view=eye(c),faces=[],floors=[],shadows=[],symbols=[]
  const center=bounds(scene.items)
  const walls=scene.items.filter(i=>i.kind==='wall'),join=wallJoins(walls)
  let group=faces,material,faceIndex=null
  const angle=Number.isFinite(opts.sun)?opts.sun:2.56
  const limit=Number.isFinite(opts.section)?opts.section:Infinity
  function top(v,id,fill,detail) {
    if(v.length>=3)group.push({v,id,fill,detail,material,faceIndex})
  }
  function vertical(a,b,z0,z1,id,color,edges=[true,true,true,true],detail=null,base=z0,top=z1,darken=1) {
    if(c.plan || z1-z0<EPS || norm(sub(a,b))<EPS)return
    let n=normal(vector(a,b))
    const facing=dot(n,view)
    if(Math.abs(facing)<EPS)return
    if(facing<0)n={x:-n.x,y:-n.y}
    const v=[
      point(a.x,a.y,z0,edges[0]),point(b.x,b.y,z0,edges[1]),
      point(b.x,b.y,z1,edges[2]),point(a.x,a.y,z1,edges[3]),
    ]
    // In screen space, the lighting gradient must be perpendicular to
    // horizontal edges, or lintels and jambs would acquire visible seams.
    const light=bound(.91+.116*(Math.cos(angle)*n.x+Math.sin(angle)*n.y),.76,1.03)*darken
    const low=c.project(a.x,a.y,base),e=normal(vector(low,c.project(b.x,b.y,base)))
    const dz=dot(sub(c.project(a.x,a.y,top),low),e)
    const high={x:low.x+dz*e.x,y:low.y+dz*e.y}
    group.push({v,n,d:dot(n,a),id,fill:tint(color,light),detail,material:detail?null:material,faceIndex,
      shade:{low,high,color,light}})
  }
  for(const original of scene.items) {
    const style=styles?.get(original.id)
    const item=style?.plain?{...original,material:null,color:style.color||original.color}:original
    if(item.kind==='mesh'||item.kind==='face'){
      meshGeometry(item,c,style,angle,limit,faces,shadows,scene.meta?.skp)
      continue
    }
    const floor=item.kind==='floor'
    if(!floor&&item.kind!=='solid')continue
    const {points:ps,id}=item
    if(!Array.isArray(ps)||ps.length<3)continue
    const col=item.color||(floor?'#dfc39f':'#a7c3d6')
    material=item.material
    const base=item.z??0
    const z0=base-(floor?item.h:0),z1=Math.min(limit,base+(floor?0:item.h))
    const flat=!floor&&item.h===0&&z0<=limit
    if(!flat&&z1<=z0+EPS)continue
    group=floor&&base<=0&&!opts.building?floors:faces
    const sign=Math.sign(ps.reduce((s,p,i)=>s+cross(p,ps[(i+1)%ps.length]),0))
    if(!sign)continue
    for(let i=0;i<ps.length;i++){
      const a=ps[i],b=ps[(i+1)%ps.length]
      faceIndex=i+2
      const direction=sign*cross(sub(b,a),view)
      if(direction<0&&styles&&!style?.plain&&item.strata){
        let high=base
        for(const layer of item.strata){
          const low=high-item.h*layer.ratio
          if(low<z1-EPS){
            const index=group.length
            vertical(a,b,low,Math.min(high,z1),id,layer.color)
            if(group.length>index)Object.assign(group.at(-1),{material:layer.material,custom:null})
          }
          high=low
        }
      }else if(direction<0)vertical(a,b,z0,z1,id,col)
      else if(style?.rear&&!c.plan&&!flat&&direction>EPS){
        const n=normal(vector(a,b))
        rearFace(style,id,[point(a.x,a.y,z0),point(b.x,b.y,z0),
          point(b.x,b.y,z1),point(a.x,a.y,z1)],{x:sign*n.x,y:sign*n.y,z:0})
      }
    }
    const vertices=ps.map(p=>point(p.x,p.y,z1))
    faceIndex=z1<base+(floor?0:item.h)-EPS?null:1
    const wood=floor&&!material
    top(vertices,id,floor?col:flat?tint(col,.63,81):tint(col,.85,38),wood?'plank':null)
    if(flat)group.at(-1).flat=true
    if(!floor&&!flat&&z1>0)castShadow(shadows,style,{v:ps,h:z1,z:z0})
  }
  group=faces;faceIndex=null
  for(const w of walls) {
    const firstFace=faces.length
    const wallBase=w.z??0
    const style=styles?.get(w.id)
    material=style?.plain?null:w.material
    const {a,b,id}=w,L=norm(sub(b,a))
    if(!(L>EPS))continue
    const u=vector(a,b),n=normal(u),H=height(w,c,opts,center),T=w.t/2
    if(H<=EPS)continue
    const front=dot(n,view)>=0?1:-1, end=dot(u,view)>0?1:-1
    const col=style?.color||w.color||'#efede4',cap=c.plan?tint(col,.64,26):tint(col,.56,112)
    const cuts=[...(w.openings||[])].sort((a,b)=>a.at-b.at)
    const first=cuts[0],last=cuts[cuts.length-1]
    const x0=w.cutA??join(w,a,1,u,n,first?first.at-first.w/2:L/2)
    const x1=w.cutB??join(w,b,-1,u,n,last?L-last.at-last.w/2:L/2)
    function pt(x,s,z=0,edge=true){
      const offset=x===0?x0:x===L?x1:0
      return point(a.x+(x+s*offset)*u.x+s*T*n.x,a.y+(x+s*offset)*u.y+s*T*n.y,z+wallBase,edge)
    }
    // Anche i gradienti e gli infissi seguono la quota assoluta del piano.
    function wallVertical(a,b,bottom,top,key,color,edges,detail,low=bottom,high=top,darken){
      vertical(a,b,bottom+wallBase,top+wallBase,key,color,edges,detail,low+wallBase,high+wallBase,darken)
    }
    if(wallBase+H>0){
      const shadow={v:[pt(0,-1),pt(L,-1),pt(L,1),pt(0,1)],h:wallBase+H}
      if(wallBase)shadow.z=wallBase
      if(!c.plan&&cuts.some(o=>o.kind==='void')){
        // Proietta in una sola passata i tratti rimasti, compreso l'architrave.
        const mesh=shadow.mesh=[]
        const block=(i,j,low,high)=>{
          if(j-i<=EPS||high-low<=EPS)return
          const ring=z=>[pt(i,-1,z),pt(j,-1,z),pt(j,1,z),pt(i,1,z)]
          const base=ring(low),cap=ring(high)
          mesh.push(base,cap)
          for(let k=0;k<4;k++){
            const l=(k+1)%4
            mesh.push([base[k],base[l],cap[l],cap[k]])
          }
        }
        let start=0
        for(const o of cuts)if(o.kind==='void'&&o.sill<H){
          const i=o.at-o.w/2,j=o.at+o.w/2
          block(start,i,0,H);block(i,j,0,o.sill);block(i,j,o.sill+o.h,H)
          start=j
        }
        block(start,L,0,H)
      }
      castShadow(shadows,style,shadow)
    }
    if(style?.rear&&!c.plan){
      // Base e spigolo lontano della parete. I bordi superiori sono già
      // disegnati dai cappelli, quelli dei vani dalle porte e finestre.
      const s=-front,x=end>0?0:L
      rearFace(style,id,[pt(0,s,0,true),pt(L,s,0,x===L),pt(L,s,H,false),pt(0,s,H,x===0)],n)
      rearFace(style,id,[pt(x,s),pt(x,front,0,false),pt(x,front,H,false),pt(x,s,H,false)],u)
    }
    function lid(i,j) {
      faceIndex=H>=w.h-EPS?'top':null
      if(j-i>EPS&&styles&&!style?.plain&&w.strata&&!w.coatings?.top){
        let s=-1
        for(const layer of w.strata){
          const t=s+2*layer.ratio
          top([pt(i,s,H),pt(j,s,H),pt(j,t,H),pt(i,t,H)],id,layer.color)
          Object.assign(group.at(-1),{custom:null,material:layer.material,stratum:true})
          s=t
        }
      }else if(j-i>EPS)top([pt(i,-1,H),pt(j,-1,H),pt(j,1,H),pt(i,1,H)],id,cap)
      faceIndex=null
    }
    const flank=front>0?'side+':'side-'
    // Suddividi solo il disegno dei fianchi. Le facce usate da Misura,
    // Stirare e dagli agganci mantengono il contorno del muro intero.
    const band=styles&&w.coatings?.[flank]?.band
    const faceCuts=tagliFaccia(band).map(({region,key,nx,nz,d})=>{
      const plane={x:u.x*nx,y:u.y*nx,z:nz}
      return {region,key,plane,offset:d+dot(plane,a)+nz*wallBase}
    })
    function panel(i,j,z0,z1,left=true,right=true) {
      if(j-i<=EPS||z1-z0<=EPS||c.plan)return
      faceIndex=flank
      const index=faces.length
      wallVertical(pt(i,front),pt(j,front),z0,z1,id,col,[true,right,true,left],null,0,H)
      faceIndex=null
      if(!faceCuts.length||!faces[index])return
      faces[index].band='lower'
      for(const {region,key,plane,offset} of faceCuts){
        const j=faces.findLastIndex(f=>f.band===region)
        if(j<index)continue
        const lower=[],upper=[]
        split(faces.splice(j,1)[0],plane,offset,upper,lower,lower)
        for(const f of lower)faces.push({...f,band:region})
        for(const f of upper){
          const v=f.v.map((p,k,all)=>!style?.plain&&!side(p,plane,offset)&&
            !side(all[(k+1)%all.length],plane,offset)?{...p,edge:true}:p)
          faces.push({...f,v,shade:{...f.shade},band:key})
        }
      }
    }
    for(const x of [0,L]){
      const A=pt(x,-1),B=pt(x,1)
      faceIndex=x===0?'a':'b'
      if(cross(sub(B,A),view)*(x===0?1:-1)>0)wallVertical(A,B,0,H,id,col)
      faceIndex=null
    }
    let from=0,lastTop=0
    for(const o of cuts) {
      const i=bound(o.at-o.w/2,0,L),j=bound(o.at+o.w/2,0,L)
      const low=o.sill||0,high=low+o.h
      if(j<=i || ((!c.plan||Number.isFinite(limit))&&low>=H))continue
      panel(from,i,0,H,from===0,false)
      if(c.plan || high>=H-EPS){lid(lastTop,i);lastTop=j}
      if(c.plan&&o.kind==='void'){
        // La pianta conserva l'ingombro per stampa e selezione, senza anta.
        symbols.push({o,i,j,T,pt,arc:[]})
      }else if(c.plan) {
        const s=swingSide(o,n,a,center)
        // Il lato cerniere determina il perno e la direzione dell’anta
        // chiusa. La normale governa separatamente il verso di apertura.
        const reverse=o.hinge==='end'
        const base=pt(reverse?j:i,0),axis=reverse?{x:-u.x,y:-u.y}:u
        const symbol={o,i,j,base,u:axis,n,s,T,pt}
        const leaves=o.kind==='door'?(porte.get(o.doorType)?.leaves??1):anteFinestra(o)
        // Stessa traccia per il disegno, la selezione e gli ingombri di stampa.
        if(scorre(o)||solleva(o)||fissa(o)){
          symbol.track=solleva(o)?'lift':fissa(o)?'fixed':'slide'
          symbol.arc=[pt(i,0),pt(j,0)]
        }else if(leaves){
          const radius=o.w/leaves
          symbol.arc=Array.from({length:25},(_,k)=>{
            const d=k*Math.PI/48
            return point(base.x+radius*(axis.x*Math.cos(d)+s*n.x*Math.sin(d)),
              base.y+radius*(axis.y*Math.cos(d)+s*n.y*Math.sin(d)),base.z)
          })
          if(o.kind==='door'&&leaves===2){
            const other=pt(reverse?i:j,0)
            symbol.second=[other,...symbol.arc.map(p=>point(other.x+p.x-base.x-2*axis.x*dot(sub(p,base),axis),
              other.y+p.y-base.y-2*axis.y*dot(sub(p,base),axis),base.z))]
          }
        }else{
          const tip=s*(1+Math.min(.22,o.w*.23)/T)
          symbol.tilt=[pt(i+o.w*.12,0),pt(o.at,tip),pt(j-o.w*.12,0)]
        }
        symbols.push(symbol)
      } else {
        panel(i,j,0,low,false,false)
        panel(i,j,high,H,false,false)
        const x=end>0?i:j
        wallVertical(pt(x,1),pt(x,-1),low,Math.min(high,H),id,col,undefined,null,0,H,.88)
        if(o.kind==='void'){
          if(low>0){
            // Solo la muratura a filo, senza davanzale né soglia aggiunta.
            top([pt(i,-1,low),pt(j,-1,low),pt(j,1,low),pt(i,1,low)],id,cap)
            faces.at(-1).paintFace='reveal'
          }
          if(styles&&opts.pickVoids){
            // Piano di presa trasparente. Il normale ordinamento delle facce
            // lo nasconde dietro agli oggetti in primo piano e alle spallette.
            const count=faces.length
            wallVertical(pt(i,0),pt(j,0),low,Math.min(high,H),o.id,col)
            if(faces.length>count)faces.at(-1).voidHit=true
          }
          from=j
          continue
        }
        if(low>0) {
          const ext=1+.04/T
          top([pt(i,-ext,low),pt(j,-ext,low),pt(j,ext,low),pt(i,ext,low)],o.id,'#f8f6ee')
          wallVertical(pt(i,front*ext),pt(j,front*ext),Math.max(0,low-.03),low,o.id,'#deded8')
        } else {
          top([pt(i,-1),pt(j,-1),pt(j,1),pt(i,1)],o.id,'#dfcdb5')
        }
        // Sotto otto pixel di profondità basta una faccia per il disegno.
        // I tagli, i vasistas e le geometrie usate dagli agganci restano in 3D.
        const simple=styles&&!scorre(o)&&!o.doorType&&!o.frameFinish&&o.depth*c.unit<8&&high<=H&&o.windowType!=='ed-finestra-vasistas'
        if((o.windowType||o.doorType)&&!simple){
          // Telaio, maniglie e vetri condividono la presa e lo stile del vano.
          const wallMaterial=material
          material=null
          sezioniInfisso(o,H,(l,r,b,h,y,Y,finish)=>{
            material=o.frameFinish||null
            const color=coloreTelaio(o,finish),f=(front>0?Y:y)/T,x=end>0?r:l
            wallVertical(pt(l,f),pt(r,f),b,h,o.id,color)
            wallVertical(pt(x,y/T),pt(x,Y/T),b,h,o.id,color)
            top([pt(l,y/T,h),pt(r,y/T,h),pt(r,Y/T,h),pt(l,Y/T,h)],o.id,tint(color,.85,38))
          },(l,r,b,h,y,Y)=>{
            const v=[pt(l,y/T,b),pt(r,y/T,b),pt(r,Y/T,h),pt(l,Y/T,h)]
            let n=faceNormal(v)
            if(dot(n,view)*Math.cos(c.el)+n.z*Math.sin(c.el)<0)n={x:-n.x,y:-n.y,z:-n.z}
            faces.push({id:o.id,v,n,d:planeDot(n,v[0]),fill:o.glazing==='frosted'||o.paneTone?'#dbebedbb':coloriInfissi.vetro+'40',material:'vetro'})
          })
          material=wallMaterial
        }else if(high<=H+EPS) {
          if(o.kind==='door') {
            const left=Math.max(.001,Math.abs(w.cutA||0),i-.048),right=Math.min(L-.001,L-Math.abs(w.cutB||0),j+.048)
            const f=front*(1+.013/T), head=Math.min(high+.048,H)
            const trim=(start,finish,z,h) => {
              if(finish>start)wallVertical(pt(start,f),pt(finish,f),z,h,o.id,'#c79870',undefined,null,0,H)
            }
            trim(left,i,0,high);trim(j,right,0,high);trim(left,right,high,head)
          }
          const A=pt(i,0,high),B=pt(j,0,high)
          wallVertical(A,B,low,high,o.id,'#f4f3ef',undefined,{A,B,o})
        }
      }
      from=j
    }
    panel(from,L,0,H,from===0,true); lid(lastTop,L)
    if(!styles)continue
    // Le prese strutturali restano distinte da quelle del pennello.
    // Una sezione non consente di stirare il muro dalla sommità apparente.
    const axis=c.plan?{a:P(c,a),b:P(c,b)}:null
    const coatings=style?.plain?null:w.coatings
    for(let k=firstFace;k<faces.length;k++){
      const f=faces[k]
      if(f.id!==id)continue
      const role=f.paintFace??f.faceIndex??(f.shade?'reveal':'top')
      f.paintFace=role
      if(axis)f.paintAxis=axis
      if(!coatings)continue
      const coating=coatings[role]&&zonaDi(coatings[role],f.band)
      if(coating){
        const {color}=coating
        f.material=coating.material
        f.custom=tracciato(coating)
        if(f.shade){
          f.shade.color=color
          f.fill=tint(color,f.shade.light)
        }else f.fill=c.plan?tint(color,.64,26):tint(color,.56,112)
      }
      if(axis&&!f.stratum&&(coatings['side-']||coatings['side+'])){
        const [am,bm,bp,ap]=f.v
        f.bands={width:Math.min(7,w.t*c.unit*.5),edges:[
          [am,bm,coatings['side-']?.color],[bp,ap,coatings['side+']?.color]
        ]}
      }
    }
  }
  // Legare la finitura all'id impedisce alla trama del muro di passare
  // sugli infissi e mantiene inalterati i dati geometrici usati per lo snap.
  if(styles){
    const samples=new Map()
    for(const i of scene.items)if(i.finish&&!styles.get(i.id)?.plain){
      const sample=tracciato(i)
      if(sample)samples.set(i.id,sample)
    }
    if(samples.size)for(const group of [faces,floors])for(const face of group){
      // Anche una semplice tinta unita sostituisce la trama dell'intero muro.
      if('custom'in face)continue
      const sample=samples.get(face.id)
      if(!sample)continue
      face.custom=sample
      if(face.detail==='plank')face.detail=null
    }
  }
  return {faces,floors,shadows,symbols}
}

function castShadow(shadows,style,shadow){
  if(style?.shadow===0)return
  if(style?.shadow<1)shadow.opacity=style.shadow
  shadows.push(shadow)
}

function shade(ctx,c,polys,opts) {
  if(c.plan||opts.shadows===false)return
  const sun=Number.isFinite(opts.sun)
  const dx=sun?-.57*Math.cos(opts.sun):.04
  const dy=sun?-.57*Math.sin(opts.sun):.032
  ctx.save()
  ctx.lineJoin='round'
  const alpha=ctx.globalAlpha
  for(const {v,h,z=0,mesh,opacity=1} of polys) {
    if(opacity!==1||ctx.globalAlpha!==alpha)ctx.globalAlpha=alpha*opacity
    const width=bound(h*c.unit*.034,1.5,20)
    const cast=(p,height)=>c.project(p.x+dx*height,p.y+dy*height,0)
    if(mesh){
      // Project each patch, keeping a single winding. One fill gives the union
      // of the shadows without covering a through hole or an empty recess.
      ctx.beginPath()
      for(const patch of mesh){
        const ps=patch.map(p=>cast(p,Math.max(0,p.z)))
        const area=ps.reduce((s,p,i)=>s+cross(p,ps[(i+1)%ps.length]),0)
        if(Math.abs(area)<EPS)continue
        if(area<0)ps.reverse()
        ctx.moveTo(ps[0].x,ps[0].y)
        for(const p of ps.slice(1))ctx.lineTo(p.x,p.y)
        ctx.closePath()
      }
      ctx.fillStyle='rgba(33,50,73,.135)';ctx.fill()
      continue
    }
    if(v.length<3)continue
    const shadow=v.map(p=>cast(p,h))
    if(shadow.length<3)continue
    if(sun){
      // Project each side as well as the top. Non-zero winding avoids
      // accumulating opacity where adjacent projected faces overlap.
      ctx.beginPath()
      const lower=v.map(p=>cast(p,Math.max(0,z)))
      const sign=Math.sign(lower.reduce((sum,p,i)=>sum+cross(p,lower[(i+1)%lower.length]),0))
      function contour(ps){
        ctx.moveTo(ps[0].x,ps[0].y)
        for(const p of ps.slice(1))ctx.lineTo(p.x,p.y)
        ctx.closePath()
      }
      contour(shadow)
      for(let i=0;i<v.length;i++){
        const j=(i+1)%v.length
        if(sign*cross(sub(lower[j],lower[i]),sub(shadow[i],lower[i]))>0)
          contour([lower[i],lower[j],shadow[j],shadow[i]])
      }
      ctx.fillStyle='rgba(33,50,73,.135)';ctx.fill()
    }
    path(ctx,shadow)
    if(!sun){ctx.fillStyle='rgba(29,48,66,0.12)';ctx.fill()}
    ctx.strokeStyle='rgba(29,48,66,0.045)';ctx.lineWidth=width;ctx.stroke()
    if(z>.1)continue
    path(ctx,v.map(p=>c.project(p.x,p.y,0)))
    for(const factor of [2,1,.4]){
      ctx.lineWidth=width*factor
      ctx.strokeStyle='rgba(34,44,55,'+(.045/factor)+')';ctx.stroke()
    }
  }
  ctx.restore()
}

function displayStyles(scene,xray,compare){
  const styles=new Map()
  // La vista globale non scrive `display` sugli elementi del modello.
  // Calcolarla a ogni disegno include anche anteprime e nuovi elementi.
  if(xray){
    function show(item,phaseColor){
      styles.set(item.id,{mode:'xray',alpha:phaseColor ? .48 : .24,shadow:0,color:phaseColor||'#8ed6f5',rear:[],plain:true})
    }
    for(const item of scene.items){
      if(!['solid','face','mesh','wall','floor'].includes(item.kind))continue
      const phaseColor=compare&&item.phase?item.color:null
      show(item,phaseColor)
      for(const opening of item.openings||[])show(opening,phaseColor)
    }
    return styles
  }
  function architectural(item){
    if(item.display?.mode!=='transparent')return
    const alpha=bound(item.display.opacity/100,0,1)
    if(alpha<1)styles.set(item.id,{mode:'transparent',alpha,shadow:alpha,fadeEdges:true})
  }
  for(const item of scene.items){
    if(item.kind==='wall'||item.kind==='floor'){
      architectural(item)
      for(const opening of item.openings||[])architectural(opening)
      continue
    }
    if(!item.display||!['solid','mesh','face'].includes(item.kind))continue
    const {mode,opacity}=item.display
    if(!['shaded','mono','hidden','wire','transparent','xray'].includes(mode))continue
    const alpha=mode==='wire'?0:mode==='transparent'||mode==='xray'?bound(opacity/100,0,1):1
    const shadow=mode==='hidden'||mode==='xray'?0:alpha
    const color=mode==='mono'?'#c5c5c5':mode==='xray'?'#8ed6f5':null
    const rear=mode==='wire'||mode==='xray'?[]:null
    styles.set(item.id,{mode,alpha,shadow,color,rear,plain:mode!=='transparent'})
  }
  return styles
}

// Il telaio, il vetro e le trame hanno più strati sovrapposti. Componili
// prima a piena opacità, poi applica la trasparenza una volta sola. Riusa
// il ritaglio in pixel fisici anche nel PNG e nelle tavole di stampa.
const patches=new WeakMap()
function composite(ctx,vs,alpha,paint){
  if(!ctx.canvas?.ownerDocument&&!globalThis.OffscreenCanvas)return false
  const {a,b,c,d,e,f}=ctx.getTransform()
  const xs=vs.map(p=>p.x*a+p.y*c+e),ys=vs.map(p=>p.x*b+p.y*d+f)
  const left=Math.max(0,Math.floor(Math.min(...xs))-1),top=Math.max(0,Math.floor(Math.min(...ys))-1)
  const w=Math.min(ctx.canvas.width,Math.ceil(Math.max(...xs))+1)-left
  const h=Math.min(ctx.canvas.height,Math.ceil(Math.max(...ys))+1)-top
  if(w<=0||h<=0)return true
  let layer=patches.get(ctx)
  if(!layer){
    const surface=globalThis.OffscreenCanvas?new OffscreenCanvas(w,h):ctx.canvas.ownerDocument.createElement('canvas')
    layer=surface.getContext('2d')
    if(!layer)return false
    patches.set(ctx,layer)
  }
  const canvas=layer.canvas
  if(canvas.width<w)canvas.width=w
  if(canvas.height<h)canvas.height=h
  layer.resetTransform()
  layer.clearRect(0,0,w,h)
  layer.setTransform(a,b,c,d,e-left,f-top)
  paint(layer)
  ctx.save()
  ctx.resetTransform()
  ctx.globalAlpha*=alpha
  ctx.drawImage(canvas,0,0,w,h,left,top,w,h)
  ctx.restore()
  return true
}

// Le facce posteriori entrano nell'ordinamento in profondità, senza riempimento
// né selezione. Una superficie opaca più vicina copre anche questi spigoli.
function rearFace(style,id,v,n){
  const plane=n.z>1-EPS?{}:{n,d:planeDot(n,v[0])}
  style.rear.push({id,v,...plane,back:true})
}

function rearEdges(faces,floors,styles){
  const behind=[]
  for(const style of styles.values())if(style.rear?.length){
    style.seen=new Set()
    behind.push(...style.rear)
  }
  if(!behind.length)return behind
  const code=p=>[p.x,p.y,p.z].map(x=>Math.round(x*1e7)).join(':')
  // Ogni spigolo si disegna una volta. Il contorno anteriore ha la precedenza.
  function mark(face){
    const seen=styles.get(face.id)?.seen
    if(!seen)return false
    let visible=false
    const {v}=face,keys=v.map(code)
    for(let i=0;i<v.length;i++){
      if(!v[i].edge)continue
      const a=keys[i],b=keys[(i+1)%v.length],k=a<b?a+'|'+b:b+'|'+a
      if(face.back&&seen.has(k))v[i].edge=false
      else{seen.add(k);visible=true}
    }
    return visible
  }
  faces.forEach(mark)
  floors.forEach(mark)
  return behind.filter(mark)
}

export function render(ctx,scene,camera,opts={}) {
  const c=camera, hits=[]
  ctx.save()
  ctx.lineCap=ctx.lineJoin='round'
  grid(ctx,c,opts.grid!==false)
  paintBase(ctx,c,scene.underlay)
  const styles=displayStyles(scene,opts.xray,opts.compare)
  const {faces,floors,shadows,symbols}=build(c,scene,opts,styles)
  function interior(ctx,face,vs,sel,over,mode,alpha,seams=alpha===1) {
    const {detail,shade}=face
    path(ctx,vs)
    let fill=mode==='hidden'?'#ffffff':opts.xray?styles.get(face.id)?.color||'#8ed6f5':face.fill
    if(shade&&mode!=='hidden') {
      const {low,high,color,light}=shade
      fill=ctx.createLinearGradient(low.x,low.y,high.x,high.y)
      fill.addColorStop(0,tint(color,light*.81))
      fill.addColorStop(.065,tint(color,light*.94))
      fill.addColorStop(1,tint(color,light*.98,8))
    }
    const inherited=ctx.globalAlpha
    if(alpha<1)ctx.globalAlpha=inherited*alpha
    if(opts.xray||(!detail?.o?.glazing&&!detail?.o?.windowType&&!detail?.o?.doorType)){
      ctx.fillStyle=fill;ctx.fill()
      if(face.skp?.immagine)tramaSKP(ctx,c,face.skp.immagine,opts.onTexture)
      // Close antialiasing gaps between coplanar patches without drawing seams.
      if(seams){ctx.strokeStyle=fill;ctx.lineWidth=.85;ctx.stroke()}
    }
    if(detail&&!opts.xray) {
      ctx.save();ctx.clip()
      if(detail==='plank')plank(ctx,c,face)
      else frame(ctx,c,detail.A,detail.B,detail.o.h,detail.o)
      ctx.restore()
    }
    if((face.material||face.custom)&&!detail&&!opts.xray){
      ctx.save();ctx.clip();surface(ctx,c,face);ctx.restore()
    }
    if(face.bands&&!opts.xray){
      // In pianta mostra il colore di ciascun fianco sul suo bordo interno.
      ctx.save();path(ctx,vs);ctx.clip()
      ctx.lineWidth=face.bands.width
      for(const [a,b,color] of face.bands.edges)if(color){
        const A=P(c,a),B=P(c,b)
        ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y)
        ctx.strokeStyle=color;ctx.stroke()
      }
      ctx.restore()
    }
    if(sel||over){
      path(ctx,vs)
      const chosen=sel&&opts.face!=null&&opts.face===face.faceIndex
      const pointed=over&&opts.hoverFace!=null&&opts.hoverFace===face.faceIndex
      ctx.fillStyle=chosen?'#f8842466':pointed?'#f884244d':sel?'#0c85ff30':'#31b8ff1b'
      ctx.fill()
    }
    if(alpha<1)ctx.globalAlpha=inherited
  }
  function paint(face) {
    const {v,id,back}=face
    const vs=v.map(p=>P(c,p))
    if(vs.every(p=>p.x<0)||vs.every(p=>p.y<0)||vs.every(p=>p.x>c.w)||vs.every(p=>p.y>c.h))return
    const sel=opts.selected===id||opts.selection?.has(id),over=opts.hover===id
    const {mode,alpha=face.skp?.opacity??1,fadeEdges}=styles.get(id)||{}
    const flat=face.flat&&!['hidden','wire','xray'].includes(mode)
    const edge=sel?'#0476dd':over?'#3095dd':mode==='hidden'?'#202934':mode==='wire'?'#233c51':
      mode==='xray'?back?'#236e9a':'#155777':flat?'#39728e':c.plan?'#33495a':'#344658b5'
    if(face.voidHit){
      hits.push({id,vs})
      if(sel||over){
        ctx.save();ctx.beginPath()
        for(let i=0;i<v.length;i++)if(v[i].edge){
          const a=vs[i],b=vs[(i+1)%vs.length]
          ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
        }
        ctx.setLineDash([5,3]);ctx.lineWidth=sel?2:1.5;ctx.strokeStyle=edge;ctx.stroke();ctx.restore()
      }
      return
    }
    if(face.edgeOnly){
      // In pianta una faccia verticale si proietta su un segmento.
      path(ctx,vs)
      ctx.strokeStyle=edge;ctx.lineWidth=sel?2.1:over?1.8:1.35;ctx.stroke()
      return
    }
    if(alpha>0&&!back){
      const layered=fadeEdges&&(face.detail||face.material||face.custom||face.bands)&&
        composite(ctx,vs,alpha,layer=>interior(layer,face,vs,sel,over,mode,1,false))
      if(!layered)interior(ctx,face,vs,sel,over,mode,alpha)
    }
    if(!back)hits.push({id,vs,faceIndex:face.faceIndex??null,paintFace:face.paintFace,axis:face.paintAxis,band:face.band})
    // Anche a opacità zero conserviamo la presa e il contorno di selezione.
    const fade=fadeEdges&&!sel&&!over
    if(fade&&alpha===0)return
    const inherited=ctx.globalAlpha
    if(fade)ctx.globalAlpha=inherited*alpha
    ctx.beginPath()
    for(let i=0;i<v.length;i++) {
      if(!v[i].edge)continue
      const a=vs[i],b=vs[(i+1)%vs.length]
      ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
    }
    const dashed=back&&mode==='xray'
    if(flat||dashed)ctx.setLineDash(dashed?[4,3]:[6,3])
    ctx.strokeStyle=edge;ctx.lineWidth=sel?2.1:over||flat?1.55:c.plan||mode==='wire'||mode==='hidden'||mode==='xray'?1.05:.75;ctx.stroke()
    if(flat||dashed)ctx.setLineDash([])
    if(fade)ctx.globalAlpha=inherited
  }
  const rear=rearEdges(faces,floors,styles)
  // Se tutta la vista è trasparente, si possono tracciare subito gli
  // spigoli lontani senza cambiare l'ordine di selezione delle facce.
  if(opts.xray)rear.forEach(paint)
  painter(floors,paint)
  shade(ctx,c,shadows,opts)
  painter(!opts.xray&&rear.length?rear.concat(faces):faces,paint)
  for(const {o,i,j,base,T,pt,arc:sweep,tilt,track,second} of symbols) {
    const sel=opts.selected===o.id||opts.selection?.has(o.id),over=opts.hover===o.id
    const alpha=styles.get(o.id)?.alpha??1,inherited=ctx.globalAlpha
    if(alpha<1)ctx.globalAlpha=inherited*alpha
    const edge=sel?'#006cdd':over?'#278dcf':opts.xray?'#155777':'#344f61'
    const vs=[pt(i,-1),pt(j,-1),pt(j,1),pt(i,1)].map(p=>P(c,p))
    if(o.kind==='void'){
      // Due linee tratteggiate indicano il varco senza coprire il pavimento.
      ctx.save();ctx.beginPath()
      for(const k of [0,2]){
        ctx.moveTo(vs[k].x,vs[k].y);ctx.lineTo(vs[k+1].x,vs[k+1].y)
      }
      ctx.strokeStyle=sel||over?edge:'#57657388';ctx.lineWidth=sel?2:over?1.5:1
      ctx.setLineDash([4,4]);ctx.stroke();ctx.restore()
      ctx.globalAlpha=inherited
      if(opts.pickVoids){
        const tol=Math.max(1,5/(T*c.unit))
        hits.push({id:o.id,vs:[pt(i,-tol),pt(j,-tol),pt(j,tol),pt(i,tol)].map(p=>P(c,p))})
      }
      continue
    }
    const A=P(c,base)
    path(ctx,vs)
    ctx.fillStyle=sel?'#acdafa':over?'#ccedff':opts.xray?'#8ed6f5':o.kind==='door'?'#fffbef':'#acd7ed'
    ctx.lineWidth=sel?2:1;ctx.strokeStyle=edge
    if(alpha>0)ctx.fill()
    if(alpha<1&&(sel||over||opts.xray))ctx.globalAlpha=inherited
    ctx.stroke()
    if(o.kind==='window'){
      for(const offset of [-.22,.22]) {
        const a=P(c,pt(i,offset)), b=P(c,pt(j,offset))
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()
      }
      const cols=finestre.get(o.windowType)?.cols??anteFinestra(o)
      for(let k=1;k<cols;k++){
        const x=i+(j-i)*k/cols,a=P(c,pt(x,-.62)),b=P(c,pt(x,.62))
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()
      }
    }
    if(track){
      const segment=(a,b)=>{ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()}
      const at=(along,side)=>P(c,pt(i+(j-i)*along,side))
      if(track==='lift'){
        for(let k=0;k<=12;k++)segment(at(k/12,-.75),at(k/12,.75))
      }else if(track==='slide'){
        const sign=o.hinge==='end'?-1:1
        const side=.55*(o.swing??1)
        segment(at(0,-side),at(.54,-side));segment(at(.46,side),at(1,side))
        const b=at(.5+.32*sign,0)
        segment(at(.5-.32*sign,0),b)
        for(const y of [-.36,.36])segment(b,at(.5+.2*sign,y))
      }
    }else if(tilt){
      const [l,tip,r]=tilt.map(p=>P(c,p))
      ctx.beginPath();ctx.moveTo(l.x,l.y);ctx.lineTo(tip.x,tip.y);ctx.lineTo(r.x,r.y)
      ctx.lineWidth=sel?2:1.5;ctx.stroke()
      hits.push({id:o.id,vs:[l,tip,r]})
    }else{
      for(const arc of [[A,...sweep.map(p=>P(c,p))],...(second?[second.map(p=>P(c,p))]:[])]){
      const A=arc[0]
      const B=arc[arc.length-1]
      ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y)
      if(o.kind==='window'&&!sel&&!over&&!opts.xray)ctx.strokeStyle='#28718e'
      ctx.lineWidth=o.kind==='door'?bound(c.unit*.035,1.8,5):bound(c.unit*.022,1.5,4)
      ctx.stroke()
      if(o.glazing&&!opts.xray){
        const margin=Math.min(.047,o.w*.11,o.h*.09)*3.25/o.w
        const pane=k=>ctx.lineTo(A.x+k*(B.x-A.x),A.y+k*(B.y-A.y))
        ctx.beginPath();pane(margin);pane(1-margin)
        ctx.lineWidth*=.52;ctx.strokeStyle=o.glazing==='clear'?'#86def7':'#effaff';ctx.stroke()
        ctx.strokeStyle=edge
      }
      ctx.beginPath();ctx.moveTo(arc[1].x,arc[1].y)
      for(const p of arc.slice(2))ctx.lineTo(p.x,p.y)
      ctx.lineWidth=sel?1.8:1;ctx.setLineDash([4,3]);ctx.stroke();ctx.setLineDash([])
      hits.push({id:o.id,vs:arc})
      }
    }
    if(alpha<1)ctx.globalAlpha=inherited
    const tol=Math.max(1,5/(T*c.unit))
    hits.push({id:o.id,vs:[pt(i,-tol),pt(j,-tol),pt(j,tol),pt(i,tol)].map(p=>P(c,p))})
  }
  ctx.restore()
  function hit(x,y) {
    for(let k=hits.length-1;k>=0;k--)if(inside(x,y,hits[k].vs))return hits[k]
  }
  const pick=(x,y)=>hit(x,y)?.id??null
  pick.band=(x,y)=>hit(x,y)?.band??null
  pick.face=(x,y,paint=false)=>{
    const target=hit(x,y)
    if(paint&&target?.axis){
      const {a,b}=target.axis
      // In pianta Y cresce in basso, la normale positiva punta a destra.
      return cross(sub(b,a),sub({x,y},a))< -EPS?'side-':'side+'
    }
    return paint&&target?.paintFace?target.paintFace:target?.faceIndex??null
  }
  return pick
}

// Clip one convex face. The section joins the two crossings of each patch.
// Edges interior to the triangulation of a concave face remain hidden.
function clipped(poly,z,segments){
  if(poly.every(p=>p.z<=z+EPS)){
    if(poly.some(p=>p.z<z-EPS)){
      for(let i=0;i<poly.length;i++){
        const a=poly[i],b=poly[(i+1)%poly.length]
        if(Math.abs(a.z-z)<EPS&&Math.abs(b.z-z)<EPS)segments.push([a,b])
      }
    }
    return poly
  }
  if(poly.every(p=>p.z>=z-EPS))return []
  const out=[]
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length]
    if(a.z<=z+EPS)out.push(a.z>z-EPS&&b.z>z+EPS?{...a,edge:true}:a)
    if((a.z<z-EPS&&b.z>z+EPS)||(a.z>z+EPS&&b.z<z-EPS)){
      const f=(z-a.z)/(b.z-a.z)
      out.push(point(a.x+(b.x-a.x)*f,a.y+(b.y-a.y)*f,z,a.z<z||a.edge))
    }
  }
  const ends=out.filter(p=>Math.abs(p.z-z)<EPS)
  if(ends.length>=2)segments.push([ends[0],ends.at(-1)])
  return out
}

function sectionLoops(segments){
  const k=p=>Math.round(p.x*1e6)+':'+Math.round(p.y*1e6)
  const links=new Map(),edges=new Map()
  for(const [a,b] of segments){
    const x=k(a),y=k(b),code=x<y?x+'|'+y:y+'|'+x
    if(x===y)continue
    if(edges.has(code))edges.delete(code)
    else edges.set(code,[a,b])
  }
  for(const [a,b] of edges.values())for(const [p,q] of [[a,b],[b,a]]){
    if(!links.has(k(p)))links.set(k(p),new Map())
    links.get(k(p)).set(k(q),q)
  }
  const loops=[]
  for(const [from,neighbours] of links)while(neighbours.size){
    const loop=[]
    let cursor=from
    do{
      const map=links.get(cursor),p=map.values().next().value
      if(!p)break
      loop.push(p)
      map.delete(k(p));links.get(k(p)).delete(cursor)
      cursor=k(p)
    }while(cursor!==from)
    if(loop.length>=3&&cursor===from)loops.push(loop)
  }
  return loops
}

function meshGeometry(item,c,style,angle,limit,faces,shadows,catalogo){
  const dati=!style?.plain&&originale(item,catalogo)
  const {id,color,material}=item
  const open=item.kind==='face',vertices=open?item.points:item.vertices
  const polys=open?[vertices.map((_,i)=>i)]:item.faces
  if(Number.isFinite(limit)&&vertices.every(p=>p.z<=limit+EPS))limit=Infinity
  const direction=eye(c),view={x:direction.x*Math.cos(c.el),y:direction.y*Math.cos(c.el),z:Math.sin(c.el)}
  const segments=[]
  let highest=-Infinity
  const silhouette=[]
  for(let ix=0;ix<polys.length;ix++){
    const ids=polys[ix],loop=ids.map(i=>vertices[i])
    let pieces,n
    try{n=faceNormal(loop);pieces=convexParts(loop)}catch{continue}
    const facing=planeDot(view,n)
    // Orient only the lighting and BSP normal. The contour and the direction
    // used for extrusion must stay unchanged when viewing the reverse side.
    if(open&&facing<0)n={x:-n.x,y:-n.y,z:-n.z}
    const edgeOnly=open&&Math.abs(facing)<=EPS
    const skp=dati&&aspettoFaccia(catalogo,dati,ix,open&&facing<0,loop)
    const illumination=Math.cos(angle)*n.x+Math.sin(angle)*n.y
    const light=bound(.87+.16*illumination+.17*n.z,.61,1.08)
    const edges=new Map(loop.map((p,i)=>[p,loop[(i+1)%loop.length]]))
    for(const part of pieces){
      const ps=part.map((p,i)=>point(p.x,p.y,p.z,edges.get(p)===part[(i+1)%part.length]))
      const v=clipped(ps,limit,segments)
      if(v.length<3)continue
      for(const p of v)highest=Math.max(highest,p.z)
      silhouette.push(v)
      if(!open&&facing<=EPS){
        if(style?.rear&&facing< -EPS)rearFace(style,id,v,{x:-n.x,y:-n.y,z:-n.z})
        continue
      }
      const plane=edgeOnly?{edgeOnly:true}:n.z>1-EPS?{}:{n,d:planeDot(n,loop[0])}
      faces.push({id,v,...plane,fill:tint(skp?.color||color,light),material,faceIndex:ix,skp})
    }
  }
  if(highest>EPS&&silhouette.length)castShadow(shadows,style,{h:highest,mesh:silhouette})
  if(open||!segments.length)return
  const loops=sectionLoops(segments)
  const depth=loops.map(p=>loops.filter(q=>q!==p&&inside(p[0].x,p[0].y,q)).length)
  const convert=p=>new Vector2(p.x,p.y)
  for(const [i,ring] of loops.entries()){
    if(depth[i]%2)continue
    const holes=loops.filter((q,j)=>depth[j]===depth[i]+1&&inside(q[0].x,q[0].y,ring))
    const all=[ring,...holes],ps=all.flat(),edges=new Map()
    for(const r of all)r.forEach((p,k)=>edges.set(p,r[(k+1)%r.length]))
    for(const tri of ShapeUtils.triangulateShape(ring.map(convert),holes.map(r=>r.map(convert)))){
      const v=tri.map((index,j)=>{
        const a=ps[index],b=ps[tri[(j+1)%3]]
        return point(a.x,a.y,limit,edges.get(a)===b||edges.get(b)===a)
      })
      silhouette.push(v)
      faces.push({id,v,fill:tint(color,.73,45),faceIndex:null})
    }
  }
}

// Planar procedural textures. Coordinates are expressed in world metres
// rather than canvas pixels, so masonry courses match across wall fragments.
function surface(ctx,c,face){
  const {material:m,v,n}=face
  const nz=n?.z||0,vertical=n&&Math.abs(nz)<.98
  const transparent=m==='vetro', metal=m==='metallo'
  if((transparent||metal)&&!face.custom){
    const pts=v.map(p=>P(c,p)),x=pts.map(p=>p.x),y=pts.map(p=>p.y)
    const grad=ctx.createLinearGradient(Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y))
    for(const [f,k] of [[0,'#27475b44'],[.36,'#efffff33'],[.39,'#ffffffaa'],[.425,'#ffffff33'],[1,'#425c7a55']])grad.addColorStop(f,k)
    ctx.fillStyle=grad;ctx.fill()
    return
  }
  if(c.unit<10&&!face.custom)return
  let u=vertical?normal(n):{x:1,y:0}
  const size=norm(u)||1
  u.x/=size;u.y/=size
  let w=vertical?{x:-n.x*nz/size,y:-n.y*nz/size,z:size}:{x:0,y:1,z:0}
  if(face.custom&&n)[u,w]=assiPosa(n.x,n.y,nz)
  const xs=v.map(p=>dot(p,u)),ys=v.map(p=>planeDot(p,w))
  const a=v[0]
  const origin=point(a.x-xs[0]*u.x-ys[0]*w.x,a.y-xs[0]*u.y-ys[0]*w.y,a.z-ys[0]*w.z)
  const o=P(c,origin),dx=sub(c.project(origin.x+u.x,origin.y+u.y,origin.z),o)
  const dy=sub(c.project(origin.x+w.x,origin.y+w.y,origin.z+w.z),o)
  if(Math.abs(cross(dx,dy))<.001)return
  ctx.transform(dx.x,dx.y,dy.x,dy.y,o.x,o.y)
  const lo=Math.min(...xs),hi=Math.max(...xs),bottom=Math.min(...ys),top=Math.max(...ys)
  if(face.custom)return disegnaFinitura(ctx,c.unit,face.custom,lo,hi,bottom,top)
  if(rivestimenti.has(m))return disegnaFinitura(ctx,c.unit,rivestimenti.get(m),lo,hi,bottom,top)
  const dims={mattone:[.32,.105],tegole:[.19,.33],rovere:[1.32,.18],noce:[1.52,.2],
    pietra:[.6,.6],marmo:[.84,.84],cemento:[1.5,.75]}[m]
  if(!dims){
    if(m==='erba'||m==='intonaco'){
      const step=Math.max(3/c.unit,(hi-lo)/25,(top-bottom)/25)
      ctx.fillStyle=m==='erba'?'#29472442':'#52473320'
      for(let y=Math.floor(bottom/step);y*step<top;y++)for(let x=Math.floor(lo/step);x*step<hi;x++){
        const r=Math.sin(x*11+y*32)
        ctx.fillRect((x+.38*r)*step,(y+.46*Math.cos(x*7-y))*step,step*.17,step*(m==='erba'?.4:.13))
      }
    }
    return
  }
  const stone=['pietra','marmo','cemento'].includes(m)
  const width=Math.max(dims[0],(hi-lo)/55),h=Math.max(dims[1],(top-bottom)/55)
  const joint=Math.max(.65/c.unit,m==='mattone'?.008:.004)
  const line=m==='mattone'?'#fff5cd9a':'#52352144'
  for(let row=Math.floor(bottom/h);row*h<top;row++){
    const y=row*h,shift=stone?0:m==='mattone'?Math.abs(row%2)*.5:m==='tegole'?0:Math.abs(row*23%11)/11
    ctx.fillStyle=line;ctx.fillRect(lo,y,hi-lo,joint)
    for(let i=Math.floor(lo/width-shift);(i+shift)*width<hi;i++){
      const x=(i+shift)*width
      ctx.fillStyle=(i+row)%3===0?'#37261c0f':'#faf2df09';ctx.fillRect(x,y,width,h)
      ctx.fillStyle=line;ctx.fillRect(x,y,joint,h)
      if(m==='tegole'){ctx.fillStyle='#ffdfb032';ctx.fillRect(x+width*.12,y,width*.28,h)}
      if(m==='marmo'){ctx.fillStyle='#ffffff42';ctx.fillRect(x,y+h*(.5+.2*Math.sin(i+row)),width,joint*.75)}
    }
  }
}
