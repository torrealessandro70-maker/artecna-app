/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let wallAxisPoints,joinWallAxes,makeWall,validate,geometry,dist
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({wallAxisPoints,joinWallAxes}=await import(dir+'wall-side.js'))
  ;({makeWall,validate,dist}=await import(dir+'geometry.js'))
  ;({geometry}=await import(dir+'render.js'))
})
const p=(x,y)=>({x,y})
const near=(a,b)=>assert.ok(dist(a,b)<1e-8,JSON.stringify([a,b]))
function wall(start,end,side='right',t=.2){
  const {a,b}=wallAxisPoints(start,end,t,side)
  return makeWall(a,b,2.8,t)
}
const footprints=items=>geometry({plan:true,az:0,el:Math.PI/2},{items},{}).shadows.map(s=>s.v)

test('Muro · Orto è accanto a Destra e indipendente dal lato selezionato',async()=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'window')
  try{
    globalThis.window={addEventListener(){}}
    const {wallControls,markup,orthoButton}=await import('../../../public/quaderno-3d/v1/editor/panel.js')
    assert.ok(markup().includes(orthoButton))
    for(const side of ['left','center','right']){
      const buttons=wallControls(side).match(/<button\b[^>]*>.*?<\/button>/g)
      assert.equal(buttons.length,4)
      const sides=buttons.slice(0,3)
      assert.deepEqual(sides.map(b=>b.match(/data-wall-side="(\w+)"/)[1]),['left','center','right'])
      assert.deepEqual(sides.filter(b=>b.includes('aria-pressed="true"')),sides.filter(b=>b.includes('data-wall-side="'+side+'"')))
      assert.equal(buttons[3],orthoButton)
      assert.match(buttons[3],/data-act="ortho".*F8.*<span>Orto<\/span>/)
    }
  }finally{
    if(prior)Object.defineProperty(globalThis,'window',prior)
    else delete globalThis.window
  }
})

test('Muro • destra e sinistra seguono il verso del tratto in pianta',()=>{
  const a=Object.freeze(p(0,0)),b=Object.freeze(p(4,0))
  const axis=wallAxisPoints(a,b,.2)
  assert.deepEqual(axis,{a,b})
  assert.notEqual(axis.a,a)
  assert.deepEqual(wallAxisPoints(a,b,.2,'right'),{a:p(0,.1),b:p(4,.1)})
  assert.deepEqual(wallAxisPoints(a,b,.2,'left'),{a:p(0,-.1),b:p(4,-.1)})
  assert.deepEqual(wallAxisPoints(b,a,.2,'right'),{a:p(4,-.1),b:p(0,-.1)})
  near(wallAxisPoints(a,p(3,4),.2,'right').b,p(2.92,4.06))
  near(wallAxisPoints(a,p(0,4),.2,'left').a,p(.1,0))
  assert.deepEqual(wallAxisPoints(a,a,.2,'right'),{a,b:a})
})

for(const side of ['right','left']){
  test('Muro • chiusura del rettangolo sul filo '+(side==='right'?'esterno':'interno'),()=>{
    const corners=[p(0,0),p(4,0),p(4,3),p(0,3)]
    const items=corners.map((a,i)=>wall(a,corners[(i+1)%4],side))
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      assert.equal(joinWallAxes(items[i],items[j],corners[j]),true)
      assert.deepEqual(items[i].b,items[j].a)
      assert.notEqual(items[i].b,items[j].a)
    }
    assert.equal(validate({name:'Perimetro',items}),'')
    const margin=side==='right'?.1:-.1
    near(items[0].a,p(margin,margin))
    near(items[1].b,p(4-margin,3-margin))
    const faces=footprints(items)
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      near(faces[i][1],faces[j][0])
      near(faces[i][2],faces[j][3])
      near(faces[i][side==='right'?1:2],corners[j])
    }
  })
}

test('Muro • giunto obliquo fra spessori diversi, senza modificare gli altri estremi',()=>{
  for(const side of ['right','left']){
    const pivot=Object.freeze(p(3,0))
    const a=wall(p(0,0),pivot,side,.16),b=wall(pivot,p(4,-2),side,.28)
    const outerA=a.a,outerB=b.b,oldA=Object.freeze(a.b),oldB=Object.freeze(b.a)
    assert.equal(joinWallAxes(a,b,pivot),true)
    assert.equal(a.a,outerA)
    assert.equal(b.b,outerB)
    assert.notEqual(a.b,oldA)
    assert.notEqual(b.a,oldB)
    const [first,second]=footprints([a,b])
    near(first[1],second[0])
    near(first[2],second[3])
    near(first[side==='right'?1:2],pivot)
  }
})

test('Muro • assi centrali, prosecuzione rettilinea e cambio di spessore senza deriva',()=>{
  const pivot=p(3,0)
  const first=wall(p(0,0),pivot),second=wall(pivot,p(4,0))
  assert.equal(joinWallAxes(first,second,pivot),true)
  const wider=wall(pivot,p(4,0),'right',.3)
  const original=structuredClone([first,wider])
  assert.equal(joinWallAxes(first,wider,pivot),false)
  assert.deepEqual([first,wider],original)
  const a=wall(p(0,0),pivot,'center'),b=wall(pivot,p(3,2),'center')
  assert.equal(joinWallAxes(a,b,pivot),true)
  near(a.b,pivot)
  near(b.a,pivot)
})

test('Muro • nessun raccordo parziale, inversione, uscita dai limiti o spostamento dei vani',()=>{
  const start=p(-2,0),pivot=p(0,0)
  const a=wall(start,pivot),b=wall(pivot,p(0,2))
  const outside=p(200,0)
  for(const [prev,next,at=pivot] of [
    [a,wall(pivot,start)],
    [a,wall(pivot,p(-3,.01))],
    [a,wall(pivot,p(-3,.55))],
    [a,wall(pivot,p(0,.12))],
    [wall(p(-.11,0),pivot),b],
    [wall(p(-.2,0),pivot,'right',.4),wall(pivot,p(0,2),'right',.6)],
    [a,wall(pivot,p(0,2),'left')],
    [a,b,p(.01,0)],
    [{...a,openings:[{at:1,w:.9}]},b],
    [wall(p(199,0),outside),wall(outside,p(200,-1)),outside]
  ]){
    const original=structuredClone([prev,next])
    assert.equal(joinWallAxes(prev,next,at),false)
    assert.deepEqual([prev,next],original)
  }
})

test('Muro · vertici reali interni ed esterni con zoom e traslazione, proiezione della quota',async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  const {wallTarget}=await import(base+'agganci.js')
  const {camera}=await import(base+'view.js')
  const {makeRoom}=await import(base+'geometry.js')
  const room=makeRoom(p(0,0),p(4,3),2.75,.2)
  for(const plan of [true,false])for(const unit of [65,175]){
    const cam=camera(1200,850,{az:.59,el:.55,plan,unit,dx:50,dy:-30,center:{x:2,y:1,z:1.3}})
    for(const a of [p(0,0),p(-.2,-.2),p(4,3),p(4.2,3.2)]){
      const q=cam.project(a.x,a.y,2.75),hit=wallTarget(p(q.x+1,q.y-1),cam,{items:room},{cut:false})
      assert.equal(hit?.hint,'Vertice')
      near(hit,a)
      assert.equal(hit.raised?.z,plan?undefined:2.75)
    }
  }
})
