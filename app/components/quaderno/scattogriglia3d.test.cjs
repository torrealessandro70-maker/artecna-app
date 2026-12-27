/* eslint-disable @typescript-eslint/no-require-imports -- Prove dei comandi 3D con node:test. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let camera,snap,lineCursor,preferences,savePreferences,gridValue,guideTravel
before(async()=>{
 const dir='../../../public/quaderno-3d/v1/editor/'
 ;({camera,snap,lineCursor}=await import(dir+'view.js'))
 ;({preferences,savePreferences,gridValue}=await import(dir+'scatto.js'))
 ;({guideTravel}=await import(dir+'guide-edit.js'))
})
const point=(x,y,z=0)=>({x,y,z})
const view=plan=>camera(920,640,{plan,az:.59,el:.55,dx:0,dy:0,unit:110,center:point(0,0)})
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' ≠ '+expected)
const empty={items:[]}

test('Agganci · inizialmente solo oggetti, preferenze locali indipendenti e robuste',()=>{
 const initial={snap:true,gridSnap:false,step:.05}
 let data=null
 const storage={getItem:()=>data,setItem:(_,value)=>{data=value}}
 assert.deepEqual(preferences(storage),initial)
 const updated={snap:false,gridSnap:true,step:.123}
 assert.equal(savePreferences({...updated,ortho:true},storage),true)
 assert.deepEqual(preferences(storage),updated)
 data='{"snap":0,"gridSnap":"false","step":-1}'
 assert.deepEqual(preferences(storage),initial)
 data='{'
 assert.deepEqual(preferences(storage),initial)
 assert.deepEqual(preferences({}),initial)
 assert.equal(savePreferences(initial,{}),false)
})

test('Agganci · linea e muro senza scatto conservano le coordinate, anche sotto il millimetro',()=>{
 for(const plan of [true,false]){
   const cam=view(plan),p=cam.project(1.23741,-.81238)
   for(const enabled of [false,true])for(const gridSnap of [false,true]){
     const raw=snap(p,cam,empty,null,enabled,false,.05,null,gridSnap)
     const line=lineCursor(p,cam,null,{snap:enabled,gridSnap,step:.05})
     for(const pos of [raw,line]){
       near(pos.x,gridSnap?1.25:1.23741)
       near(pos.y,gridSnap?-.8:-.81238)
     }
   }
 }
})

test('Agganci · il vertice reale precede lo scatto e può essere disattivato da solo',()=>{
 const cam=view(true),a=point(1.227,-.814),p=cam.project(a.x+.012,a.y-.004)
 const scene={items:[{kind:'path',points:[a,point(2,2)]}]}
 for(const gridSnap of [true,false]){
   const pos=snap(p,cam,scene,null,true,false,.05,null,gridSnap)
   assert.equal(pos.hint,'Vertice')
   near(pos.x,a.x);near(pos.y,a.y)
   near(snap(p,cam,scene,null,false,false,.05,null,gridSnap).x,gridSnap?1.25:a.x+.012)
   near(lineCursor(p,cam,null,{snap:true,gridSnap},null,null,a).x,a.x)
   near(lineCursor(p,cam,null,{snap:false,gridSnap},null,null,a).x,gridSnap?1.25:a.x+.012)
 }
})

test('Orto · assi ruotati e verticale 3D con e senza scatto, con Snap oggetti spento',()=>{
 const a=point(.13,-.24),axes={...a,angle:.39}
 const cos=Math.cos(axes.angle),sin=Math.sin(axes.angle)
 for(const gridSnap of [false,true]){
   const plan=view(true),iso=view(false),length=gridSnap?1.2:1.223
   const opts={snap:false,ortho:true,gridSnap,step:.05}
   const p=plan.project(a.x+1.223*cos-.3*sin,a.y+1.223*sin+.3*cos)
   const pos=lineCursor(p,plan,a,opts,axes)
   assert.equal(pos.axis,'X')
   near(pos.x,a.x+length*cos);near(pos.y,a.y+length*sin)
   const end=lineCursor(iso.project(a.x,a.y,1.223),iso,a,opts,axes)
   assert.equal(end.axis,'Z');near(end.z,length)
 }
})

test('Orto OFF · in pianta nessun raddrizzamento vicino a X e Y, anche sugli assi ruotati',()=>{
 const cam=view(true),a=point(.1234,.2578)
 for(const angle of [0,.47]){
   const axes=angle?{...a,angle}:null
   for(const axis of ['X','Y'])for(const px of [.2,1,-3.1,6.99]){
     const r=angle+(axis==='X'?0:Math.PI/2),c=Math.cos(r),s=Math.sin(r)
     const end=point(a.x+1.4*c-s*px/cam.unit,a.y+1.4*s+c*px/cam.unit)
     const p=cam.project(end.x,end.y),opts={snap:true,gridSnap:false,ortho:false}
     const free=lineCursor(p,cam,a,opts,axes)
     assert.equal(free.axis,undefined)
     const wall=snap(p,cam,empty,a,true,false,.05,axes,false)
     for(const pos of [free,wall]){near(pos.x,end.x);near(pos.y,end.y)}
     for(const fixed of [lineCursor(p,cam,a,{...opts,ortho:true},axes),lineCursor(p,cam,a,opts,axes,axis)]){
       assert.equal(fixed.axis,axis)
       near(fixed.x,a.x+1.4*c);near(fixed.y,a.y+1.4*s)
     }
   }
 }
})

test('Scatto · spostamento guida libero, a passo scelto e in serie',()=>{
 const cam=view(true),p=cam.project(.4,1.23741)
 const source={id:'g1',type:'guide',points:[{x:0,y:0},{x:1,y:0}],offset:0}
 for(const gridSnap of [false,true]){
   const opts={step:.1,gridSnap}
   const run=step=>Math.abs(guideTravel(p,cam,empty,{source,step},false,opts).distance)
   near(run(0),gridSnap?1.2:1.23741)
   near(run(.6),1.23741)
 }
 near(gridValue(1.23741,0),1.23741)
 near(gridValue(-1.23741,.001),-1.237)
})
