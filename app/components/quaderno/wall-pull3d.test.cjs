/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let makeWall,along,dist,wallAxis,screenAxis,resizeWall,camera,render,check
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({makeWall,along,dist}=await import(base+'geometry.js'))
  ;({wallAxis,screenAxis,resizeWall}=await import(base+'wall-pull.js'))
  ;({camera}=await import(base+'view.js'))
  ;({render}=await import(base+'render.js'))
  ;({check}=await import(base+'project.js'))
})
const near=(x,y)=>assert(Math.abs(x-y)<1e-9,x+' ≠ '+y)
const point=(x,y)=>({x,y})
const scene=w=>({name:'Parete',items:[w]})
const nearPoint=(p,q)=>{near(p.x,q.x);near(p.y,q.y)}
function wall(reverse=false){
  const a=point(-1,-1),b=point(2,3)
  const w=makeWall(reverse?b:a,reverse?a:b,2.8,.18)
  w.openings.push({id:'p',kind:'door',at:1.2,w:.9,h:2.1,sill:0},
    {id:'f',kind:'window',at:3.5,w:1.2,h:1.3,sill:.95})
  return w
}
test('Spingi/Tira · entrambe le testate conservano la testata opposta e la posizione dei vani',()=>{
  for(const reverse of [false,true])for(const cap of ['a','b']){
    const w=wall(reverse),before=structuredClone(w),fixed=cap==='a'?'b':'a'
    for(const length of [6.127,4.5,5]){
      resizeWall(w,cap,length)
      assert.equal(check(scene(w)),'')
      near(dist(w.a,w.b),length)
      assert.deepEqual(w[fixed],before[fixed])
      for(const [k,o] of w.openings.entries())nearPoint(along(w,o.at),along(before,before.openings[k].at))
      near(w.t,.18);near(w.h,2.8)
    }
  }
})
test('Spingi/Tira · spessore esatto e piano opposto fermo su muri obliqui nei due versi',()=>{
  for(const reverse of [false,true])for(const sign of [-1,1]){
    const w=wall(reverse),before=structuredClone(w)
    const role=sign===1?'side+':'side-'
    const side=(w,k,s)=>{
      const f=s*sign*w.t/(2*dist(w.a,w.b))
      return point(w[k].x-f*(w.b.y-w.a.y),w[k].y+f*(w.b.x-w.a.x))
    }
    for(const t of [.25,.04,.8,.18]){
      resizeWall(w,role,t)
      assert.equal(check(scene(w)),'')
      near(w.t,t);near(dist(w.a,w.b),5);near(w.h,2.8)
      for(const k of ['a','b']){
        nearPoint(side(w,k,-1),side(before,k,-1))
        near(dist(side(w,k,1),side(before,k,1)),Math.abs(t-before.t))
      }
      assert.deepEqual(w.openings,before.openings)
    }
  }
})
test('Spingi/Tira · sommità, limiti, aperture protette e misure negative senza inversioni',()=>{
  const source=wall(),w=structuredClone(source)
  resizeWall(w,'top',3.125)
  assert.deepEqual(w,{...source,h:3.125})
  for(const [role,size] of [['top',2.24],['a',4.2],['b',4.08]]){
    const preview=structuredClone(w)
    resizeWall(preview,role,size)
    assert.match(check(scene(preview)),/vano|apertura/)
  }
  for(const [role,size] of [['a',-.2],['b',0],['side+',.81],['side-',.03],['top',21],['top',NaN],[null,1]]){
    assert.throws(()=>resizeWall(w,role,size))
  }
  assert.deepEqual(w,{...source,h:3.125})
})
const view=az=>camera(1200,900,{az,el:.55,dx:0,dy:0,unit:145,center:{x:2,y:0,z:1.4}})
test('Spingi/Tira · lettura delle cinque facce, esclusione del vetro e della sezione',()=>{
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})})
  const w=makeWall(point(0,0),point(4,0),2.8,.25)
  w.openings.push({id:'vetro',kind:'window',at:2,w:1.4,h:1.3,sill:.9})
  for(const az of [.6,-.6,Math.PI+.6,Math.PI-.6]){
    const c=view(az),pick=render(ctx,scene(w),c,{cut:false})
    const sign=Math.sign(Math.cos(az)),end=Math.sin(az)>0
    function face(x,y,z,hit=pick){
      const p=c.project(x,y,z)
      return hit.face(p.x,p.y)
    }
    assert.equal(face(2,0,w.h),'top')
    assert.equal(face(.6,sign*w.t/2,1.4),sign===1?'side+':'side-')
    assert.equal(face(end?4:0,0,1.4),end?'b':'a')
    assert.equal(face(2,0,1.5),null)
    assert.equal(face(.6,0,1,render(ctx,scene(w),c,{section:1})),null)
  }
})
test('Spingi/Tira · movimento proiettato e verso opposto dopo la rotazione della vista',()=>{
  for(const az of [-1.4,.4,2.5])for(const role of ['side-','side+','a','b','top']){
    const c=view(az),axis=wallAxis(wall(),role),d=screenAxis(c,axis)
    for(const m of [.315,-.06]){
      const a=c.project(2,-1,1),b=c.project(2+m*axis.x,-1+m*axis.y,1+m*axis.z)
      near(((b.x-a.x)*d.x+(b.y-a.y)*d.y)/d.pixels,m)
    }
  }
})
