/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con node:test. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let measuredGuide,offsetGuide,guideSeries,guideDistance,guideEnds,check,meta,camera,snap
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({measuredGuide,offsetGuide,guideSeries,guideDistance,guideEnds}=await import(base+'riferimenti.js'))
  ;({check,meta}=await import(base+'project.js'))
  ;({camera,snap}=await import(base+'view.js'))
})
const point=(x,y)=>({x,y})
const near=(x,y)=>assert(Math.abs(x-y)<1e-9,x+' ≠ '+y)
function scene(...marks){
  const s={name:'Metro e guide',items:[]}
  meta(s).marks=marks
  assert.equal(check(s),'')
  return JSON.parse(JSON.stringify(s))
}

test('Metro · guida lungo la misura, punti indipendenti in XY e perpendicolare per il secondo estremo',()=>{
  const a={x:1,y:2,z:5,hint:'Vertice'},b={x:4,y:6,z:10}
  const line=measuredGuide(a,b),across=measuredGuide(a,b,true)
  assert.deepEqual(line.points,[point(1,2),point(4,6)])
  assert.deepEqual(across.points,[point(4,6),point(0,9)])
  assert.equal(line.offset,0);assert.notEqual(line.id,across.id)
  assert.deepEqual(guideEnds(across),across.points)
  near(guideDistance(across,a),5)
  near(guideDistance(across,b),0)
  a.x=-2;b.y=100
  assert.equal(line.points[0].x,1);assert.equal(across.points[0].y,6)
  scene(line,across)
})

test('Guide · compatibilità con le guide esistenti, offset relativo e distanza firmata',()=>{
  const original={id:'g1',type:'guide',points:[point(1,2),point(4,6)],offset:5}
  const copy=structuredClone(original)
  assert.deepEqual(guideEnds(original),[point(-3,5),point(0,9)])
  near(guideDistance(original,point(1,2)),-5)
  near(guideDistance(original,point(-7,8)),5)
  near(guideDistance(original,point(-3,5)),0)
  const moved=offsetGuide(original,-2),other=offsetGuide(moved,4,true)
  assert.equal(moved.id,original.id);assert.equal(moved.offset,3)
  assert.notEqual(other.id,original.id);assert.equal(other.offset,7)
  const target=point(40,12)
  near(guideDistance(offsetGuide(original,guideDistance(original,target)),target),0)
  const ends=guideEnds(moved)
  ends[0].x=0;other.points[0].x=99
  assert.equal(moved.points[0].x,1)
  assert.deepEqual(original,copy);assert.deepEqual(offsetGuide(original,0),original)
  scene(moved,other)
})

test('Guide · serie nei due versi, senza originale, 511 copie e identificativi privati',()=>{
  const g=offsetGuide(measuredGuide(point(5,4),point(5,6)),.3)
  const marks=guideSeries(g,-.1,511),all=[g,...marks]
  assert.equal(marks.length,511)
  assert.equal(new Set(all.map(m=>m.id)).size,512)
  const saved=scene(...all)
  for(const [i,m] of saved.meta.marks.entries()){
    near(m.offset,.3-i*.1)
    near(guideEnds(m)[0].x,4.7+i*.1)
  }
  assert.equal(guideSeries(g,.2,1)[0].offset,.5)
  marks[0].points[1].y=19
  assert.equal(marks[1].points[1].y,6);assert.equal(g.points[1].y,6)
})

test('Guide · aggancio del disegno agli incroci tra parallele traslate',()=>{
  const h=measuredGuide(point(0,0),point(1,0)),v=measuredGuide(point(0,0),point(0,1))
  const s=scene(...guideSeries(h,1.15,2),offsetGuide(v,-.85))
  const cam=camera(720,460,{plan:true,unit:80,dx:0,dy:0,center:{x:1,y:1,z:0}})
  const hit=snap(cam.project(.88,2.32),cam,s,null,true,false)
  assert.equal(hit.hint,'Intersezione')
  near(hit.x,.85);near(hit.y,2.3)
})

test('Guide · bordi, perpendicolari lunghe e passi inferiori al millimetro',()=>{
  const tiny=measuredGuide(point(0,0),point(.000001,0),true)
  near(guideDistance(tiny,point(0,0)),.000001)
  const vertical=measuredGuide(point(10,200),point(11,200),true)
  const diagonal=measuredGuide(point(-180,-185),point(185,180),true)
  const [p,q]=guideEnds(diagonal)
  near((q.x-p.x)*365+(q.y-p.y)*365,0)
  const g=measuredGuide(point(-200,200),point(200,200))
  const edge=offsetGuide(g,300)
  assert.equal(guideEnds(edge)[0].y,500)
  assert.equal(offsetGuide(edge,-600).offset,-300)
  scene(tiny,vertical,diagonal,edge,...guideSeries(tiny,.00001,2))
})

test('Guide · nessuna modifica in caso di ingresso non valido o serie oltre limite',()=>{
  const g=measuredGuide(point(1,2),point(3,4)),before=structuredClone(g)
  for(const value of [null,undefined,NaN,Infinity,-Infinity,'2']){
    assert.throws(()=>measuredGuide(point(value,0),point(1,1)))
    assert.throws(()=>guideDistance(g,point(1,value)))
    assert.throws(()=>offsetGuide(g,value))
    assert.throws(()=>guideSeries(g,value,3))
  }
  for(const count of [0,-1,1.1,512,NaN,'2'])assert.throws(()=>guideSeries(g,1,count))
  for(const invalid of [null,{...g,id:'*'},{...g,type:'dim'},{...g,offset:301},{...g,points:[point(1,1),point(1,1)]}]){
    assert.throws(()=>guideEnds(invalid));assert.throws(()=>offsetGuide(invalid,1))
  }
  assert.throws(()=>measuredGuide(point(1,1),point(1,1)))
  assert.throws(()=>measuredGuide(point(201,0),point(1,1)))
  assert.throws(()=>guideSeries(g,0,1));assert.throws(()=>guideSeries(g,1,301))
  assert.deepEqual(g,before)
})
