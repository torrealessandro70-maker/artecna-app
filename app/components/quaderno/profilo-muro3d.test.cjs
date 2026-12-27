/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let profiloMuro,makeWall,area,dist,validate,geometry
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({profiloMuro}=await import(dir+'profilo-muro.js'))
  ;({makeWall,area,dist,validate}=await import(dir+'geometry.js'))
  ;({geometry}=await import(dir+'render.js'))
})
const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<tol,a+' ≠ '+b)
const loop=coords=>coords.map(([x,y])=>({x,y}))
const rectangle=(w,t)=>loop([[0,0],[w,0],[w,t],[0,t]])
const rotate=(points,angle)=>points.map(({x,y})=>({
  x:5+x*Math.cos(angle)-y*Math.sin(angle),y:-7+x*Math.sin(angle)+y*Math.cos(angle)
}))
const len=w=>dist(w.a,w.b)
const tee=loop([[0,0],[4,0],[4,.3],[2,.3],[2,8],[1.9,8],[1.9,.3],[0,.3]])

function inside(ps,x,y){
  let a=ps.at(-1),hit=false
  for(const b of ps){
    if((a.y>y)!==(b.y>y)&&x<a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y))hit=!hit
    a=b
  }
  return hit
}

// Confronta la superficie disegnata anche dopo i raccordi del renderer.
// La griglia dei vertici include tutte le discontinuità di ogni rettangolo.
function checkFootprint(ps,n){
  const prev=structuredClone(ps)
  const walls=profiloMuro(ps)
  assert.deepEqual(ps,prev)
  assert.equal(walls.length,n)
  const scene={name:'Pianta',items:walls.map(w=>makeWall(w.a,w.b,2.8,w.t))}
  assert.equal(validate(scene),'')
  const {faces}=geometry({plan:true,az:0},scene,{})
  assert.equal(faces.length,n)
  near(faces.reduce((sum,f)=>sum+area(f.v),0),area(ps))
  const all=ps.concat(faces.flatMap(f=>f.v))
  const midpoints=k=>{
    const values=[...new Set(all.map(p=>Math.round(p[k]*1e8)/1e8))].sort((a,b)=>a-b)
    return values.slice(1).map((v,i)=>(values[i]+v)/2)
  }
  for(const x of midpoints('x'))for(const y of midpoints('y')){
    assert.equal(faces.filter(f=>inside(f.v,x,y)).length,Number(inside(ps,x,y)),'impronta in '+x+','+y)
  }
  return walls
}

test('Profilo muro · ricava asse e spessore anche con punti intermedi e chiusura ripetuta',()=>{
  const [w]=checkFootprint(loop([[0,0],[3,0],[5,0],[5,.24],[2,.24],[0,.24],[0,0]]),1)
  near(w.t,.24);near(w.a.x,0);near(w.b.x,5);near(w.a.y,.12);near(w.b.y,.12)
})
test('Profilo muro · preserva la posizione e la misura di un rettangolo ruotato',()=>{
  for(const angle of [0,.013,.59,Math.PI/2,1.9,-2.16]){
    const points=rotate(rectangle(7.23,.14),angle).reverse()
    const [w]=profiloMuro(points)
    const [a,b]=rotate(loop([[0,.07],[7.23,.07]]),angle)
    near(Math.min(dist(w.a,a)+dist(w.b,b),dist(w.a,b)+dist(w.b,a)),0)
    near(len(w),7.23);near(w.t,.14)
  }
})
test('Profilo muro · L e U a spessori diversi mantengono impronta e computo senza sovrapposizioni',()=>{
  const ell=loop([[0,0],[5,0],[5,.2],[.3,.2],[.3,3],[0,3]])
  const [a,b]=checkFootprint(ell,2)
  near(len(a),5);near(len(b),2.8);near(a.t,.2);near(b.t,.3)
  const u=loop([[0,0],[4,0],[4,.3],[.2,.3],[.2,3.8],[5,3.8],[5,4],[0,4]])
  checkFootprint(u,3);checkFootprint(u.reverse(),3)
})
test('Profilo muro · alla T il muro passante resta intero anche se il ramo è più lungo',()=>{
  const [branch,main]=checkFootprint(tee,2)
  near(len(main),4);near(main.t,.3);near(len(branch),7.7);near(branch.t,.1)
  near(branch.a.y,.3);near(branch.a.x,1.95)
  const w=makeWall(main.a,main.b,2.8,main.t)
  w.openings.push({id:'infisso',kind:'window',w:1.2,h:1.3,sill:.9,at:1.1})
  assert.equal(validate({name:'Con finestra',items:[w]}),'')
})
test('Profilo muro · mantiene le diramazioni di una E e di una croce anche in ordine inverso',()=>{
  const comb=loop([[0,0],[5,0],[5,.3],[3,.3],[3,4],[2.9,4],[2.9,.3],[2,.3],
    [2,4],[1.9,4],[1.9,.3],[.2,.3],[.2,3.8],[0,3.8]])
  const cross=loop([[0,2],[1,2],[1,0],[1.2,0],[1.2,2],[4,2],
    [4,2.1],[1.2,2.1],[1.2,4.2],[1,4.2],[1,2.1],[0,2.1]])
  for(const [ps,n] of [[comb,4],[cross,3]]){
    for(let i=0;i<ps.length;i++){
      const start=ps.slice(i).concat(ps.slice(0,i))
      if(i%2)start.reverse()
      checkFootprint(start,n)
      const walls=profiloMuro(rotate(start,.59))
      assert.equal(walls.length,n)
      near(walls.reduce((sum,w)=>sum+w.t*len(w),0),area(ps))
    }
  }
})
test('Profilo muro · limiti di Quaderno e tolleranza submillimetrica',()=>{
  for(const t of [.04,.8])near(profiloMuro(rotate(rectangle(3,t),.35))[0].t,t)
  const almost=rectangle(4,.25)
  almost[2].x-=.00004
  near(profiloMuro(almost)[0].t,.25)
  almost[2].x-=.001
  assert.throws(()=>profiloMuro(almost),/squadra/)
})
test('Profilo muro · esclude stanze piene, spessori fuori limite e profili non interpretabili',()=>{
  const tilted=rectangle(3,.2)
  tilted[2].z=2
  for(const points of [rectangle(4,5),rectangle(3,.039),rectangle(3,.801),rectangle(.095,.05),
    tilted,[],[null,null,null,null],loop([[0,0],[2,0],[2,1],[0,1],[0,.15],[1,.15],[1,0]]),
    loop([[0,0],[3,0],[1,0],[1,.2],[0,.2]]),loop([[0,0],[4,0],[3,.3],[0,.3]])]){
    assert.throws(()=>profiloMuro(points),/profilo/i)
  }
})
test('Profilo muro · una superficie larga resta tale anche con molte diramazioni sottili',()=>{
  const ps=[[0,0],[12,0],[12,1.3]]
  for(let i=11;i>0;i--)ps.push([i,1.3],[i,3],[i-.2,3],[i-.2,1.3])
  ps.push([0,1.3])
  assert.throws(()=>profiloMuro(rotate(loop(ps),.45)),/spessore/)
})

test('Profilo muro · due pieghe inclinate conservano spigoli e spessori anche in verso inverso',()=>{
  const axis=loop([[0,0],[4,0],[6,2],[6,5]])
  const items=axis.slice(1).map((b,i)=>makeWall(axis[i],b,2.8,[.2,.25,.15][i]))
  const [a,b,c]=geometry({plan:true,az:0},{items},{}).faces.map(f=>f.v)
  const ps=[a[0],a[1],b[1],c[1],c[2],c[3],b[3],a[3]]
  for(let i=0;i<ps.length;i++){
    const ring=ps.slice(i).concat(ps.slice(0,i))
    if(i%2)ring.reverse()
    const walls=checkFootprint(ring,3)
    for(const src of items){
      const copy=walls.find(w=>Math.abs(w.t-src.t)<1e-8)
      assert(copy)
      near(Math.min(dist(src.a,copy.a)+dist(src.b,copy.b),dist(src.a,copy.b)+dist(src.b,copy.a)),0)
    }
  }
  const altered=structuredClone(ps)
  altered[2].x+=.05
  assert.throws(()=>profiloMuro(altered,{adatta:true}))
})

test('Profilo muro · piccoli disallineamenti o smussi si correggono solo se richiesto',()=>{
  const uneven=structuredClone(tee)
  uneven[1].y=.003;uneven[4].x+=.002
  const chamfer=loop([[0,0],[3.997,0],[4,.003],[4,.25],[0,.25]])
  const skew=rectangle(4,.25)
  skew[2].x-=.001
  for(const [pts,n] of [[uneven,2],[chamfer,1],[skew,1]]){
    for(const angle of [0,.38,1.52]){
      const ps=rotate(pts,angle),before=structuredClone(ps)
      assert.throws(()=>profiloMuro(ps))
      const walls=profiloMuro(ps,{adatta:true})
      assert.deepEqual(ps,before)
      assert.equal(walls.length,n)
      const items=walls.map(w=>makeWall(w.a,w.b,2.8,w.t))
      const {faces}=geometry({plan:true,az:0},{items},{})
      assert.equal(validate({name:'Pareti adattate',items}),'')
      assert(Math.abs(faces.reduce((sum,f)=>sum+area(f.v),0)/area(ps)-1)<=.02)
      for(const p of ps)assert(faces.some(f=>f.v.some(v=>dist(p,v)<=.005+1e-8)))
    }
  }
})

test('Profilo muro · anche con adattamento restano esclusi grandi scarti, incroci e pavimenti',()=>{
  const excessive=rectangle(4,.2)
  excessive[2].x-=.014
  const largeLoss=loop([[0,0],[4,0],[4,.05],[3.999,.056],[3.998,.05],[0,.05]])
  const crossed=loop([[0,0],[4,0],[4,.2],[2,.2],[2,-.01],[1.99,-.01],[1.99,.2],[0,.2]])
  for(const ps of [excessive,largeLoss,crossed,rectangle(4,5),rectangle(4,.801),rectangle(4,.039)]){
    assert.throws(()=>profiloMuro(ps,{adatta:true}),/profilo/i)
  }
})
