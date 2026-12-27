/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let makeWall,wallCorners,openingRange,openingCenter,dist,area,geometry,check,transform,fresh,analizzaPareti,creaPareti,applicaPareti,contienePunto,wallSnap,wallPoint,compute,printLayout
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({wallCorners,openingRange,openingCenter,makeWall,dist,area}=await import(base+'geometry.js'))
  ;({geometry}=await import(base+'render.js'))
  ;({check,transform,fresh}=await import(base+'project.js'))
  ;({analizzaPareti,creaPareti,applicaPareti,contienePunto}=await import(base+'trasforma-muro.js'))
  ;({wallSnap}=await import(base+'wall-snap.js'))
  ;({wallPoint}=await import(base+'view.js'))
  ;({compute}=await import(base+'computo.js'))
  ;({printLayout}=await import(base+'stampa.js'))
})
const point=(x,y)=>({x,y})
const p2=coords=>coords.map(([x,y])=>point(x,y))
const scene=(...items)=>({name:'Perimetro',items})
const tramezzo=()=>({...makeWall(point(0,0),point(5,0),2.95,.25),cutA:.18,cutB:-.08})
const near=(x,y)=>assert(Math.abs(x-y)<1e-7,x+' ≠ '+y)
const plan={az:0,el:Math.PI/2,plan:true}
const door=(at=2,w=.9)=>({kind:'door',id:'porta',w,h:2.1,sill:0,at})
const sameFootprint=(ps,qs)=>{
  assert.equal(ps.length,qs.length)
  for(const p of ps)assert(qs.some(q=>dist(p,q)<1e-7),'spigolo omesso o spostato')
}
test('Testate · conversione multipla con facce inclinate a piombo, vincoli e riapertura',()=>{
  const solid={id:'obliquo',kind:'solid',h:3.1,color:'#aaccbb',points:p2([[0,0],[4,1],[4,1.3],[0,.3]])}
  const wall=makeWall(point(-2,3),point(-2,0))
  const s=scene(solid,wall),prev=structuredClone(s)
  const result=analizzaPareti(s,[solid.id,wall.id],null,{adatta:true})
  assert.equal(result.ready.length,1);assert.equal(result.rettifiche,0)
  assert.equal(result.pending.length,0);assert.equal(result.existing.length,1)
  const walls=creaPareti(result,{h:2.7,t:.15,side:'right'})
  const {next}=applicaPareti(s,result,walls)
  assert.equal(check(JSON.parse(JSON.stringify(next))),'');assert.deepEqual(s,prev)
  const [converted]=next.items
  assert.ok(Math.abs(converted.cutA)>1e-4)
  sameFootprint(solid.points,wallCorners(converted))
  const face=geometry(plan,next,{}).faces.find(f=>f.id===solid.id)
  sameFootprint(solid.points,face.v)
  near(compute(scene(converted)).stats.volume,area(solid.points)*solid.h)
  assert.deepEqual(next.items[1],wall)
})
test('Testate · anche il clic sulla punta esterna cade sul tratto corretto',()=>{
  const w=tramezzo()
  assert(contienePunto(w,point(-.12,-.1)))
  assert(!contienePunto(w,point(.12,.1)))
  assert(contienePunto(w,point(5.04,-.09)))
  assert(!contienePunto(w,point(4.96,.09)))
  for(const p of wallCorners(w))assert(contienePunto(w,p))
})
test('Testate · una porta o finestra deve restare fra gli spigoli interni',()=>{
  const w=tramezzo()
  assert.deepEqual(openingRange(w),{start:.18,end:4.92})
  near(openingCenter(w,0,.9),.63);near(openingCenter(w,6,1),4.42)
  w.openings.push(door(.52))
  assert.match(check(scene(w)),/obliquo/)
  w.openings[0].at=.63
  w.openings.push({...door(4.5,1),id:'altra',kind:'window',h:1.45,sill:.95})
  assert.match(check(scene(w)),/obliquo/)
  w.openings[1].at=4.42
  assert.equal(check(scene(w)),'')
  const s=scene(w),sheet=printLayout(s,50)
  for(const {x,y} of wallCorners(w)){
    const p=sheet.all.project(x,y)
    assert(p.x>0&&p.x<sheet.all.w&&p.y>0&&p.y<sheet.all.h)
  }
  const cam={az:0,el:0,unit:100,project:(x,y,z=0)=>({x:100*x,y:-100*z})}
  near(wallPoint(cam,w,point(1,-100)).at,.18)
  near(wallPoint(cam,w,point(501,-100)).at,4.92)
})
test('Testate · copia e ridimensionamento conservano le inclinazioni e le misure dei vani',()=>{
  const wall=tramezzo()
  wall.openings.push(door())
  const [other]=transform(fresh([wall]),{scale:2,angle:Math.PI/6,x:1.2,y:-.4})
  assert.equal(check(scene(other)),'')
  near(other.cutA,.36);near(other.cutB,-.16)
  near(area(wallCorners(other)),4*area(wallCorners(wall)))
  near(other.openings[0].at,4)
  assert.notEqual(wall.id,other.id);near(wall.cutA,.18)
})
test('Testate · aggancio sul primo spigolo e controlli dei dati importati',()=>{
  const w=tramezzo(),other=makeWall(point(-3,0),point(-1,0),2.8,.4)
  const hit=wallSnap(other,'b',3.3,[w],.1)
  near(hit.value,3-.18);near(hit.point.x,-.18)
  for(const v of [false,null,NaN,'0',Infinity,.4]){
    assert.notEqual(check(scene({...w,cutA:v})),'')
  }
  const partial={...w}
  delete partial.cutA
  assert.notEqual(check(scene(partial)),'')
  assert.notEqual(check(scene({...w,b:point(.2,0)})),'')
  assert.equal(check(scene(other)),'')
})
test('Testate · i tagli espliciti non vengono modificati dai giunti automatici',()=>{
  const a=tramezzo(),b=makeWall(a.b,point(5,3))
  const {faces}=geometry(plan,scene(a,b),{})
  for(const wall of [a,b])sameFootprint(wallCorners(wall),faces.find(f=>f.id===wall.id).v)
})
