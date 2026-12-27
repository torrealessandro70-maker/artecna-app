/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let risvolti,geometry,area,dist,makeWall,wallCorners,validate
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({risvolti}=await import(base+'risvolti.js'))
  ;({geometry}=await import(base+'render.js'))
  ;({area,dist,makeWall,wallCorners,validate}=await import(base+'geometry.js'))
})
const loop=ps=>ps.map(([x,y])=>({x,y}))
const turn=(ps,a)=>ps.map(({x,y})=>({
  x:3+x*Math.cos(a)-y*Math.sin(a),y:-1+x*Math.sin(a)+y*Math.cos(a)
}))
const close=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const contour=loop([[0,0],[.4,0],[.4,.4],[3,.92],[3,1.15],[0,.55]])
const two=loop([[0,0],[.4,0],[.4,.4],[2.65,.85],[2.65,.4],[3,.4],[3,1.15],[0,.55]])
const stepped=loop([[3,.5],[2.83,.5],[2.83,1.313],[.38,.65],[.38,0],[.19,0],[.19,.003],[0,.003],
  [0,.76],[2.834,1.52518],[2.834,1.60518],[3.455,1.60518],[3.455,1.52518],[3.53,1.52518],[3.53,1.02],[3,1.02]])

function edgeDistance(p,a,b){
  const u=b.x-a.x,v=b.y-a.y
  const k=Math.max(0,Math.min(1,((p.x-a.x)*u+(p.y-a.y)*v)/(u*u+v*v)))
  return Math.hypot(p.x-a.x-k*u,p.y-a.y-k*v)
}
function inspect(ps,count,adatta=false){
  const before=structuredClone(ps)
  const walls=risvolti(ps,{adatta})
  assert.deepEqual(ps,before)
  assert.equal(walls?.length,count)
  const items=walls.map(w=>({...makeWall(w.a,w.b,2.8,w.t),...w}))
  const scene={name:'Profilo obliquo',items}
  assert.equal(validate(scene),'')
  const {faces}=geometry({plan:true,az:0},scene,{})
  assert.equal(faces.length,count)
  const A=faces.reduce((s,f)=>s+area(f.v),0)
  close(A,walls.reduce((s,w)=>s+w.t*dist(w.a,w.b),0))
  assert(Math.abs(A/area(ps)-1)<(adatta ? .02 : 1e-8))
  for(const [i,w] of items.entries()){
    if(i)assert(dist(w.a,w.b)<=dist(items[i-1].a,items[i-1].b)+1e-8)
    const cap=faces.find(f=>f.id===w.id)
    for(const p of wallCorners(w))assert(cap.v.some(q=>dist(p,q)<1e-8))
  }
  for(const p of ps)assert(faces.some(({v})=>v.some((a,i)=>edgeDistance(p,a,v[(i+1)%v.length])<(adatta ? .00500001 : 1e-8))))
  return walls
}

test('Testate oblique · due capi verticali non raddrizzano la parete né alterano lo spessore',()=>{
  const ps=loop([[0,0],[3,1],[3,1.2],[0,.2]])
  for(const a of [0,.41,1.22,2.7,-1.89]){
    const [w]=inspect(turn(ps,a),1)
    close(w.t,.6/Math.sqrt(10));close(dist(w.a,w.b),Math.sqrt(10))
    close(Math.abs(w.cutA),.1/Math.sqrt(10));close(w.cutA,w.cutB)
  }
})
test('Testate oblique · risvolti con spessori diversi, in entrambi i versi e con rotazione',()=>{
  for(const [ps,n] of [[contour,2],[two,3]]){
    for(let i=0;i<ps.length;i++){
      const points=turn(ps.slice(i).concat(ps.slice(0,i)),i*.54)
      const [w]=inspect(i%2?points.reverse():points,n)
      close(w.t,.23/Math.hypot(1,.2))
    }
  }
})
test('Testate oblique · un gradino con sperone e fianchi non appaiati richiede la rettifica',()=>{
  for(const a of [0,.3,Math.PI/2,1.98,-.84]){
    const ps=turn(stepped,a)
    assert.equal(risvolti(ps),null)
    const walls=inspect(ps,5,true)
    assert(walls.some(w=>Math.abs(w.t-.08)<1e-8))
    assert(walls.some(w=>Math.abs(w.t-.38)<1e-8))
    assert(dist(walls[0].a,walls[0].b)>2.7)
    inspect(ps.reverse(),5,true)
  }
})
test('Testate oblique · una rettifica millimetrica non apre fessure nel giunto',()=>{
  const sloping=loop([[0,0],[.35,0],[.35,.38],[2.6,1.08],[2.6,1.31],[0,.5]])
  const offset=structuredClone(contour)
  offset[3].y+=.002
  for(const ps of [sloping,offset]){
    assert.equal(risvolti(ps),null)
    const [a,b]=inspect(ps,2,true)
    assert(wallCorners(a).filter(p=>wallCorners(b).some(q=>dist(p,q)<1e-8)).length===2)
  }
})
test('Testate oblique · nessuna interpretazione di superfici ampie, cunei o contorni irregolari',()=>{
  const tilted=structuredClone(contour);tilted[0].z=1
  const excess=structuredClone(contour);excess[3].y+=.1
  for(const ps of [tilted,excess,[],[null,null,null,null],loop([[0,0],[5,1],[5,4],[0,3]]),
    loop([[0,0],[4,0],[4,.2],[.4,.2]]),loop([[0,0],[4,0],[3,.3],[0,.3]]),
    loop([[0,0],[4,0],[0,.2],[4,.2]]),loop([[0,0],[4,1],[4,1.03],[0,.03]])]){
    assert.equal(risvolti(ps,{adatta:true}),null)
  }
})
