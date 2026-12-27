/* eslint-disable @typescript-eslint/no-require-imports -- Test CommonJS eseguiti da Node */
const {test} = require('node:test')
const assert = require('node:assert/strict')
const snap = import('../../../public/quaderno-3d/v1/editor/wall-snap.js')
const wall = (id,x,y,X,Y,t=.2,h=2.8) => ({
  kind:'wall', id, a:{x,y}, b:{x:X,y:Y}, t,h, openings:[]
})
const near = (a,b) => assert(Math.abs(a-b) < 1e-9, a+' ≠ '+b)

test('Snap muro · le due teste si fermano alle facce, non agli assi', async () => {
  const {wallSnap} = await snap
  const w = wall('w',0,0,2,0), right = wall('r',3,-1,3,2,.246), left = wall('l',-1,1,-1,-1,.3)
  const items = [w,right,left], before = structuredClone(items)
  const b = wallSnap(w,'b',2.9,items,.04)
  near(b.value,2.877)
  near(b.point.x,2.877)
  near(b.point.y,0)
  assert.equal(b.id,right.id)
  const a = wallSnap(w,'a',2.81,items,.05)
  near(a.value,2.85)
  near(a.point.x,-.85)
  assert.deepEqual(items,before)
})

test('Snap muro · spessore da entrambi i lati, anche con una testa perpendicolare', async () => {
  const {wallSnap} = await snap
  const w = wall('w',0,0,3,0)
  const up = wall('s',1,.4,4,.4,.15), down = wall('n',2,-3,2,-.25)
  const plus = wallSnap(w,'side+',.4,[up,down],.03)
  near(plus.value,.425)
  near(plus.point.y,.325)
  near(plus.point.x,2)
  const minus = wallSnap(w,'side-',.36,[up,down],.03)
  near(minus.value,.35)
  near(minus.point.y,-.25)
  near(minus.point.x,2)
  assert.equal(wallSnap(w,'side+',.805,[wall('far',0,.805,3,.805)],.1),null)
  near(wallSnap(w,'side+',.8,[wall('limit',0,.8,3,.8)],.1).value,.8)
})

test('Snap muro · primo contatto obliquo e invarianza rispetto a una rotazione', async () => {
  const {wallSnap} = await snap
  const w = wall('w',0,0,2,0), target = wall('t',2,-1,4,1)
  const x = 3-.1-.1*Math.SQRT2
  for (const angle of [0,Math.PI/2,1.18,Math.PI]) {
    const c = Math.cos(angle), s = Math.sin(angle)
    const rotate = p => ({x:10+c*p.x-s*p.y,y:-5+s*p.x+c*p.y})
    const turn = w => ({...w,a:rotate(w.a),b:rotate(w.b)})
    const hit = wallSnap(turn(w),'b',x+.01,[turn(target)],.02)
    const expected = rotate({x,y:-.1})
    near(hit.value,x)
    near(hit.point.x,expected.x)
    near(hit.point.y,expected.y)
  }
})

test('Snap muro · anche nel trascinamento rapido ci si ferma sul primo muro, senza agganci fantasma', async () => {
  const {wallSnap} = await snap
  const w = wall('w',0,0,2,0), nearWall = wall('near',2.55,-1,2.55,1)
  const farWall = wall('far',3,0,4,0)
  const items = [farWall,nearWall]
  near(wallSnap(w,'b',3,items,.05).value,2.45)
  near(wallSnap(w,'b',2.65,items,.05).value,2.45)
  assert.equal(wallSnap(w,'b',2.45,items,0),null)
  const flush = wall('flush',2,0,2.2,0)
  near(wallSnap(w,'b',2.02,[flush],.1).value,2)
  near(wallSnap(w,'b',3,[farWall,flush],.1).value,2)
  assert.equal(wallSnap(w,'b',1.98,[flush],.1),null)
  assert.equal(wallSnap(w,'b',3,[wall('offset',3,.201,4,.201),{kind:'floor'},w],.1),null)
  near(wallSnap(w,'b',3,[farWall],.05).value,3)
  near(wallSnap(w,'b',2.44,items,.05).value,2.45)
  near(wallSnap(w,'b',2.31,items,.02,2.5).value,2.45)
})

test('Snap muro · in altezza conta la quota vicina e solo dei muri adiacenti', async () => {
  const {wallSnap} = await snap
  const w = wall('w',0,0,2,0), east = wall('e',2.1,0,2.1,4,.2,3.126)
  const west = wall('o',0,0,0,-2,.2,3.1), far = wall('f',3,0,5,0,.2,3.13)
  const result = wallSnap(w,'top',3.13,[far,west,east],.1)
  near(result.value,3.126)
  near(result.point.z,3.126)
  near(result.point.x,2)
  assert.equal(result.id,east.id)
  assert.equal(wallSnap(w,'top',3.13,[far],.2),null)
  near(wallSnap(w,'top',2.48,[{...west,h:2.5}],.05).value,2.5)
})

test('Snap muro · si può rientrare a filo rispettando i vani esistenti', async () => {
  const {wallSnap} = await snap
  const w = wall('w',0,0,3,0), cross = wall('t',2.8,-1,2.8,1,.2,2)
  near(wallSnap(w,'b',2.72,[cross],.05).value,2.7)
  w.openings = [{at:2.4,w:.8,sill:0,h:2.1}]
  assert.equal(wallSnap(w,'b',2.72,[cross],.05),null)
  assert.equal(wallSnap(w,'top',2.01,[cross],.05),null)
  const reversed = {...w,a:w.b,b:w.a,openings:[{...w.openings[0],at:.6}]}
  assert.equal(wallSnap(reversed,'a',2.72,[cross],.05),null)
})

test('Snap muro · allinea il fianco al muro in prosecuzione con spessore diverso',async()=>{
  const {wallSnap}=await snap
  const w=wall('w',0,0,2,0), next=wall('s',4,0,2,0,.35)
  near(wallSnap(w,'side+',.266,[next],.02).value,.275)
  near(wallSnap(w,'side-',.28,[next],.02).value,.275)
  assert.equal(wallSnap(w,'side+',.266,[{...next,b:{x:2.5,y:0}}],.02),null)
  near(wallSnap(w,'side+',.61,[wall('p',1,.5,2,.5)],.02).value,.5)
})
