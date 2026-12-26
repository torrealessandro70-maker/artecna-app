// Orthographic solid modelling on Canvas 2D. Geometry is in metres, picking in CSS pixels.
const EPS = 1e-7
const point = (x, y, z = 0, edge = true) => ({x, y, z, edge})
const bound = (x, a, b) => Math.min(b, Math.max(a, x))
const dot = (a, b) => a.x*b.x + a.y*b.y
const eye = c => ({x: Math.sin(c.az), y: Math.cos(c.az)})
const cross = (a, b) => a.x*b.y - a.y*b.x
const sub = (a, b) => ({x: a.x - b.x, y: a.y - b.y})
const norm = v => Math.hypot(v.x, v.y)
const vector = (a,b) => {const v = sub(b,a), s = norm(v) || 1; return {x:v.x/s,y:v.y/s}}
const normal = v => ({x:-v.y,y:v.x})
const P = (c, a) => c.project(a.x, a.y, a.z || 0)
const key = p => Math.round(p.x*1e4)+':'+Math.round(p.y*1e4)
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
    const pts=item.kind==='wall'?[item.a,item.b]:item.points||[]
    if(item.kind==='wall')ends.push(item.a,item.b)
    for(const p of pts){x=Math.min(x,p.x);y=Math.min(y,p.y);X=Math.max(X,p.x);Y=Math.max(Y,p.y)}
  }
  return {x:(x+X)/2,y:(y+Y)/2,ends}
}
function height(w,c,opts,center) {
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

// Vertical partition planes split intersecting faces in model space. Generated
// edges remain unstroked. Horizontal fragments at a leaf are ordered by height.
function side(p,n,d) {
  const t = dot(p,n)-d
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
      const t=(d-dot(n,p))/dot(n,sub(q,p))
      const v=point(p.x+(q.x-p.x)*t,p.y+(q.y-p.y)*t,p.z+(q.z-p.z)*t)
      f.push({...v,edge:z>0&&p.edge}); b.push({...v,edge:z<0&&p.edge})
    }
  }
  front.push({...face,v:f});back.push({...face,v:b})
}
function painter(faces,paint) {
  let budget=18000
  function walk(list,depth) {
    if(list.length<2){if(list.length)paint(list[0]);return}
    const planes=list.filter(f=>f.n)
    if(!planes.length || depth>70 || budget<0){
      list.sort((a,b)=>a.v[0].z-b.v[0].z).forEach(paint);return
    }
    let cut=planes[0],best=Infinity
    // Prefer a balanced partition with few cuts. Limit work on large models.
    for(let i=0;i<planes.length;i+=Math.ceil(planes.length/6)) {
      const s=planes[i]
      let bias=0, cuts=0
      for(const f of list){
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
  const o=c.project(0,0),a=sub(c.project(1,0),o),b=sub(c.project(0,1),o)
  ctx.transform(a.x,a.y,b.x,b.y,o.x,o.y)
  const xs=face.v.map(p=>p.x),ys=face.v.map(p=>p.y)
  const lo=Math.min(...xs),hi=Math.max(...xs),low=Math.min(...ys),high=Math.max(...ys)
  if(face.fill.toLowerCase()==='#c9c8c3') {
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
  if(opening.kind==='door') {
    rect(0,0,W,H,'#704f39')
    rect(.009,.009,W-.018,H,'#b38962')
    rect(m,m,W-2*m,H,'#59422e')
    const wood=grad(W,H)
    wood.addColorStop(0,'#b7885b');wood.addColorStop(.58,'#d7ad84');wood.addColorStop(1,'#a47955')
    rect(m+.012,m+.012,W-2*m-.024,H-m-.028,wood)
    for(let i=0;i<18;i++)rect(m+.016+(W-2*m-.035)*i/18,m+.02,.003,H-m-.04,'#422a1d1b')
    for(let i=1;i<=3;i++)rect(m+.012,(H-m)*i/4+m,W-2*m-.024,.009,'#78533475')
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
  }
}

function wallJoins(walls) {
  const links=new Map()
  for(const w of walls) {
    for(const [a,b] of [[w.a,w.b],[w.b,w.a]]) {
      const k=key(a)
      if(!links.has(k))links.set(k,[])
      links.get(k).push({w,v:vector(a,b)})
    }
  }
  // Mitre joints only at a shared endpoint. T joints keep their square cut.
  return (wall,at,dir,u,n,max)=>{
    const pair=links.get(key(at))
    if(pair.length!==2)return 0
    const adj=pair.find(x=>x.w!==wall)
    if(!adj)return 0
    const c=dot(n,adj.v)
    if(Math.abs(c)<.05)return 0
    const offset=(dir*adj.w.t + dot(adj.v,u)*wall.t)/c/2
    return Math.abs(offset)<Math.min(2*wall.t,max-.0001)?offset:0
  }
}

function geometry(c,scene,opts) {
  const view=eye(c),faces=[],floors=[],shadows=[],symbols=[]
  const center=bounds(scene.items)
  const walls=scene.items.filter(i=>i.kind==='wall'),join=wallJoins(walls)
  let group=faces
  function top(v,id,fill,detail) {
    if(v.length>=3)group.push({v,id,fill,detail})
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
    const light=bound(.91-.093*n.x+.07*n.y,.76,1.03)*darken
    const low=c.project(a.x,a.y,base),e=normal(vector(low,c.project(b.x,b.y,base)))
    const dz=dot(sub(c.project(a.x,a.y,top),low),e)
    const high={x:low.x+dz*e.x,y:low.y+dz*e.y}
    group.push({v,n,d:dot(n,a),id,fill:tint(color,light),detail,
      shade:{low,high,color,light}})
  }
  for(const item of scene.items) {
    const floor=item.kind==='floor'
    if(!floor&&item.kind!=='solid')continue
    const {points:ps,id}=item
    if(!Array.isArray(ps)||ps.length<3)continue
    const col=item.color||(floor?'#dfc39f':'#a7c3d6')
    group=floor?floors:faces
    const z0=floor?-item.h:0,z1=floor?0:item.h
    const sign=Math.sign(ps.reduce((s,p,i)=>s+cross(p,ps[(i+1)%ps.length]),0))
    if(!sign)continue
    for(let i=0;i<ps.length;i++){
      const a=ps[i],b=ps[(i+1)%ps.length]
      if(sign*cross(sub(b,a),view)<0)vertical(a,b,z0,z1,id,col)
    }
    const vertices=ps.map(p=>point(p.x,p.y,z1))
    top(vertices,id,floor?col:tint(col,.85,38),floor?'plank':null)
    if(!floor)shadows.push({v:ps,h:z1})
  }
  group=faces
  for(const w of walls) {
    const {a,b,id}=w,L=norm(sub(b,a))
    if(!(L>EPS))continue
    const u=vector(a,b),n=normal(u),H=height(w,c,opts,center),T=w.t/2
    const front=dot(n,view)>=0?1:-1, end=dot(u,view)>0?1:-1
    const col=w.color||'#efede4',cap=c.plan?tint(col,.64,26):tint(col,.56,112)
    const cuts=[...(w.openings||[])].sort((a,b)=>a.at-b.at)
    const first=cuts[0],last=cuts[cuts.length-1]
    const x0=join(w,a,1,u,n,first?first.at-first.w/2:L/2)
    const x1=join(w,b,-1,u,n,last?L-last.at-last.w/2:L/2)
    function pt(x,s,z=0,edge=true){
      const offset=x===0?x0:x===L?x1:0
      return point(a.x+(x+s*offset)*u.x+s*T*n.x,a.y+(x+s*offset)*u.y+s*T*n.y,z,edge)
    }
    shadows.push({v:[pt(0,-1),pt(L,-1),pt(L,1),pt(0,1)],h:H})
    function lid(i,j) {
      if(j-i>EPS)top([pt(i,-1,H),pt(j,-1,H),pt(j,1,H),pt(i,1,H)],id,cap)
    }
    function panel(i,j,z0,z1,left=true,right=true) {
      if(j-i>EPS)vertical(pt(i,front),pt(j,front),z0,z1,id,col,[true,right,true,left],null,0,H)
    }
    for(const x of [0,L]){
      const A=pt(x,-1),B=pt(x,1)
      if(cross(sub(B,A),view)*(x===0?1:-1)>0)vertical(A,B,0,H,id,col)
    }
    let from=0,lastTop=0
    for(const o of cuts) {
      const i=bound(o.at-o.w/2,0,L),j=bound(o.at+o.w/2,0,L)
      const low=o.sill||0,high=low+o.h
      if(j<=i || (!c.plan&&low>=H))continue
      panel(from,i,0,H,from===0,false)
      if(c.plan || high>=H-EPS){lid(lastTop,i);lastTop=j}
      if(c.plan) {
        const s=dot(n,sub(center,a))>=0?1:-1
        symbols.push({o,i,j,base:pt(i,0),u,n,s,T,pt})
      } else {
        panel(i,j,0,low,false,false)
        panel(i,j,high,H,false,false)
        const x=end>0?i:j
        vertical(pt(x,1),pt(x,-1),low,Math.min(high,H),id,col,undefined,null,0,H,.88)
        if(low>0) {
          const ext=1+.04/T
          top([pt(i,-ext,low),pt(j,-ext,low),pt(j,ext,low),pt(i,ext,low)],o.id,'#f8f6ee')
          vertical(pt(i,front*ext),pt(j,front*ext),Math.max(0,low-.03),low,o.id,'#deded8')
        } else {
          top([pt(i,-1),pt(j,-1),pt(j,1),pt(i,1)],o.id,'#dfcdb5')
        }
        if(high<=H+EPS) {
          if(o.kind==='door') {
            const left=Math.max(.001,i-.048),right=Math.min(L-.001,j+.048)
            const f=front*(1+.013/T), head=Math.min(high+.048,H)
            const trim=(start,finish,z,h) => {
              if(finish>start)vertical(pt(start,f),pt(finish,f),z,h,o.id,'#c79870',undefined,null,0,H)
            }
            trim(left,i,0,high);trim(j,right,0,high);trim(left,right,high,head)
          }
          const A=pt(i,0,high),B=pt(j,0,high)
          vertical(A,B,low,high,o.id,'#f4f3ef',undefined,{A,B,o})
        }
      }
      from=j
    }
    panel(from,L,0,H,from===0,true); lid(lastTop,L)
  }
  return {faces,floors,shadows,symbols}
}

function shade(ctx,c,polys) {
  if(c.plan)return
  ctx.save()
  ctx.lineJoin='round'
  for(const {v,h} of polys) {
    const width=bound(h*c.unit*.034,1.5,20)
    const shadow=v.map(p=>c.project(p.x+.04*h,p.y+.032*h,0))
    path(ctx,shadow)
    ctx.fillStyle='rgba(29,48,66,0.12)';ctx.fill()
    ctx.strokeStyle='rgba(29,48,66,0.045)';ctx.lineWidth=width;ctx.stroke()
    path(ctx,v.map(p=>P(c,p)))
    for(const factor of [2,1,.4]){
      ctx.lineWidth=width*factor
      ctx.strokeStyle='rgba(34,44,55,'+(.045/factor)+')';ctx.stroke()
    }
  }
  ctx.restore()
}

export function render(ctx,scene,camera,opts={}) {
  const c=camera, hits=[]
  ctx.save()
  ctx.lineCap=ctx.lineJoin='round'
  grid(ctx,c,opts.grid!==false)
  const {faces,floors,shadows,symbols}=geometry(c,scene,opts)
  function paint(face) {
    const {v,detail,id,shade}=face
    const vs=v.map(p=>P(c,p))
    if(vs.every(p=>p.x<0)||vs.every(p=>p.y<0)||vs.every(p=>p.x>c.w)||vs.every(p=>p.y>c.h))return
    const sel=opts.selected===id,over=opts.hover===id
    const edge=sel?'#0476dd':over?'#3095dd':c.plan?'#33495a':'#344658b5'
    path(ctx,vs)
    let fill=face.fill
    if(shade) {
      const {low,high,color,light}=shade
      fill=ctx.createLinearGradient(low.x,low.y,high.x,high.y)
      fill.addColorStop(0,tint(color,light*.81))
      fill.addColorStop(.065,tint(color,light*.94))
      fill.addColorStop(1,tint(color,light*.98,8))
    }
    ctx.fillStyle=fill;ctx.fill()
    // Close antialiasing gaps between coplanar patches without drawing seams.
    ctx.strokeStyle=fill;ctx.lineWidth=.85;ctx.stroke()
    if(detail) {
      ctx.save();ctx.clip()
      if(detail==='plank')plank(ctx,c,face)
      else frame(ctx,c,detail.A,detail.B,detail.o.h,detail.o)
      ctx.restore()
    }
    if(sel||over){ctx.fillStyle=sel?'#0c85ff30':'#31b8ff1b';ctx.fill()}
    ctx.beginPath()
    for(let i=0;i<v.length;i++) {
      if(!v[i].edge)continue
      const a=vs[i],b=vs[(i+1)%vs.length]
      ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
    }
    ctx.strokeStyle=edge;ctx.lineWidth=sel?2.1:over?1.55:c.plan?1.05:.75;ctx.stroke()
    hits.push({id,vs})
  }
  painter(floors,paint)
  shade(ctx,c,shadows)
  painter(faces,paint)
  for(const {o,i,j,base,u,n,s,T,pt} of symbols) {
    const sel=opts.selected===o.id,over=opts.hover===o.id
    const edge=sel?'#006cdd':over?'#278dcf':'#344f61'
    const vs=[pt(i,-1),pt(j,-1),pt(j,1),pt(i,1)].map(p=>P(c,p))
    const A=P(c,base)
    path(ctx,vs)
    ctx.fillStyle=sel?'#acdafa':over?'#ccedff':o.kind==='door'?'#fffbef':'#acd7ed'
    ctx.lineWidth=sel?2:1;ctx.strokeStyle=edge;ctx.fill();ctx.stroke()
    if(o.kind==='door') {
      const arc=[A]
      for(let k=0;k<=24;k++){
        const d=Math.PI/2*k/24
        arc.push(c.project(base.x+o.w*(u.x*Math.cos(d)+s*n.x*Math.sin(d)),
          base.y+o.w*(u.y*Math.cos(d)+s*n.y*Math.sin(d)),0))
      }
      const B=arc[arc.length-1]
      ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y)
      ctx.lineWidth=bound(c.unit*.035,1.8,5);ctx.stroke()
      ctx.beginPath();ctx.moveTo(arc[1].x,arc[1].y)
      for(const p of arc.slice(2))ctx.lineTo(p.x,p.y)
      ctx.lineWidth=sel?1.8:1;ctx.setLineDash([4,3]);ctx.stroke();ctx.setLineDash([])
      hits.push({id:o.id,vs:arc})
    } else {
      for(const offset of [-.22,.22]) {
        const a=P(c,pt(i,offset)), b=P(c,pt(j,offset))
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()
      }
    }
    const tol=Math.max(1,5/(T*c.unit))
    hits.push({id:o.id,vs:[pt(i,-tol),pt(j,-tol),pt(j,tol),pt(i,tol)].map(p=>P(c,p))})
  }
  ctx.restore()
  return function pick(x,y) {
    for(let k=hits.length-1;k>=0;k--)if(inside(x,y,hits[k].vs))return hits[k].id
    return null
  }
}
