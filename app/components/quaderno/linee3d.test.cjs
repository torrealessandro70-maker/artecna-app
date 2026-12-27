/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con node:test. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let view,model,compute,makeWall
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  view=await import(base+'view.js')
  model=await import(base+'project.js')
  ;({compute}=await import(base+'computo.js'))
  ;({makeWall}=await import(base+'geometry.js'))
})
const point=(x,y,z=0)=>({x,y,z})
const scene=(...items)=>({name:'Esempio',items})
const camera=(plan=false,az=.58,el=.52)=>view.camera(800,600,{plan,az,el,unit:100,center:point(0,0),dx:0,dy:0})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b)
const options={snap:true,ortho:false,step:.05}

test('Linee 3D · traccia aperta con vertice verticale e diagonale, riepilogo, computo e riapertura',()=>{
  const track=model.path([{x:0,y:0},point(0,0,2),point(3,0,6)])
  const drawing=scene(track)
  assert.equal(model.check(drawing),'')
  near(model.lineLength(track.points),7)
  near(compute(drawing).stats.paths,7)
  const restored=JSON.parse(JSON.stringify(drawing))
  assert.equal(model.check(restored),'')
  assert.deepEqual(restored.items[0].points,[{x:0,y:0},point(0,0,2),point(3,0,6)])
  assert.equal(model.check(scene(model.path([{x:0,y:0},{x:1,y:0}]))),'')
  for(const z of [0,201,null,'2',NaN,Infinity]){
    restored.items[0].points[1].z=z
    assert.match(model.check(restored),/Traccia non valida/)
  }
})

test('Linee 3D · copia, rotazione, scala e spostamento in altezza conservano l’originale',()=>{
  const track=model.path([point(0,0),point(0,0,2),point(3,0,6)])
  const [moved]=model.transform(model.fresh([track]),{z:1,angle:Math.PI/2,scale:2})
  assert.notEqual(track.id,moved.id)
  assert.deepEqual(moved.points.map(p=>p.z),[1,5,13])
  near(model.lineLength(moved.points),14)
  near(model.lineLength(track.points),7)
  assert.equal(model.check(scene(track,moved)),'')
  const face=model.surface([point(0,0,2),point(1,0,2),point(1,1,2)])
  assert.equal(face.z,2)
  assert.equal(model.check(scene(face)),'')
  assert.throws(()=>model.surface([point(0,0,2),point(1,0,2),point(1,1,3)]),/quota/)
})

test('Linee 3D · inferenza Z in salita e discesa, assi ruotati e vincolo esplicito',()=>{
  const a=point(1,.7,.5),axes={angle:.31,x:0,y:0}
  for(const az of [.58,1.3,2.4,-1.7]){
    const cam=camera(false,az)
    for(const z of [2.5,-1.5]){
      const p=cam.project(a.x,a.y,z)
      const inferred=view.lineCursor(p,cam,a,options,axes)
      assert.equal(inferred.axis,'Z')
      near(view.distance3(inferred,point(a.x,a.y,z)),0)
      const locked=view.lineCursor({...p,x:p.x+48},cam,a,{snap:false},axes,'Z')
      near(view.distance3(locked,inferred),0)
    }
    for(const name of ['X','Y']){
      const angle=axes.angle+(name==='X'?0:Math.PI/2)
      const target=point(a.x+2*Math.cos(angle),a.y+2*Math.sin(angle),a.z)
      const inferred=view.lineCursor(cam.project(target.x,target.y,target.z),cam,a,options,axes)
      assert.equal(inferred.axis,name)
      near(view.distance3(inferred,target),0)
    }
  }
})

test('Linee 3D · gli agganci mantengono le coordinate esatte e in pianta si conserva il piano corrente',()=>{
  const cam=camera(),plan=camera(true)
  const a=point(0,0,.7),b={...point(1,.3,1.23456),hint:'Vertice'}
  const p=cam.project(b.x,b.y,b.z)
  const snapped=view.lineCursor(p,cam,a,options,null,null,b)
  near(view.distance3(snapped,b),0)
  const linked=view.lineCursor(p,cam,a,options,null,'Z',b)
  near(view.distance3(linked,point(0,0,b.z)),0)
  const free=view.lineCursor(p,cam,a,{snap:false},null,null,b)
  near(free.z,a.z)
  const flat=view.lineCursor(plan.project(0,2),plan,a,options)
  assert.equal(flat.axis,'Y')
  near(view.distance3(flat,point(0,2,a.z)),0)
})

test('Linee 3D · inquadratura e selezione col puntatore seguono la quota dei vertici',()=>{
  const track=model.path([point(1,0,4),point(1,0,7)]),drawing=scene(track)
  const v={plan:false,az:.6,el:.55}
  view.fit(v,drawing,900,620)
  near(v.center.z,5.5)
  const cam=view.camera(900,620,v)
  assert.equal(view.linePick(cam,drawing,cam.project(1,0,5)),track.id)
  assert.equal(view.linePick(cam,drawing,cam.project(1,0,0)),null)
  const plan=camera(true)
  assert.equal(view.linePick(plan,drawing,plan.project(1,0)),track.id)
})

test('Selezione 3D · tracciati aperti interi verso destra, intersecati verso sinistra',()=>{
  const cam=camera(true)
  const first=model.path([point(-.3,0),point(.3,0)])
  const cross=model.path([point(-2,0),point(2,0)])
  const open=model.path([point(-2,-2),point(-2,2),point(2,2)])
  const diagonal=model.path([point(-2,-.4),point(.6,2)])
  const drawing=scene(first,cross,open,diagonal)
  const a=cam.project(-.5,-.5),b=cam.project(.5,.5)
  assert.deepEqual(view.boxKeys(drawing,cam,a,b),[first.id])
  assert.deepEqual(view.boxKeys(drawing,cam,b,a),[first.id,cross.id])
})

test('Selezione 3D · facce, quota e taglio dei muri in proiezione',()=>{
  const cam=camera(true)
  const face=model.surface([point(-1,-1),point(1,-1),point(1,1),point(-1,1)],1)
  assert.deepEqual(view.boxKeys(scene(face),cam,cam.project(.1,.1),cam.project(-.1,-.1)),[face.id])
  const iso=camera(false,0),wall=makeWall(point(-1,0),point(1,0),3,.2)
  const line=model.path([point(0,0,2),point(0,0,3)])
  const drawing=scene(line,wall)
  const a=iso.project(-1.2,-.3,1.5),b=iso.project(1.2,.3,0)
  assert.deepEqual(view.boxKeys(drawing,iso,a,b),[])
  assert.deepEqual(view.boxKeys(drawing,iso,a,b,{section:1}),[wall.id])
  assert.deepEqual(view.boxKeys(drawing,iso,b,a),[wall.id])
})

test('Linee 3D · tre guide locali nel disegno 3D, due in pianta, quota reale e selezione multipla',()=>{
  for(const plan of [true,false]){
    const cam=camera(plan)
    const labels=[],strokes=[]
    const ctx=new Proxy({
      measureText:()=>({width:12}),fillText:t=>labels.push(t),stroke(){strokes.push(this.strokeStyle)}
    },{get:(obj,key)=>key in obj?obj[key]:()=>{}})
    const track=model.path([point(-1,0,1),point(1,0,1)])
    const cursor=plan?point(2,0):point(0,0,2)
    view.overlays(ctx,cam,{draft:[point(0,0)],cursor,tool:'line',scene:scene(track),selection:new Set([track.id])})
    assert.equal(labels.filter(t=>t==='X').length,2)
    assert.equal(labels.filter(t=>t==='Y').length,2)
    assert.equal(labels.filter(t=>t==='Z').length,plan?0:2)
    assert.ok(labels.includes('200 cm'))
    assert.ok(strokes.includes('#d35b08'))
  }
})
