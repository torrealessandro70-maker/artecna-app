/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let camera,overlays,snap,measuredGuide,offsetGuide,guideEnds
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({camera,overlays,snap}=await import(base+'view.js'))
  ;({measuredGuide,offsetGuide,guideEnds}=await import(base+'riferimenti.js'))
})
const point=(x,y,z=0)=>({x,y,z})
const view=plan=>camera(800,600,{plan,unit:90,az:.6,el:.55,dx:0,dy:0,center:point(1,1,1)})
const scene=(...marks)=>({items:[],meta:{marks}})
const at=(cam,p)=>cam.project(p.x,p.y,p.z)
const close=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)<1e-6
const on=(p,{a,b})=>Math.abs((p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x))<1e-5
function draw(cam,options){
  const dots=[],lines=[],labels=[]
  let a,b,dash=[]
  const ctx=new Proxy({
    beginPath(){a=b=null},moveTo(x,y){a={x,y}},lineTo(x,y){b={x,y}},
    setLineDash(d){dash=d},arc(x,y,r){dots.push({x,y,r})},
    stroke(){if(a&&b)lines.push({a,b,dash,col:this.strokeStyle})},
    measureText:()=>({width:29}),fillText:t=>labels.push(t)
  },{get:(obj,key)=>key in obj?obj[key]:()=>{}})
  overlays(ctx,cam,{draft:[],scene:scene(),...options})
  const guides=lines.filter(l=>l.dash[0]===8&&l.dash[1]===5&&l.col!=='#ffffffb0')
  return {dots,lines,labels,guides}
}
test('Metro guida Z · anteprima verticale o perpendicolare alla quota del secondo punto',()=>{
  const cam=view(false),a=point(1,1,.25),cursor={...point(1,1,2.25),axis:'Z'}
  for(const guideMode of ['along','across']){
    const preview=draw(cam,{tool:'tape',draft:[a],cursor,lock:'Z',guideMode})
    assert.equal(preview.labels.filter(t=>t==='Z').length,2)
    assert.ok(preview.labels.includes('200 cm'))
    assert.ok(preview.lines.some(l=>l.col==='#1569bb'&&l.dash[0]===10))
    assert.equal(preview.guides.length,1)
    const saved=measuredGuide(a,cursor,guideMode==='across',true)
    const result=draw(cam,{scene:scene(saved),ruler:[a,cursor]})
    assert.deepEqual(result.guides,preview.guides)
    assert.ok(result.labels.includes('200 cm'))
    assert.ok(on(at(cam,cursor),result.guides[0]))
    assert.equal(on(at(cam,a),result.guides[0]),guideMode==='along')
  }
})
test('Guide · maniglie selezionate alla quota dei punti, anche con scostamento preesistente',()=>{
  const cam=view(false)
  const source=measuredGuide(point(0,0,1.3),point(2,0,2.5),false,true)
  const guide=offsetGuide(source,.5)
  const {dots,guides}=draw(cam,{scene:scene(guide),selectedMark:guide.id})
  assert.equal(guides.length,1)
  for(const p of guideEnds(guide)){
    assert.ok(dots.some(d=>close(d,at(cam,p))))
    assert.ok(on(at(cam,p),guides[0]))
  }
})
test('Guide · trascinamento sull’asse Z dal punto di presa alla nuova quota',()=>{
  const cam=view(false),source=measuredGuide(point(0,0),point(1,0))
  const next=offsetGuide(source,1.5,false,'Z')
  const origin=at(cam,point(1.7,0)),tip=at(cam,point(1.7,0,1.5))
  const {guides,lines,labels}=draw(cam,{scene:scene(next),selectedMark:next.id,
    guideOp:{mode:'move',source,origin,axis:'Z',preview:next.id}})
  assert.equal(guides.length,2)
  assert.ok(guides.some(g=>on(origin,g)))
  assert.ok(guides.some(g=>on(tip,g)))
  assert.ok(lines.some(l=>close(l.a,origin)&&close(l.b,tip)&&l.col==='#1569bb'))
  assert.equal(labels.filter(t=>t==='Z').length,2)
})
test('Guide · lo spostamento automatico in quota indica la stessa verticale di un vincolo Z',()=>{
  const cam=view(false),source=measuredGuide(point(0,0,1.2),point(1,0,1.2),false,true)
  const next=offsetGuide(source,-.5,true,'Z')
  const op={mode:'copy',source,plan:false,preview:next.id}
  const drawAt=axis=>draw(cam,{scene:scene(source,next),selectedMark:next.id,guideOp:{...op,axis}})
  assert.deepEqual(drawAt(null),drawAt('Z'))
  assert.equal(drawAt('Y').labels.filter(t=>t==='Z').length,1)
})
test('Guide · verticale visibile come punto in pianta, nessun aggancio fantasma al suolo in 3D',()=>{
  const cam=view(false),plan=view(true),a=point(0,0),b=point(0,0,1.5)
  const vertical=measuredGuide(a,b,false,true),raised=measuredGuide(a,b,true,true)
  const {dots,guides}=draw(plan,{scene:scene(vertical)})
  assert.ok(dots.some(d=>close(d,at(plan,a))))
  assert.equal(guides.length,0)
  const pick=c=>snap(c.project(1,0,0),c,scene(raised),null,true,false,.05,null,false)
  assert.equal(pick(plan).hint,'Guida')
  assert.notEqual(pick(cam).hint,'Guida')
})
