/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con node:test. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let prepareParallel,camera,path,closedLine,check,makeWall
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({prepareParallel}=await import(base+'parallel.js'))
  ;({camera}=await import(base+'view.js'))
  ;({path,closedLine,check}=await import(base+'project.js'))
  ;({makeWall}=await import(base+'geometry.js'))
})
const point=(x,y,z=0)=>({x,y,z})
const view=(plan=true,az=.53)=>camera(800,600,{plan,az,el:.47,unit:64,dx:37,dy:-58,center:point(1,-2,.8)})
const near=(x,y)=>assert(Math.abs(x-y)<1e-7,x+' ≠ '+y)
const valid=(...items)=>assert.equal(check({name:'Parallela',items}),'')
function same(points,expected){
  assert.equal(points.length,expected.length)
  points.forEach(({x,y,z=0},i)=>{
    const [a,b,c=0]=expected[i]
    near(x,a);near(y,b);near(z,c)
  })
}

test('Parallela · scelta visiva sui due lati di un segmento, sorgente e anteprime indipendenti',()=>{
  const line=path([point(1,2),point(5,2)]),cam=view()
  line.color='#445566'
  const original=structuredClone(line),place=prepareParallel(line,cam)
  const left=place(cam.project(3,1),.2),right=place(cam.project(3,3),.2)
  assert.equal(left.hint,'Sinistra');assert.equal(right.hint,'Destra')
  assert.equal(left.item.color,line.color)
  same(left.item.points,[[1,1.8],[5,1.8]])
  same(right.item.points,[[1,2.2],[5,2.2]])
  const third=place(cam.project(4,3),.2).item
  valid(line,left.item,right.item,third)
  third.points[0].y=19
  same(place(cam.project(4,3),.2).item.points,[[1,2.2],[5,2.2]])
  same(place(cam.project(4,3),.65).item.points,[[1,2.65],[5,2.65]])
  assert.deepEqual(line,original)
})

test('Parallela · muro obliquo con vano, distanza fra assi e nuovi identificativi',()=>{
  const cam=view(false),wall=makeWall(point(0,0),point(3,4),2.7,.3)
  wall.openings.push({id:'foro',kind:'window',at:2,w:1.2,h:1.3,sill:.9})
  const original=structuredClone(wall)
  const {item,hint}=prepareParallel(wall,cam)(cam.project(0,3),.5)
  assert.equal(hint,'Destra')
  same([item.a,item.b],[[-.4,.3],[2.6,4.3]])
  assert.equal(item.t,.3);assert.equal(item.h,2.7)
  assert.notEqual(item.openings[0].id,'foro')
  assert.deepEqual({...item.openings[0],id:'foro'},original.openings[0])
  assert.deepEqual(wall,original);valid(wall,item)
})

test('Parallela · raccordi, primo tratto collineare e scelta sul segmento più vicino in 3D',()=>{
  const cam=view(false)
  const poly=path([point(0,0,2),point(1,0,2),point(4,0,2),point(4,3,2)])
  const place=prepareParallel(poly,cam)
  const left=place(cam.project(4.5,2,2),.4),right=place(cam.project(3.5,2,2),.4)
  assert.equal(left.hint,'Sinistra');assert.equal(right.hint,'Destra')
  same(left.item.points,[[0,-.4,2],[1,-.4,2],[4.4,-.4,2],[4.4,3,2]])
  same(right.item.points,[[0,.4,2],[1,.4,2],[3.6,.4,2],[3.6,3,2]])
  valid(poly,left.item,right.item)
})

test('Parallela · contorno in quota su piano superiore del solido e pavimento, nei due versi',()=>{
  const cam=view(false),pts=[{x:0,y:0},{x:4,y:0},{x:4,y:3},{x:0,y:3}]
  for(const kind of ['solid','floor'])for(const reverse of [false,true]){
    const src={kind,id:'base',color:'#abcdef',points:reverse?[...pts].reverse():pts,z:1.5,h:2}
    const top=kind==='solid'?3.5:1.5
    const place=prepareParallel(src,cam)
    for(const d of [.25,-.25]){
      const {item,hint}=place(cam.project(2,d>0?.25:-.25,top),.25)
      assert.equal(hint,d>0?'Interno':'Esterno')
      const expected=[[d,d,top],[4-d,d,top],[4-d,3-d,top],[d,3-d,top]]
      if(reverse)expected.reverse()
      same(item.points,[...expected,expected[0]])
      valid(src,item)
    }
    assert.throws(()=>place(cam.project(2,1.5,top),1.6))
  }
})

test('Parallela · scelta esterna nella rientranza di un percorso chiuso concavo',()=>{
  const cam=view()
  const src=path([[0,0],[4,0],[4,1],[1,1],[1,4],[0,4],[0,0]].map(([x,y])=>point(x,y,1)))
  const {item,hint}=prepareParallel(src,cam)(cam.project(2,2,1),.1)
  assert.equal(hint,'Esterno')
  same(item.points,[[-.1,-.1,1],[4.1,-.1,1],[4.1,1.1,1],[1.1,1.1,1],[1.1,4.1,1],[-.1,4.1,1],[-.1,-.1,1]])
  valid(src,item)
})

test('Parallela · faccia verticale e percorso aperto osservati dai due lati',()=>{
  const vertices=[point(0,1,1),point(4,1,1),point(4,1,4),point(0,1,4)]
  const face=closedLine(vertices),line=path(vertices.slice(0,3))
  for(const az of [.32,Math.PI+.32]){
    const cam=view(false,az),target=cam.project(2,1,1.4)
    const closed=prepareParallel(face,cam)(target,.2),open=prepareParallel(line,cam)(target,.2)
    assert.equal(closed.hint,'Interno');assert.equal(open.hint,az>3?'Destra':'Sinistra')
    same(closed.item.points,[[.2,1,1.2],[3.8,1,1.2],[3.8,1,3.8],[.2,1,3.8],[.2,1,1.2]])
    same(open.item.points,[[0,1,1.2],[3.8,1,1.2],[3.8,1,4]])
    valid(face,line,closed.item,open.item)
  }
  assert.throws(()=>prepareParallel(face,view()),/Orbita/)
  assert.throws(()=>prepareParallel(face,view(false,Math.PI/2)),/Orbita/)
})

test('Parallela · verticale isolata traslata in orizzontale, lunghezza invariata',()=>{
  const cam=view(false,.42),line=path([point(0,0),point(0,0,3)])
  const right=cam.project(0,0,1.5);right.x+=20
  const {item,hint}=prepareParallel(line,cam)(right,.4)
  assert.equal(hint,'Destra')
  const x=.4*Math.cos(cam.az),y=-.4*Math.sin(cam.az)
  same(item.points,[[x,y],[x,y,3]])
  valid(line,item)
  assert.throws(()=>prepareParallel(line,view()),/Orbita/)
})

test('Parallela · piano inclinato, distanze nello spazio e quote esatte',()=>{
  const cam=view(false),face=closedLine([point(0,0),point(3,0,4),point(3,3,4),point(0,3)])
  const {item}=prepareParallel(face,cam)(cam.project(1.5,1.5,2),.5)
  same(item.points,[[.3,.5,.4],[2.7,.5,3.6],[2.7,2.5,3.6],[.3,2.5,.4],[.3,.5,.4]])
  valid(face,item)
})

test('Parallela · rifiuta lati ambigui, percorsi non planari, incroci e inversioni',()=>{
  const cam=view(),a=point(0,0),b=point(3,0),c=point(3,2)
  const prepare=points=>prepareParallel(path(points),cam)
  for(const pts of [[a],[a,a],[a,b,point(1,0)],[a,b,c,point(0,2,1)],[a,c,b,point(0,2)]])
    assert.throws(()=>prepare(pts))
  assert.throws(()=>prepareParallel({kind:'mesh'},cam))
  const place=prepare([a,b,c])
  for(const d of [NaN,Infinity,-.2,0,2,3])assert.throws(()=>place(cam.project(1,.5),d))
  assert.throws(()=>place(cam.project(1,0),.2))
  assert.throws(()=>place({x:NaN,y:0},.2))
  assert.throws(()=>place(cam.project(1,-1),201))
  const u=prepare([a,b,c,point(0,2)])
  assert.throws(()=>u(cam.project(1,.2),1.3))
})
