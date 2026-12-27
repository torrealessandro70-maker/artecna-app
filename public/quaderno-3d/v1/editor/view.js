import {lengthText} from '../units.js'
import {gridValue} from './scatto.js'
import {dist,area,projectWall,wallCorners,openingRange} from './geometry.js'
import {pointsOf,angleAt,rectify,arc,circle,distance3} from './project.js'
import {geometry} from './render.js'
import {guideAxis,guideEnds,guidePoints} from './riferimenti.js'
import {pageCorners,pageBox} from './base-pdf.js'
import {disegnaMisura,dimensioniMisura} from './testo-misura.js'
export {distance3}

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const fmt = n => n.toLocaleString('it-IT', {minimumFractionDigits:2, maximumFractionDigits:3})
export const clean = n => Math.round(n * 1e5) / 1e5
export const vertices = pointsOf

export function camera(w, h, v) {
  const {plan, unit, center} = v
  const az = plan ? 0 : v.az, el = plan ? Math.PI/2 : v.el
  const c=Math.cos(az), s=Math.sin(az), u=Math.cos(el), f=Math.sin(el)
  const ox=w/2+v.dx, oy=h/2+v.dy
  function project(x, y, z=0) {
    x-=center.x; y-=center.y; z-=center.z
    const a=x*s+y*c
    return {x:ox+unit*(x*c-y*s), y:oy+unit*(a*f-z*u), d:a*u+z*f}
  }
  function ground(p,z=0) {
    const a=(p.x-ox)/unit, b=((p.y-oy)/unit+(z-center.z)*u)/f
    return {x:center.x+a*c+b*s, y:center.y-a*s+b*c}
  }
  return {w,h,unit,az,el,plan,project,ground}
}

export function fit(v, scene, w, h) {
  const cloud=pageCorners(scene.underlay)
  const notes=scene.meta?.marks?.filter(a=>a.type==='surface')||[]
  for(const note of notes)cloud.push(note.points[0])
  for(const item of scene.items) for(const p of item.kind==='wall'&&'cutA'in item?wallCorners(item):vertices(item)){
    if(item.kind==='mesh'||item.kind==='face')cloud.push(p)
    else if(item.kind==='path')cloud.push('z' in p?p:{...p,z:0})
    else cloud.push({...p,z:item.z||0},{...p,z:(item.z||0)+(item.kind==='floor'?-item.h:item.h||0)})
  }
  if(!cloud.length) cloud.push({x:-3.8,y:-3,z:0},{x:3.8,y:3,z:2})
  const range=(source,k)=>{
    let min=Infinity,max=-Infinity;for(const p of source){min=Math.min(p[k],min);max=Math.max(p[k],max)}
    return {center:(min+max)/2,size:max-min}
  }
  Object.assign(v,{dx:0,dy:0,unit:1,center:{x:range(cloud,'x').center,y:range(cloud,'y').center,z:range(cloud,'z').center}})
  const layout=camera(w,h,v)
  const view=cloud.map(p=>layout.project(p.x,p.y,p.z))
  const dx=range(view,'x'),dy=range(view,'y')
  const compact = w<580 || h<450
  v.unit=clamp(Math.min(Math.max(80,w-(compact?62:136))/Math.max(1,dx.size+.25),Math.max(70,h-(compact?118:160))/Math.max(1,dy.size+.25)),.25,370)
  for(const note of notes){
    const [p]=note.points,{x}=layout.project(p.x,p.y,p.z)
    const room=(w-dimensioniMisura(note).width)/2-5
    if(room>0&&x!==dx.center)v.unit=Math.max(.25,Math.min(v.unit,room/Math.abs(x-dx.center)))
  }
  v.dx=(w/2-dx.center)*v.unit
  v.dy=(h/2-dy.center)*v.unit+(compact?5:6)
  v.fit=v.unit
}

export function snap(p, cam, scene, anchor, enabled, ortho, stepSize=.05, axes=null, gridSnap=enabled){
  const pos=cam.ground(p)
  if(enabled){
    let best=12, point=null
    for(const i of scene.items) for(const a of vertices(i)){
      if(!cam.plan&&(i.kind==='path'||i.kind==='face')&&a.z)continue
      const d=dist(cam.project(a.x,a.y),p)
      if(d<best){point={...a,hint:'Vertice'};best=d}
    }
    if(cam.plan && !ortho && scene.underlay && !scene.underlay.hidden){
      const base=scene.underlay,box=pageBox(base)
      for(const end of [base.a,base.b]){
        const x=box.x+end.x*box.scale,y=box.y+end.y*box.scale,d=dist(cam.project(x,y),p)
        if(d<best){point={x,y,hint:'Riferimento PDF'};best=d}
      }
    }
    if(point && !ortho) return {x:point.x,y:point.y,hint:point.hint}
    const near=[]
    for(const s of segments(scene,cam.plan)){
      const a=cam.project(s.a.x,s.a.y),b=cam.project(s.b.x,s.b.y)
      const m={x:(s.a.x+s.b.x)/2,y:(s.a.y+s.b.y)/2}
      const d=dist(cam.project(m.x,m.y),p)
      if(!s.guide&&d<best){point={...m,hint:'Punto medio'};best=d}
      if(near.length<40&&dist(projectWall({a,b},p),p)<10)near.push(s)
    }
    for(let i=0;i<near.length;i++)for(let j=i+1;j<near.length;j++){
      const a=intersection(near[i],near[j])
      if(a&&dist(cam.project(a.x,a.y),p)<9&&!ortho)return {...a,hint:'Intersezione'}
    }
    if(point&&!ortho)return point
    best=8
    for(const l of near){
      const a=projectWall(l,pos),d=dist(cam.project(a.x,a.y),p)
      if(d<best){point={x:a.x,y:a.y,hint:l.guide?'Guida':'Lato'};best=d}
    }
    for(const i of scene.items) if(i.kind==='wall'){
      const a=projectWall(i,pos),d=dist(cam.project(a.x,a.y),p)
      if(d<best){point={x:a.x,y:a.y,hint:'Muro'};best=d}
    }
    if(point&&!ortho)return point
  }
  const round=x=>gridValue(x,gridSnap?stepSize:0)
  if(axes){
    const c=Math.cos(axes.angle),s=Math.sin(axes.angle),base=anchor||axes
    const a=pos.x-base.x,b=pos.y-base.y
    let x=round(c*a+s*b),y=round(-s*a+c*b),hint=''
    if(anchor&&(ortho||(!cam.plan&&enabled&&Math.min(Math.abs(x),Math.abs(y))*cam.unit<7))){
      if(Math.abs(x)>Math.abs(y)){y=0;hint='Asse X'}else{x=0;hint='Asse Y'}
    }
    return {x:base.x+x*c-y*s,y:base.y+x*s+y*c,hint}
  }
  const result={x:round(pos.x),y:round(pos.y)}
  if(anchor){
    const dx=Math.abs(result.x-anchor.x),dy=Math.abs(result.y-anchor.y)
    if(ortho || (!cam.plan && enabled && Math.min(dx,dy)*cam.unit<7)){
      if(dx>dy){result.y=anchor.y;result.hint='Asse X'}
      else{result.x=anchor.x;result.hint='Asse Y'}
    }
  }
  return result
}

function lineAxes(cam,axes){
  const r=axes?.angle||0,c=Math.cos(r),s=Math.sin(r)
  const directions=[
    {name:'X',color:'#b92e31',x:c,y:s,z:0},
    {name:'Y',color:'#047853',x:-s,y:c,z:0},
  ]
  if(!cam.plan)directions.push({name:'Z',color:'#1569bb',x:0,y:0,z:1})
  const origin=cam.project(0,0,0)
  return directions.map(d=>{
    const p=cam.project(d.x,d.y,d.z)
    const dx=p.x-origin.x,dy=p.y-origin.y
    return {...d,dx,dy,pixels:Math.hypot(dx,dy)}
  })
}

// Misura il gesto lungo le proiezioni degli assi. Un punto esatto di un altro
// oggetto prevale sull'inferenza, salvo il vincolo esplicito di asse o ortogonale.
export function lineCursor(p,cam,anchor,opts,axes,lock,target){
  const step=(opts.gridSnap??opts.snap)?(opts.step??.05):0
  const round=n=>gridValue(n,step)
  const z=anchor?.z??0
  const hit=opts.snap&&target?{x:target.x,y:target.y,z:cam.plan?z:target.z??0,hint:target.hint||'Vertice'}:null
  if(hit&&(!anchor||!lock&&!opts.ortho))return hit
  if(anchor){
    const from=cam.project(anchor.x,anchor.y,z),u=p.x-from.x,v=p.y-from.y
    let best=null,miss=Infinity
    for(const dir of lineAxes(cam,axes)){
      if(lock&&dir.name!==lock||dir.pixels<1e-6)continue
      const error=Math.abs(u*dir.dy-v*dir.dx)/dir.pixels
      if(error<miss){best=dir;miss=error}
    }
    // In pianta, con Orto spento, segnala solo un asse già esatto.
    // In 3D resta l'inferenza di profondità lungo gli assi proiettati.
    const inferred=opts.snap&&miss<(cam.plan?1e-8:8)&&Math.hypot(u,v)>4
    if(best&&(lock||opts.ortho||inferred)){
      const {x,y,z:dz,dx,dy,pixels,name}=best
      const distance=hit?(hit.x-anchor.x)*x+(hit.y-anchor.y)*y+(hit.z-z)*dz:round((u*dx+v*dy)/(pixels*pixels))
      return {x:anchor.x+x*distance,y:anchor.y+y*distance,z:z+dz*distance,
        hint:'Asse '+name+(hit?' · '+hit.hint:''),axis:name}
    }
  }
  if(hit)return hit
  const pos=cam.ground(p,z)
  if(!axes)return {x:round(pos.x),y:round(pos.y),z,hint:''}
  const base=anchor||axes,a=pos.x-base.x,b=pos.y-base.y,c=Math.cos(axes.angle),s=Math.sin(axes.angle)
  const x=round(c*a+s*b),y=round(-s*a+c*b)
  return {x:base.x+x*c-y*s,y:base.y+x*s+y*c,z,hint:''}
}

// Allinea in coordinate del modello, anche con assi ruotati e vista obliqua.
// La distanza di attivazione è sempre misurata sullo schermo. L'asse della
// linea ha precedenza: con X bloccato si può variare esclusivamente X.
export function alignLine(p,cam,cursor,draft,scene,axes,reference){
  const anchor=draft.at(-1)
  if(!anchor||!cursor||cursor.hint&&!cursor.axis)return cursor
  const screen=t=>cam.project(t.x,t.y,t.z??0)
  const start=screen(anchor),tip=screen(cursor)
  const dirs=lineAxes(cam,axes).filter(d=>cursor.axis?d.name===cursor.axis:d.name!=='Z')
  let best=null,score=Infinity
  function tryPoint(r,priority){
    if(!r)return
    const ref=screen(r)
    if(ref.x<0||ref.x>cam.w||ref.y<0||ref.y>cam.h||dist(ref,start)<8||dist(ref,tip)<10)return
    for(const dir of dirs){
      if(dir.pixels<1e-6)continue
      const {x,y,z,name}=dir
      const delta=(r.x-cursor.x)*x+(r.y-cursor.y)*y+((r.z??0)-cursor.z)*z
      const next={x:cursor.x+x*delta,y:cursor.y+y*delta,z:cursor.z+z*delta}
      const end=screen(next)
      const miss=cursor.axis?Math.abs(((p.x-end.x)*dir.dx+(p.y-end.y)*dir.dy)/dir.pixels):dist(p,end)
      if(miss>(priority===0?9:6)||dist(start,end)<5||dist(ref,end)<8)continue
      // Evita la guida sovrapposta al tratto in corso.
      if(Math.abs((ref.x-end.x)*(start.y-end.y)-(ref.y-end.y)*(start.x-end.x))/dist(start,end)<5)continue
      const rank=priority*12+miss+dist(ref,end)/Math.max(cam.w,cam.h)
      if(rank>=score)continue
      score=rank
      best={...cursor,...next,align:{ref:r,name},hint:name==='Z'?'Stessa quota':'Allineato · '+name}
    }
  }
  tryPoint(reference,0)
  if(!best)for(let k=draft.length-2;k>=0;k--)tryPoint(draft[k],1)
  // Sulle piante fitte si acquisisce il riferimento passando sul punto.
  if(!best&&scene.items.length<=100){
    let remaining=512
    for(const i of scene.items){
      const points=vertices(i)
      if((remaining-=points.length)<0)break
      for(const v of points){
        if(!cam.plan&&(i.kind==='wall'||i.kind==='solid'))tryPoint({...v,z:(i.z||0)+i.h},2)
        tryPoint(v.z!=null?v:{...v,z:i.z||0},2)
      }
    }
  }
  return best||cursor
}

export function overlays(ctx, cam, {draft, cursor, tool, ruler, selected, dims, scene, reading, guide, visibleH, dragging, sides=6, axes, faceRect, showAxis=true, selectedMark, pathPreview, lock, selection, wallPreview,guideMode,guideOp}){
  const at=(p,z)=>cam.project(p.x,p.y,z??p.z??0)
  const blue='#095bb5',teal='#007c77',orange='#d35b08'
  function line(a,b,col=blue,size=1.6,dash=[]){
    ctx.beginPath();ctx.setLineDash(dash);ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=col;ctx.lineWidth=size;ctx.stroke();ctx.setLineDash([])
  }
  function dot(p,r=4,col=blue){
    ctx.fillStyle=col;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill()
    ctx.lineWidth=1.5;ctx.strokeStyle='white';ctx.stroke()
  }
  // Limita il tratteggio alla finestra visibile anche con molte copie a zoom alto.
  function drawGuide(points,col,active=false){
    // Proietta in 3D prima di prolungare la retta nella finestra.
    const a=at(points[0]),b=at(points[1]),len=dist(a,b)
    if(len<1e-8){dot(a,active?5:3,col);return}
    const dx=(b.x-a.x)/len,dy=(b.y-a.y)/len
    const center=(cam.w/2-a.x)*dx+(cam.h/2-a.y)*dy,span=Math.hypot(cam.w,cam.h)/2+4
    const pos=t=>({x:a.x+dx*t,y:a.y+dy*t})
    const foot=pos(center)
    if(Math.hypot(foot.x-cam.w/2,foot.y-cam.h/2)>span)return
    const first=pos(center-span),last=pos(center+span)
    line(first,last,'#ffffffb0',active?4:3,[8,5])
    line(first,last,col,active?2.5:1.6,[8,5])
  }
  function label(p,text,bg=blue,fg='white'){
    ctx.font='600 12px Inter, Arial'
    const w=ctx.measureText(text).width+14,h=23
    const x=clamp(p.x-w/2,4,cam.w-w-4),y=clamp(p.y-h/2,3,cam.h-h-3)
    ctx.fillStyle=bg;ctx.beginPath();ctx.roundRect(x,y,w,h,5);ctx.fill()
    ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x+w/2,y+h/2+.5)
  }
  function dimension(a,b,offset,col,text,ends=false){
    const l=dist(a,b)
    if(l<1)return
    const dx=-(b.y-a.y)/l,dy=(b.x-a.x)/l
    const move=(p,d)=>({x:p.x+d*dx,y:p.y+d*dy})
    const first=move(a,offset),last=move(b,offset)
    line(first,last,col,1)
    for(const p of [a,b])line(move(p,offset+5),move(p,offset-6),col,1.3)
    const center={x:(first.x+last.x)/2,y:(first.y+last.y)/2}
    if(ends){
      for(const p of [a,b])dot(p,4,col)
      ctx.font='600 12px Inter, Arial'
      if(Math.abs(a.x-b.x)<ctx.measureText(text).width+26&&Math.abs(a.y-b.y)<36){
        const top=Math.min(a.y,b.y)
        center.y=top>=36?top-20:Math.max(a.y,b.y)+20
      }
    }
    label(center,text,col)
  }
  ctx.save()
  function trace(points,col,closed=false){
    ctx.beginPath()
    for(const [i,p] of points.entries()){const u=at(p);if(!i)ctx.moveTo(u.x,u.y);else ctx.lineTo(u.x,u.y)}
    if(closed){ctx.closePath();ctx.fillStyle='#0073e026';ctx.fill()}
    ctx.strokeStyle=col;ctx.lineWidth=2;ctx.stroke()
  }
  for(const a of scene.meta?.marks||[]){
    const [u,v,w]=a.points
    const col=a.id===selectedMark?orange:teal
    if(a.type==='guide'){
      const active=a.id===selectedMark
      const points=guideEnds(a)
      drawGuide(points,col,active)
      if(active)for(const pt of points)dot(at(pt),4,col)
    }else if(a.type==='dim'){
      const p=at(u),q=at(v),n=dist(p,q)||1,off=a.offset
      for(const h of [p,q])line(h,{x:h.x-off*(q.y-p.y)/n,y:h.y+off*(q.x-p.x)/n},col,1)
      dimension(p,q,off,col,lengthText(dist(u,v)))
    }else if(a.type==='angle'){
      line(at(u),at(v),col);line(at(v),at(w),col)
      label(at(v),fmt(angleAt(u,v,w))+'°',col)
    }
  }
  if(guideOp?.source&&!cam.plan&&guideAxis(guideOp)==='Z'){
    // Durante il trascinamento allinea la verticale al punto di presa.
    // Con il comando da pulsante usa il punto più vicino al centro vista.
    const points=guideEnds(guideOp.source)
    const a=at(points[0]),b=at(points[1]),dx=b.x-a.x,dy=b.y-a.y
    const grip=guideOp.origin||{x:cam.w/2,y:cam.h/2}
    const t=((grip.x-a.x)*dx+(grip.y-a.y)*dy)/(dx*dx+dy*dy||1)
    const base={x:a.x+t*dx,y:a.y+t*dy},axis='#1569bb'
    const next=guideOp.preview&&scene.meta?.marks.find(g=>g.type==='guide'&&g.id===guideOp.preview)
    if(next&&guideOp.mode==='move')drawGuide(points,'#667f94')
    line({x:base.x,y:0},{x:base.x,y:cam.h},axis,1.3,[7,5])
    dot(base,4,axis)
    if(next){
      const tip={x:base.x,y:base.y+at(guideEnds(next)[0]).y-a.y}
      line(base,tip,axis,2.4,[7,3])
      dot(tip,5,orange)
    }
    label({x:base.x+19,y:base.y},'Z',axis)
  }
  for(const i of scene.items)if(i.kind==='path'){
    const active=i.id===selected||selection?.has(i.id),col=active?orange:i.color
    trace(i.points,col)
    // Una linea verticale vista dall'alto proietta un solo punto.
    if(cam.plan)for(let k=1;k<i.points.length;k++){
      if(dist(i.points[k-1],i.points[k])<1e-8)dot(at(i.points[k]),active?5:3,col)
    }
  }
  if(faceRect){trace(faceRect,blue,true);dot(at(faceRect[0]),4,orange)}
  if(pathPreview)for(const path of pathPreview)trace(path,blue)
  if(showAxis){
    const len=cam.w>480?26:18,base={x:cam.w>480?52:40,y:cam.h-96}
    const dirs=lineAxes(cam,axes)
    const anchor=tool==='line'||tool==='tape'?draft.at(-1):null
    if(anchor||axes){
      const o=at(anchor||axes),span=Math.hypot(cam.w,cam.h)+Math.hypot(o.x,o.y)
      const tip=cursor&&at(cursor),letters=[]
      for(const {dx,dy,pixels,color,name} of dirs){
        if(pixels<1e-6)continue
        const along=d=>({x:o.x+d*dx/pixels,y:o.y+d*dy/pixels})
        const active=anchor&&name===(lock||cursor?.axis)
        line(along(-span),along(span),color,active?2:1.1,active?[10,4]:[6,6])
        if(anchor){
          // Anche se due assi proiettati coincidono, le lettere restano distinte.
          const sign=tip&&((tip.x-o.x)*dx+(tip.y-o.y)*dy>0)?-1:1
          const p=[72,98,46,-72,-98,-46].map(d=>along(sign*d)).find(v=>
            v.x>=12&&v.x<=cam.w-12&&v.y>=12&&v.y<=cam.h-12&&letters.every(l=>dist(v,l)>22))
          if(!p)continue
          letters.push(p)
          dot(p,10,color)
          ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 11px Inter,Arial';ctx.fillStyle='white'
          ctx.fillText(name,p.x,p.y+.5)
        }
      }
    }
    ctx.beginPath();ctx.arc(base.x,base.y,len+15,0,Math.PI*2);ctx.fillStyle='#ffffffcf';ctx.fill()
    for(const dir of dirs){
      const dx=dir.dx/cam.unit,dy=dir.dy/cam.unit
      line(base,{x:base.x+len*dx,y:base.y+len*dy},dir.color,2)
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 11px Inter,Arial';ctx.fillStyle=dir.color
      ctx.fillText(dir.name,base.x+(len+8)*dx,base.y+(len+8)*dy)
    }
    dot(base,3,'#33465a')
  }
  if(cursor&&draft.length){
    const a=draft[0],b=draft[1]
    if(tool==='tape'&&distance3(a,cursor)>.00001){
      let points
      try{points=guidePoints(a,cursor,guideMode==='across')}
      catch{ /* Il cursore può trovarsi oltre il limite di disegno. */ }
      if(points)drawGuide(points,teal)
    }
    if(tool==='circle'||tool==='poly')trace(circle(a,cursor,tool==='poly'?sides:48),blue,true)
    if(tool==='rotated'&&b)trace(rectify(a,b,cursor),blue,true)
    if(tool==='arc'&&b){try{trace(arc(a,b,cursor),blue)}catch{/* la terza coordinata è ancora allineata */}}
    if(tool==='angle'&&b)label(at(b),fmt(angleAt(a,b,cursor))+'°',teal)
  }
  const item=scene.items.find(i=>i.id===selected)
  if(item && !draft.length && !dragging){
    const pts=vertices(item)
    if(pts.length<100)for(const p of pts)dot(at(p,item.kind==='wall'?item.z||0:p.z))
    if((item.kind==='path'||item.kind==='face'&&!cam.plan)&&pts.length<=9)for(let k=1;k<pts.length+Number(item.kind==='face');k++){
      const a=pts[k-1],b=pts[k%pts.length]
      dimension(at(a),at(b),-18,blue,lengthText(distance3(a,b)))
    }
    if(item.kind==='wall') dimension(at(item.a,item.z||0),at(item.b,item.z||0),-24,blue,lengthText(dist(item.a,item.b)))
    if(!cam.plan&&item.kind!=='floor'&&item.h&&visibleH===item.h){
      const p=pts[0]
      dimension(at(p,item.z||0),at(p,(item.z||0)+item.h),-18,blue,lengthText(item.h))
      dot(at(p,(item.z||0)+item.h),5,orange)
    }
  }
  if(dims && !draft.length && !item && !ruler && cam.w>280){
    const f=scene.items.find(i=>i.kind==='floor')
    if(f && f.points.length===4 && cam.plan){
      const [,b,c,d]=f.points
      dimension(at(d),at(c),24,'#34516d',lengthText(dist(d,c)))
      dimension(at(b),at(c),-24,'#34516d',lengthText(dist(b,c)))
    }
  }
  if(ruler){
    dimension(at(ruler[0]),at(ruler[1]),0,teal,lengthText(distance3(...ruler)),true)
  }
  for(const a of scene.meta?.marks||[])if(a.type==='surface'){
    disegnaMisura(ctx,cam,a,false,a.id===selectedMark)
  }
  function wallGuide(p){
    if(!p?.raised||cam.plan)return
    const from=at(p.raised),to=at(p)
    line(from,to,'#ffffffdd',4)
    line(from,to,teal,2,[5,4])
    dot(from,6,teal)
  }
  if(tool==='wall')wallGuide(draft[0])
  if(wallPreview){
    const {a,b,t,start}=wallPreview
    const size=t/(2*dist(a,b)),x=(a.y-b.y)*size,y=(b.x-a.x)*size
    const corner=(p,s)=>({x:p.x+x*s,y:p.y+y*s})
    trace([corner(a,1),corner(b,1),corner(b,-1),corner(a,-1)],'#0878bb',true)
    if(start)dot(at(start),5,teal)
  }
  for(let i=1;i<draft.length;i++)line(at(draft[i-1]),at(draft[i]),blue,2.4)
  for(const p of draft)dot(at(p),5)
  if(cursor&&!dragging){
    const p=at(cursor)
    if(tool==='line'&&cursor.align){
      const {ref,name}=cursor.align,from=at(ref),color='#8425b9'
      const via=cam.plan||name==='Z'?from:at(ref,cursor.z)
      for(const [a,b] of [[from,via],[via,p]])if(dist(a,b)>1){
        line(a,b,'#ffffffdd',4)
        line(a,b,color,2,[7,4])
      }
      dot(from,5,color)
    }
    if(draft.length){
      const a=draft.at(-1),b=at(a)
      if(tool==='room'||tool==='rect'){
        const s=cam.project(cursor.x,a.y),t=cam.project(a.x,cursor.y)
        ctx.beginPath();ctx.moveTo(b.x,b.y);for(const q of [s,p,t,b])ctx.lineTo(q.x,q.y)
        ctx.fillStyle='#0073e026';ctx.fill();ctx.strokeStyle=blue;ctx.lineWidth=2;ctx.stroke()
        dimension(b,s,-17,blue,lengthText(Math.abs(cursor.x-a.x)))
        dimension(s,p,-17,blue,lengthText(Math.abs(cursor.y-a.y)))
      }else{
        const color=(tool==='line'||tool==='tape')&&cursor.axis?lineAxes(cam,axes).find(d=>d.name===cursor.axis)?.color||blue:blue
        line(b,p,color,2,[7,4])
        if(wallPreview&&dist(b,p)>32){
          const l=dist(b,p),x=(p.x-b.x)/l,y=(p.y-b.y)/l
          const tip={x:b.x+(p.x-b.x)*.58,y:b.y+(p.y-b.y)*.58}
          for(const s of [-1,1])line(tip,{x:tip.x-9*x+s*5*y,y:tip.y-9*y-s*5*x},blue,2.5)
        }
        if(draft.length>1&&tool==='solid')line(at(draft[0]),p,blue,1,[3,5])
        const note=tool==='line'&&cursor.hint?cursor.hint+' · ':''
        dimension(b,p,-18,color,note+lengthText(distance3(a,cursor)))
      }
    }
    if(tool==='wall')wallGuide(cursor)
    const tip=cursor.raised?at(cursor.raised):p
    dot(p,5,cursor.align?'#8425b9':cursor.raised?teal:cursor.hint?orange:blue)
    if(cursor.hint&&(tool!=='line'||!draft.length))label({x:tip.x,y:tip.y+24},cursor.hint,'#fff3df','#8b4108')
  }
  if(guide?.origin){
    const {x,y,origin}=guide
    const move=(d,r=0)=>({x:origin.x+x*d-y*r,y:origin.y+y*d+x*r})
    for(const [color,width] of [['white',5],[orange,2]]){
      line(move(-20),move(20),color,width)
      for(const d of [-1,1])for(const r of [-5,5])line(move(d*20),move(d*13,r),color,width)
    }
  }
  if(guide?.snap){
    const p=at(guide.snap)
    if(guide.loop){
      const poly=guide.loop.map(v=>at(v))
      for(let j=0;j<poly.length;j++){
        const a=poly[j],b=poly[(j+1)%poly.length]
        line(a,b,'#ffffffcd',4)
        line(a,b,teal,2.3)
      }
      if(guide.grip){
        line(guide.grip,p,'#ffffffdd',4,[8,5])
        line(guide.grip,p,teal,2.2,[8,5])
        dot(guide.grip,5,teal)
      }
    }
    if(guide.origin)line(guide.origin,p,teal,1.8,[5,4])
    dot(p,6,teal)
  }
  if(reading)label({x:cam.w/2,y:cam.h-(guide?94:64)},reading,guide?.snap?teal:blue)
  ctx.restore()
}

function* segments(scene,plan){
 for(const i of scene.items){
   if(i.kind==='mesh')continue
   const pts=vertices(i)
   const n=pts.length-Number(i.kind==='wall'||i.kind==='path')
   for(let j=0;j<n;j++){
     const a=pts[j],b=pts[(j+1)%pts.length]
     if((i.kind==='path'||i.kind==='face')&&(!plan&&(a.z||b.z)||!dist(a,b)))continue
     yield {a,b}
   }
 }
 for(const mark of scene.meta?.marks||[])if(mark.type==='guide'){
   // Lo snap sul piano non deve creare una copia a terra della guida
   // in quota. In 3D è guideTarget a valutare il punto nello spazio.
   const [a,b]=guideEnds(mark),d=dist(a,b)
   if(d<1e-8||!plan&&(a.z||b.z))continue
   const p=t=>({x:a.x+(b.x-a.x)*t/d,y:a.y+(b.y-a.y)*t/d})
   yield {a:p(-12000),b:p(12000),guide:true}
 }
}
function intersection(l,k){
 const u=l.b.x-l.a.x,v=l.b.y-l.a.y,x=k.b.x-k.a.x,y=k.b.y-k.a.y
 const a=k.a.x-l.a.x,b=k.a.y-l.a.y,D=u*y-v*x
 if(Math.abs(D)<1e-8)return
 const t=(a*y-b*x)/D,r=(a*v-b*u)/D
 if(t>=0&&t<=1&&r>=0&&r<=1)return {x:l.a.x+t*u,y:l.a.y+t*v}
}
export function linePick(cam,scene,p){
 let best=8,key=null
 for(const item of scene.items)if(item.kind==='path'||item.kind==='face'){
   const ps=item.points.map(a=>cam.project(a.x,a.y,a.z))
   if(item.kind==='face'){
     if(area(ps)>1e-6)continue
     ps.push(ps[0])
   }
   for(let i=1;i<ps.length;i++){
     const a=projectWall({a:ps[i-1],b:ps[i]},p),d=dist(a,p)
     if(d<best){key=item.id;best=d}
   }
 }
 return key
}
// Selezione a finestra verso destra, a intersezione verso sinistra.
// Usiamo le stesse facce della vista, inclusi giunti, sezioni e quota di taglio.
export function boxKeys(scene,cam,a,b,opts={}){
  const enclosed=a.x<=b.x
  const x0=Math.min(a.x,b.x),x1=Math.max(a.x,b.x),y0=Math.min(a.y,b.y),y1=Math.max(a.y,b.y)
  const inside=p=>p.x>=x0&&p.x<=x1&&p.y>=y0&&p.y<=y1
  const project=p=>cam.project(p.x,p.y,p.z)
  function intersects(points,closed){
    if(points.some(inside))return true
    let interior=false
    for(let i=closed?0:1;i<points.length;i++){
      const p=points[i?i-1:points.length-1],q=points[i]
      // Test del primo angolo anche se il riquadro è interamente su una faccia.
      const dy=q.y-p.y,dx=q.x-p.x
      if(closed&&(p.y>y0)!==(q.y>y0)&&x0<p.x+(y0-p.y)*dx/dy)interior=!interior
      if(Math.max(p.x,q.x)<x0||Math.min(p.x,q.x)>x1||Math.max(p.y,q.y)<y0||Math.min(p.y,q.y)>y1)continue
      // Assi separatori del segmento e del riquadro. Restano da testare
      // i quattro vertici rispetto alla retta che contiene il segmento.
      const u=dx*(y0-p.y)-dy*(x0-p.x),v=dx*(y1-y0),w=-dy*(x1-x0)
      if(Math.min(u,u+v,u+w,u+v+w)<=0&&Math.max(u,u+v,u+w,u+v+w)>=0)return true
    }
    return interior
  }
  const openings=new Map(),result=new Map()
  for(const item of scene.items){
    for(const o of item.openings||[])openings.set(o.id,item.id)
    if(item.kind==='path'){
      const points=item.points.map(project)
      result.set(item.id,enclosed?points.every(inside):intersects(points,false))
    }
  }
  const {faces,floors,symbols}=geometry(cam,scene,opts)
  // Un vano a tutta larghezza in pianta può essere l'unica parte visibile.
  const openingsInPlan=symbols.map(({o,i,j,pt})=>({id:o.id,v:[pt(i,-1),pt(j,-1),pt(j,1),pt(i,1)]}))
  for(const face of [...faces,...floors,...openingsInPlan]){
    const id=openings.get(face.id)||face.id
    if(result.get(id)===!enclosed)continue
    const points=face.v.map(project)
    result.set(id,enclosed?points.every(inside):intersects(points,true))
  }
  return scene.items.filter(i=>result.get(i.id)).map(i=>i.id)
}

export function wallPoint(cam,wall,p,step=0){
 const {a,b,t}=wall,L=dist(a,b),u=(b.x-a.x)/L,v=(b.y-a.y)/L
 const sign=Math.sign(u*Math.cos(cam.az)-v*Math.sin(cam.az))||1
 const origin={x:a.x-sign*v*t/2,y:a.y+sign*u*t/2}
 const base=wall.z||0
 const A=cam.project(origin.x,origin.y,base),B=cam.project(origin.x+u,origin.y+v,base)
 if(Math.abs(B.x-A.x)<.01||cam.plan)throw Error('Ruota la vista per vedere la parete di fronte.')
 const raw=(p.x-A.x)/(B.x-A.x)
 const {start,end}=openingRange(wall)
 const at=clamp(gridValue(raw,step),start,end)
 const z=clamp(gridValue((A.y+raw*(B.y-A.y)-p.y)/Math.cos(cam.el)/cam.unit,step),0,wall.h)
 const pos=(d,h)=>({x:origin.x+d*u,y:origin.y+d*v,z:base+h})
 return {at,z,pos}
}
