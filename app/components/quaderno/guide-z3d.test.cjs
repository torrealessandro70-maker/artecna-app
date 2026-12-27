/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let measuredGuide,guidePoints,guideEnds,guideDistance,guideAxis,along3,offsetGuide,guideSeries
let adjustedMarks,guideTravel,pickGuide,guideTarget,camera,project
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({measuredGuide,guidePoints,guideEnds,guideDistance,guideAxis,along3,offsetGuide,guideSeries}=await import(base+'riferimenti.js'))
  ;({adjustedMarks,guideTravel}=await import(base+'guide-edit.js'))
  ;({pickGuide,guideTarget}=await import(base+'guide-snap.js'))
  ;({camera}=await import(base+'view.js'))
  project=await import(base+'project.js')
})
const p=(x,y,z=0)=>({x,y,z})
const line=(a,b,across=false)=>measuredGuide(a,b,across,true)
const view=(el=.55,plan=false)=>camera(930,640,{plan,unit:110,dx:-28,dy:16,az:.59,el,center:p(1,2,.8)})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const same=(a,b)=>{near(a.x,b.x);near(a.y,b.y);near(a.z??0,b.z??0)}
function scene(...marks){
  const scene={name:'Altezze',items:[]}
  project.meta(scene).marks=marks
  return scene
}

test('Metro guida Z · perpendicolare alla quota di arrivo o lungo la verticale, sopra e sotto il piano',()=>{
  const a=p(1,2,.75)
  for(const z of [-2,0,1.35]){
    const b=p(1,2,z)
    const along=line(a,b),across=line(a,b,true)
    assert.deepEqual(guidePoints(a,b),along.points)
    assert.deepEqual(guidePoints(a,b,true),across.points)
    const [u,v]=guideEnds(along),[w,t]=guideEnds(across)
    same(u,a);same(v,b);same(w,b)
    near(t.z??0,z);near(t.y,b.y);assert.notEqual(t.x,b.x)
    const end=along3(a,b,.6)
    same(end,p(1,2,.75+Math.sign(z-.75)*.6))
    assert.equal(project.check(scene(along,across)),'')
  }
  assert.throws(()=>along3(a,a,1))
  assert.throws(()=>line(a,{...a,z:Infinity}))
  assert.throws(()=>line(a,p(1,2,210)))
})
test('Metro guida Z · misura obliqua esatta, perpendicolare nello spazio e limiti del modello',()=>{
  const a=p(1,2,3),b=p(4,6,15)
  same(along3(a,b,6.5),p(2.5,4,9))
  const g=line(a,b,true)
  const [u,v]=guideEnds(g)
  same(u,b);same(v,p(0,9,15))
  near(3*(v.x-u.x)+4*(v.y-u.y)+12*(v.z-u.z),0)
  const high=line(p(200,20,190),p(200,20,200),true)
  const [first,second]=guideEnds(high)
  assert.ok(second.x<first.x)
  assert.equal(project.check(scene(g,high)),'')
})
test('Guide Z · il salvataggio conserva quote e guide storiche e rifiuta punti spaziali non validi',()=>{
  const horizontal=line(p(1,3),p(4,3))
  assert.deepEqual(horizontal.points,[{x:1,y:3},{x:4,y:3}])
  const legacy={id:'g0',type:'guide',offset:.17,points:[{x:2,y:4},{x:3,y:4}]}
  const up=line(p(1,3),p(1,3,2))
  const top=line(p(1,3),p(1,3,2),true)
  const model=scene(horizontal,legacy,up,top)
  const reloaded=JSON.parse(JSON.stringify(model))
  assert.equal(project.check(reloaded),'')
  assert.deepEqual(reloaded,model)
  same(guideEnds(reloaded.meta.marks[1])[0],p(2,4.17))
  same(guideEnds(reloaded.meta.marks[2])[1],p(1,3,2))
  same(guideEnds(reloaded.meta.marks[3])[0],p(1,3,2))
  for(const invalid of [p(1,3,NaN),p(1,3,201),p(1,3,-201),p(1,3,'2'),p(1,3,null),p(1,3,0),{...p(1,3,2),extra:true}]){
    const copy=structuredClone(up);copy.points[1]=invalid
    assert.match(project.check(scene(copy)),/guida/)
  }
  assert.match(project.check(scene({...up,type:'dim'})),/guida/)
})
test('Guide Z · spostamento, copia, serie a passo fisso e ripetizione a trascinamento mantengono lo scostamento XY',()=>{
  const source=offsetGuide(line(p(0,0),p(2,0)),.4)
  const original=structuredClone(source)
  const op={source,axis:'Z',mode:'move'}
  const move=adjustedMarks([source],op,1.27)
  assert.equal(move.selected.id,source.id)
  same(guideEnds(move.selected)[0],p(0,.4,1.27))
  const copy=adjustedMarks([source],{...op,mode:'copy'},-.4)
  assert.notEqual(copy.selected.id,source.id)
  same(guideEnds(copy.selected)[0],p(0,.4,-.4))
  for(const count of [0,4]){
    const result=adjustedMarks([source],{...op,mode:'series',step:.6,count},-1.83)
    assert.equal(result.size,count||3)
    for(const [j,g] of result.marks.entries())same(guideEnds(g)[1],p(2,.4,-.6*j))
    assert.equal(project.check(scene(...result.marks)),'')
  }
  assert.deepEqual(source,original)
  assert.throws(()=>guideSeries(source,50,5,'Z'),/200/)
})
test('Guide Z · direzione automatica in quota, cambio X e Y e rifiuto di assi paralleli',()=>{
  const source=line(p(0,0),p(0,0,1.4),true)
  assert.equal(guideAxis({source,plan:false}),'Z')
  assert.equal(guideAxis({source,plan:true}),null)
  assert.equal(guideAxis({source,axis:'Y'}),'Y')
  same(guideEnds(adjustedMarks([source],{source,mode:'move'},.3).selected)[0],p(0,0,1.7))
  const vertical=line(p(1,2),p(1,2,1.4))
  for(const [g,axis] of [[vertical,'Z'],[source,'X'],[line(p(0,0),p(0,1)),'Y']]){
    assert.throws(()=>offsetGuide(g,.5,false,axis),new RegExp('parallela.*'+axis))
    assert.throws(()=>adjustedMarks([g],{source:g,axis,mode:'series',count:3,step:.5},1),/parallela/)
  }
  same(guideEnds(offsetGuide(vertical,.5,true,'X'))[1],p(1.5,2,1.4))
  same(guideEnds(offsetGuide(vertical,.5,true,'Y'))[1],p(1,2.5,1.4))
  same(guideEnds(offsetGuide(vertical,.5,true,'X',Math.PI/2))[1],p(1,2.5,1.4))
})
test('Guide Z · trascinamento in assonometria, scarto di presa, griglia e passo indipendenti',()=>{
  const source=line(p(0,0,.4),p(2,0,.4))
  for(const cam of [view(.16),view(.67),view(1.13)]){
    const op={source,axis:'Z',mode:'move',origin:cam.project(1,0,.44)}
    const target=cam.project(1.9,0,1.674)
    const run=(opts,step)=>guideTravel(target,cam,scene(source),{...op,step},false,opts).distance
    near(run({gridSnap:false}),1.234)
    near(run({gridSnap:true,step:.1}),1.2)
    near(run({gridSnap:true,step:.1},.6),1.234)
    const vertical=line(p(1,2),p(1,2,2))
    const result=guideTravel(cam.project(1,3.4,.74),cam,scene(vertical),{source:vertical,axis:'Y'},false,{})
    near(result.distance,1.4)
  }
  const plan=view(.55,true)
  assert.throws(()=>guideTravel(plan.project(1,2),plan,scene(source),{source,axis:'Z'},false,{}),/vista 3D/)
})
test('Guide Z · seleziona la retta proiettata, aggancia vertici e intersezioni reali anche oltre gli estremi',()=>{
  const up=line(p(1,2),p(1,2,1))
  const across=line(p(-2,2,1.8),p(0,2,1.8))
  const model=scene(up,across)
  for(const cam of [view(.3),view(.85)]){
    const end=guideTarget(cam.project(1,2,1),cam,model)
    same(end,p(1,2,1));assert.equal(end.hint,'Punto guida')
    const hit=guideTarget(cam.project(1,2,1.8),cam,model)
    same(hit,p(1,2,1.8));assert.equal(hit.hint,'Intersezione')
    assert.equal(pickGuide(cam.project(1,2,1.5),cam,model),up)
    const outside=guideTarget(cam.project(1,2,2.4),cam,model)
    same(outside,p(1,2,2.4));assert.equal(outside.hint,'Guida')
    const skew=line(p(-2,3,1.8),p(2,3,1.8))
    const q=cam.project(1+Math.tan(cam.az),3,1.8)
    const fake=guideTarget(q,cam,scene(up,skew))
    assert.ok(fake);assert.notEqual(fake.hint,'Intersezione')
  }
})
test('Guide Z · i vertici reali del solido e i punti guida prevalgono sulla griglia durante lo spostamento',()=>{
  const source=line(p(0,0),p(2,0))
  const model=scene(source)
  const cam=view()
  const solid=project.surface([p(0,0),p(1,0),p(1,2),p(0,2)],1.237)
  model.items=[solid]
  for(const gridSnap of [false,true]){
    const op={source,axis:'Z',mode:'copy'}
    const cursor=cam.project(1,2,1.237)
    const result=guideTravel(cursor,cam,model,op,true,{gridSnap,step:.1})
    near(result.distance,1.237)
    assert.equal(result.hit.hint,'Vertice')
    const other=line(p(0,0,1.371),p(2,0,1.371))
    const guided=guideTravel(cam.project(2,0,1.371),cam,scene(source,other),op,true,{gridSnap,step:.1})
    near(guided.distance,1.371)
    assert.equal(guided.hit.hint,'Punto guida')
  }
  near(guideDistance(line(p(0,0),p(2,0,2)),p(1,0,1.4),'Z'),.4)
})
