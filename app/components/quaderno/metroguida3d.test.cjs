/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let adjustedMarks,guideTravel,measuredGuide,guideDistance,camera
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({adjustedMarks,guideTravel}=await import(dir+'guide-edit.js'))
  ;({measuredGuide,guideDistance}=await import(dir+'riferimenti.js'))
  ;({camera}=await import(dir+'view.js'))
})
const source={type:'guide',id:'origine',offset:.20,points:[{x:0,y:0},{x:1,y:0}]}
const dim={...source,type:'dim',id:'quota',offset:28}
const marks=[dim,source]
const near=(x,y)=>assert(Math.abs(x-y)<1e-8)
test('Metro e Metro guida · Orto sempre disponibile insieme alle opzioni della misura',async()=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'window')
  try{
    globalThis.window={addEventListener(){}}
    const {measureControls,orthoButton}=await import('../../../public/quaderno-3d/v1/editor/panel.js')
    assert.equal(measureControls('measure','across',false),orthoButton)
    const result=measureControls('measure','across',true)
    assert.match(result,/data-act="keepDim".*data-act="keepGuide".*data-act="ortho"/)
    for(const mode of ['across','along']){
      const buttons=measureControls('tape',mode,false)
      assert.equal(buttons.match(/data-act="ortho"/g).length,1)
      assert.equal(buttons.match(/data-guide-mode="(\w+)" aria-pressed="true"/)[1],mode)
      assert.match(buttons,/Perpendicolare.*Lungo il tratto.*Orto/)
    }
  }finally{
    if(prior)Object.defineProperty(globalThis,'window',prior)
    else delete globalThis.window
  }
})
test('Metro guida · il trascinamento a passo conta le copie sui due lati senza spostare la quota',()=>{
  const op={mode:'series',source,step:.3,count:0}
  for(const [d,n] of [[1.08,4],[-1.02,3]]){
    const r=adjustedMarks(marks,op,d)
    assert.equal(r.size,n)
    assert.deepEqual(r.marks.slice(0,2),marks)
    assert.equal(r.selected,r.marks.at(-1))
    for(let i=1;i<=n;i++)near(r.marks[i+1].offset,.2+Math.sign(d)*.3*i)
  }
  assert.throws(()=>adjustedMarks(marks,op,.12))
})
test('Metro guida · serie fissa, capienza e passo indipendenti dalla distanza del cursore',()=>{
  const op={mode:'series',source,step:.373,count:4}
  const r=adjustedMarks(marks,op,-.08)
  near(r.selected.offset,.2-4*.373)
  assert.equal(new Set(r.marks.map(g=>g.id)).size,6)
  assert.throws(()=>adjustedMarks(marks,{...op,count:511},1))
  assert.throws(()=>adjustedMarks(marks,op,0))
  assert.equal(marks.length,2)
})
test('Metro guida · spostamento, copia in un altro disegno e indipendenza dall’originale',()=>{
  const move=adjustedMarks(marks,{source,mode:'move'},-.62)
  assert.equal(move.selected.id,source.id)
  near(move.selected.offset,-.42)
  assert.equal(move.marks.length,marks.length)
  assert.equal(move.marks[0],dim)
  const paste=adjustedMarks([],{source,mode:'copy'},.51)
  assert.equal(paste.marks.length,1)
  assert.notEqual(paste.selected.id,source.id)
  near(paste.selected.offset,.71)
  near(source.offset,.20)
  assert.throws(()=>adjustedMarks([],{source,mode:'move'},.1))
})
test('Metro guida · lo scarto iniziale della presa non si somma alla traslazione',()=>{
  const g=measuredGuide({x:0,y:0},{x:1,y:0},true)
  for(const plan of [true,false]){
    const cam=camera(880,700,{plan,unit:110,dx:50,dy:-26,az:.59,el:.55,center:{x:1,y:.3,z:.35}})
    const grab=guideDistance(g,cam.ground(cam.project(1.03,.5)))
    const r=guideTravel(cam.project(1.63,-.58),cam,{items:[]},{source:g,grab},false,{})
    near(r.distance,-.60)
  }
})
