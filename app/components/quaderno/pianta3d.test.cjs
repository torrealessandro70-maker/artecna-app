/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con node:test. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let pdf,view,model,printLayout,compute
before(async()=>{
 const dir='../../../public/quaderno-3d/v1/editor/'
 pdf=await import(dir+'base-pdf.js')
 view=await import(dir+'view.js')
 model=await import(dir+'project.js')
 ;({printLayout}=await import(dir+'stampa.js'))
 ;({compute}=await import(dir+'computo.js'))
})
const point=(x,y,z=0)=>({x,y,z})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
// Solo il segmento SOF0 necessario al controllo preliminare delle dimensioni.
// La decodifica dell'immagine completa avviene nel browser prima di aprire il file.
function sample(){
 const jpeg='data:image/jpeg;base64,'+Buffer.from([255,216,255,192,0,17,8,2,88,3,232,3,1,17,0,2,17,0,3,17,0,255,217]).toString('base64')
 return {name:'Pianta',items:[],underlay:{source:{jpeg,width:1000,height:600,page:2},
  a:{x:50,y:80},b:{x:350,y:480},metres:5,x:0,y:0,opacity:.8,hidden:false}}
}

test('Pianta PDF · calibrazione diagonale, origine e scala uniforme indipendenti dallo zoom',()=>{
 const scene=sample()
 assert.equal(model.check(scene),'')
 const box=pdf.pageBox(scene.underlay)
 near(box.w,10);near(box.h,6);near(box.x,-.5);near(box.y,-.8)
 for(const plan of [true,false]){
   const pose={az:.6,el:.52,plan}
   view.fit(pose,scene,960,640)
   const cam=view.camera(960,640,pose)
   for(const p of pdf.pageCorners(scene.underlay)){
     const q=cam.project(p.x,p.y)
     assert(q.x>=0&&q.x<=960&&q.y>=0&&q.y<=640)
     near(cam.ground(q).x,p.x);near(cam.ground(q).y,p.y)
   }
   if(plan){
     const target=view.snap(cam.project(3.008,4.01),cam,scene,null,true,false)
     near(target.x,3);near(target.y,4);assert.equal(target.hint,'Riferimento PDF')
   }
 }
})
test('Pianta PDF · cronologia, riapertura, stampa e computo separati dagli oggetti',()=>{
 const s=sample()
 assert.equal(model.check(s),'')
 const other=model.copy(s)
 assert.equal(other.underlay.source,s.underlay.source)
 assert(model.sameScene(s,other))
 other.underlay.b.x=500
 assert(!model.sameScene(s,other));assert.equal(s.underlay.b.x,350)
 const opened=JSON.parse(JSON.stringify(s))
 assert.equal(model.check(opened),'')
 assert.equal(compute(opened).stats.paths,0)
 const sheet=printLayout(opened,50),cam=sheet.all
 near(cam.project(5,0).x-cam.project(0,0).x,400)
 opened.underlay.hidden=true
 assert.equal(printLayout(opened,50),null)
 assert.equal(pdf.pageCorners(opened.underlay).length,0)
 assert.equal(model.check({name:'Vecchio modello',items:[]}),'')
})
test('Pianta PDF · rifiuta riferimenti remoti, immagini incoerenti e scale impossibili',()=>{
 for(const mutate of [b=>b.b=b.a,b=>b.a.y=-1,b=>b.b.x=1001,b=>b.source.width=999,
   b=>b.metres=0,b=>b.metres=Infinity,b=>b.metres=-1,b=>b.source.page=0,
   b=>b.source.jpeg='https://invalid.example/a.jpg',b=>b.source.jpeg='data:image/svg+xml;base64,YQ==',
   b=>b.source.pdf='originale',b=>b.hidden='no',b=>b.opacity=5,b=>b.x=NaN]){
   const s=sample();mutate(s.underlay)
   assert.notEqual(model.check(s),'')
 }
})
const camera=plan=>view.camera(1000,800,{center:point(0,0),az:.59,el:.55,dx:0,dy:0,unit:90,plan})
const scene={items:[]}
function aligned(cam,a,dest,ref,axis,axes=null,world=scene){
 const p=cam.project(dest.x,dest.y,dest.z)
 p.x+=2;p.y-=1
 const cursor=view.lineCursor(p,cam,a,{snap:true,step:.05},axes,axis,null)
 return view.alignLine(p,cam,cursor,[a],world,axes,ref)
}
test('Linea · usa il vertice lontano sul piano e rispetta X, Y, Z anche in vista obliqua',()=>{
 for(const plan of [true,false]){
   const cam=camera(plan),a=point(0,0),ref=point(1.237,2.113,1.63)
   for(const [axis,end] of [['X',point(ref.x,0)],['Y',point(0,ref.y)],...plan?[]:[['Z',point(0,0,ref.z)]]]){
     const result=aligned(cam,a,end,ref,axis)
     assert.equal(result.align?.name,axis)
     for(const k of ['x','y','z'])near(result[k],end[k])
   }
 }
})
test('Linea · guida libera, assi ruotati, riferimenti automatici e precedenza al vertice esatto',()=>{
 const cam=camera(true),a=point(0,0),ref=point(1.237,2.113)
 const free=aligned(cam,a,point(ref.x,.7),ref,null)
 near(free.x,ref.x);assert.equal(free.align.name,'X')
 const world={items:[model.path([ref,point(2,2)])]}
 const automatic=aligned(cam,a,point(ref.x,0),null,'X',null,world)
 near(automatic.x,ref.x)
 const angle=.43,c=Math.cos(angle),s=Math.sin(angle)
 const rotated=aligned(cam,a,point(c,s),point(c-s,c+s),'X',{angle})
 near(rotated.x,c);near(rotated.y,s)
 const direct={...point(1.24,0),hint:'Vertice'}
 assert.equal(view.alignLine(cam.project(1.24,0),cam,direct,[a],scene,null,ref),direct)
 const far=aligned(cam,a,point(1.7,0),ref,'X')
 assert.equal(far.align,undefined)
})
