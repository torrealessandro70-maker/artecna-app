/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let camera,disegnaRotazione
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({camera}=await import(dir+'view.js'))
  ;({disegnaRotazione}=await import(dir+'guida-rotazione.js'))
})
const origin={x:1,y:2,z:1}
const view=(plan,extra={},w=800,h=560)=>camera(w,h,{plan,unit:84,az:.6,el:.55,dx:0,dy:0,center:origin,...extra})
function draw(cam,params={}){
  let dash,path,depth=0
  const lines=[],dots=[],labels=[]
  const ctx={
    save(){depth++},restore(){depth--},
    beginPath(){path=[]},setLineDash(v){dash=v},fill(){},roundRect(){},
    moveTo(x,y){path.push({x,y})},lineTo(x,y){path.push({x,y})},
    arc(x,y,r){dots.push({x,y,r})},
    stroke(){if(path.length)lines.push({path,dash,color:this.strokeStyle})},
    measureText:t=>({width:t.length*7}),fillText(t,x,y){labels.push({t,x,y})}
  }
  disegnaRotazione(ctx,cam,{origin,...params})
  assert.equal(depth,0)
  for(const p of [...lines.flatMap(l=>l.path),...dots,...labels])assert(Number.isFinite(p.x)&&Number.isFinite(p.y))
  return {lines,dots,labels}
}
const near=(x,y)=>assert(Math.abs(x-y)<1e-6,x+' ≠ '+y)
const same=(p,q)=>{near(p.x,q.x);near(p.y,q.y)}
test('Ruota · assi sul perno della selezione, Z perpendicolare alla pianta',()=>{
  const cam=view(true,{dx:23,dy:-19})
  const {dots,labels,lines}=draw(cam)
  const p=cam.project(origin.x,origin.y,origin.z)
  same(dots.find(d=>d.r===6),p)
  assert.deepEqual(labels.map(l=>l.t),['X','Y','Z','0°'])
  const x=lines.find(l=>l.color==='#b92e31'&&!l.dash.length)
  const y=lines.find(l=>l.color==='#047853'&&!l.dash.length)
  assert(x.path[1].x>p.x&&y.path[1].y>p.y)
  assert(!lines.some(l=>l.color==='#1569bb'))
})
test('Ruota · il raggio segue la presa reale e il gesto negativo nella vista 3D',()=>{
  const cam=view(false,{dx:-42,dy:20}),start={x:1,y:4}
  const {lines,labels}=draw(cam,{angle:-Math.PI/2,start})
  assert(labels.some(l=>l.t==='-90°'))
  const before=lines.find(l=>l.color==='#223b56'&&l.dash.length)
  const after=lines.find(l=>l.color==='#b84b06'&&l.path.length===2)
  same(before.path[0],cam.project(1,2,1))
  same(before.path[1],cam.project(1,4,1))
  same(after.path[1],cam.project(3,2,1))
  const z=lines.find(l=>l.color==='#1569bb'&&!l.dash.length)
  near(z.path[0].x,z.path[1].x);assert(z.path[1].y<z.path[0].y)
})
test('Ruota · assi personalizzati e angolo numerico, senza spostare il centro',()=>{
  const axes=Object.freeze({x:15,y:12,angle:Math.PI/2})
  const {lines,labels}=draw(view(true),{axes,angle:Math.PI/4})
  const x=lines.find(l=>l.color==='#b92e31'&&!l.dash.length)
  same(x.path[0],{x:400,y:280});near(x.path[1].x,400);assert(x.path[1].y>280)
  const arc=lines.find(l=>l.color==='#b84b06'&&l.path.length>2)
  same(arc.path[0],{x:400,y:364})
  same(arc.path.at(-1),{x:400-84/Math.SQRT2,y:280+84/Math.SQRT2})
  assert(labels.some(l=>l.t==='45°'))
})
test('Ruota · lettere distinte anche con proiezione coincidente e telefono',()=>{
  for(const az of [0,Math.PI,Math.PI/2,-Math.PI/2])for(const unit of [.25,2000]){
    const {labels}=draw(view(false,{az,unit},320,340),{angle:Math.PI*2})
    const letters=labels.filter(l=>l.t.length===1)
    assert.equal(letters.length,3)
    for(const a of letters)for(const b of letters)if(a!==b)assert(Math.hypot(a.x-b.x,a.y-b.y)>20)
    assert(labels.some(l=>l.t==='360°'))
  }
})
test('Ruota · i gradi rimangono leggibili con il perno nella parte bassa',()=>{
  const {labels}=draw(view(false,{az:Math.PI,dy:54},320,298),{angle:-Math.PI/8})
  const gradi=labels.find(l=>l.t==='-22,5°')
  assert(gradi.y>12&&gradi.y<285)
  for(const p of labels.filter(l=>l!==gradi))assert(Math.abs(p.y-gradi.y)>21)
})
