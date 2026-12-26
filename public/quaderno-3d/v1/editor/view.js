import {dist, projectWall} from './geometry.js'

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const fmt = n => n.toLocaleString('it-IT', {minimumFractionDigits:2, maximumFractionDigits:3})
export const clean = n => Math.round(n * 1e5) / 1e5
export const vertices = item => item.kind === 'wall' ? [item.a, item.b] : item.points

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
  const cloud=[]
  for(const item of scene.items) for(const p of vertices(item)){
    cloud.push({...p,z:0},{...p,z:item.kind==='floor'?-item.h:item.h})
  }
  if(!cloud.length) cloud.push({x:-3.8,y:-3,z:0},{x:3.8,y:3,z:2})
  const range=(source,k)=>{
    const a=source.map(p=>p[k]), min=Math.min(...a),max=Math.max(...a)
    return {center:(min+max)/2,size:max-min}
  }
  Object.assign(v,{dx:0,dy:0,unit:1,center:{x:range(cloud,'x').center,y:range(cloud,'y').center,z:range(cloud,'z').center}})
  const layout=camera(w,h,v)
  const view=cloud.map(p=>layout.project(p.x,p.y,p.z))
  const dx=range(view,'x'),dy=range(view,'y')
  const compact = w<580 || h<450
  v.unit=clamp(Math.min(Math.max(80,w-(compact?62:136))/Math.max(1,dx.size+.25),Math.max(70,h-(compact?118:160))/Math.max(1,dy.size+.25)),.25,370)
  v.dx=(w/2-dx.center)*v.unit
  v.dy=(h/2-dy.center)*v.unit+(compact?5:6)
  v.fit=v.unit
}

export function snap(p, cam, scene, anchor, enabled, ortho){
  const pos=cam.ground(p)
  if(enabled){
    let best=12, point=null
    for(const i of scene.items) for(const a of vertices(i)){
      const d=dist(cam.project(a.x,a.y),p)
      if(d<best){point={...a,hint:'Vertice'};best=d}
    }
    if(point) return point
    best=8
    for(const i of scene.items) if(i.kind==='wall'){
      const a=projectWall(i,pos),d=dist(cam.project(a.x,a.y),p)
      if(d<best){point={x:a.x,y:a.y,hint:'Muro'};best=d}
    }
    if(point&&!ortho)return point
  }
  const step = enabled ? .05 : .001
  const round = x=>clean(Math.round(x/step)*step)
  const result={x:round(pos.x),y:round(pos.y)}
  if(anchor){
    const dx=Math.abs(result.x-anchor.x),dy=Math.abs(result.y-anchor.y)
    if(ortho || (enabled && Math.min(dx,dy)*cam.unit<7)){
      if(dx>dy){result.y=anchor.y;result.hint='Asse X'}
      else{result.x=anchor.x;result.hint='Asse Y'}
    }
  }
  return result
}

export function overlays(ctx, cam, {draft, cursor, tool, ruler, selected, dims, scene, reading, visibleH, dragging}){
  const at=(p,z)=>cam.project(p.x,p.y,z)
  const blue='#095bb5',teal='#007c77',orange='#d35b08'
  function line(a,b,col=blue,size=1.6,dash=[]){
    ctx.beginPath();ctx.setLineDash(dash);ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=col;ctx.lineWidth=size;ctx.stroke();ctx.setLineDash([])
  }
  function dot(p,r=4,col=blue){
    ctx.fillStyle=col;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill()
    ctx.lineWidth=1.5;ctx.strokeStyle='white';ctx.stroke()
  }
  function label(p,text,bg=blue,fg='white'){
    ctx.font='600 12px Inter, Arial'
    const w=ctx.measureText(text).width+14,h=23
    const x=clamp(p.x-w/2,4,cam.w-w-4),y=clamp(p.y-h/2,3,cam.h-h-3)
    ctx.fillStyle=bg;ctx.beginPath();ctx.roundRect(x,y,w,h,5);ctx.fill()
    ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x+w/2,y+h/2+.5)
  }
  function dimension(a,b,offset,col,text){
    const l=dist(a,b)
    if(l<1)return
    const dx=-(b.y-a.y)/l,dy=(b.x-a.x)/l
    const move=(p,d)=>({x:p.x+d*dx,y:p.y+d*dy})
    const first=move(a,offset),last=move(b,offset)
    line(first,last,col,1)
    for(const p of [a,b])line(move(p,offset+5),move(p,offset-6),col,1.3)
    label({x:(first.x+last.x)/2,y:(first.y+last.y)/2},text,col)
  }
  ctx.save()
  const item=scene.items.find(i=>i.id===selected)
  if(item && !draft.length && !dragging){
    const pts=vertices(item)
    for(const p of pts)dot(at(p))
    if(item.kind==='wall') dimension(at(item.a),at(item.b),-24,blue,fmt(dist(item.a,item.b))+' m')
    if(!cam.plan&&item.kind!=='floor'&&visibleH===item.h){
      const p=pts[0]
      dimension(at(p),at(p,item.h),-18,blue,fmt(item.h)+' m')
      dot(at(p,item.h),5,orange)
    }
  }
  if(dims && !draft.length && !item && !ruler && cam.w>280){
    const f=scene.items.find(i=>i.kind==='floor')
    if(f && f.points.length===4 && cam.plan){
      const [,b,c,d]=f.points
      dimension(at(d),at(c),24,'#34516d',fmt(dist(d,c))+' m')
      dimension(at(b),at(c),-24,'#34516d',fmt(dist(b,c))+' m')
    }
  }
  if(ruler){
    dimension(at(ruler[0]),at(ruler[1]),0,teal,fmt(dist(...ruler))+' m')
    ruler.forEach(p=>dot(at(p),4,teal))
  }
  for(let i=1;i<draft.length;i++)line(at(draft[i-1]),at(draft[i]),blue,2.4)
  for(const p of draft)dot(at(p),5)
  if(cursor&&!dragging){
    const p=at(cursor)
    if(draft.length){
      const a=draft.at(-1),b=at(a)
      if(tool==='room'){
        const s=cam.project(cursor.x,a.y),t=cam.project(a.x,cursor.y)
        ctx.beginPath();ctx.moveTo(b.x,b.y);for(const q of [s,p,t,b])ctx.lineTo(q.x,q.y)
        ctx.fillStyle='#0073e026';ctx.fill();ctx.strokeStyle=blue;ctx.lineWidth=2;ctx.stroke()
        dimension(b,s,-17,blue,fmt(Math.abs(cursor.x-a.x))+' m')
        dimension(s,p,-17,blue,fmt(Math.abs(cursor.y-a.y))+' m')
      }else{
        line(b,p,blue,2,[7,4])
        if(draft.length>1)line(at(draft[0]),p,blue,1,[3,5])
        dimension(b,p,-18,blue,fmt(dist(a,cursor))+' m')
      }
    }
    dot(p,5,cursor.hint?orange:blue)
    if(cursor.hint)label({x:p.x,y:p.y+24},cursor.hint,'#fff3df','#8b4108')
  }
  if(reading)label({x:cam.w/2,y:cam.h-64},reading)
  ctx.restore()
}
