/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let misuraFaccia,makeWall,extrudePlane,geometry,camera
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({misuraFaccia}=await import(dir+'misura-faccia.js'))
  ;({makeWall}=await import(dir+'geometry.js'))
  ;({extrudePlane}=await import(dir+'kernel.js'))
  ;({geometry}=await import(dir+'render.js'))
  ;({camera}=await import(dir+'view.js'))
})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const pianta={plan:true,az:0,el:Math.PI/2}
const profilo=[{x:0,y:0},{x:3,y:0},{x:3,y:1},{x:1,y:1},{x:1,y:3},{x:0,y:3}]
function verifica(m,area,perimeter){
  assert.ok(m)
  near(m.area,area)
  near(m.perimeter,perimeter)
  assert.ok(m.points.every(p=>[p.x,p.y,p.z].every(Number.isFinite)))
}

test('Misura faccia · solido, faccia piana e pavimento rispettano la quota e il verso dello spessore',()=>{
  const item={kind:'solid',points:profilo,z:3,h:2}
  const top=misuraFaccia(item,1)
  verifica(top,5,12)
  assert.ok(top.points.every(p=>p.z===5))
  verifica(misuraFaccia(item,2),6,10)
  const floor={...item,kind:'floor',h:.2}
  verifica(misuraFaccia(floor,1),5,12)
  const bordo=misuraFaccia(floor,2)
  verifica(bordo,.6,6.4)
  assert.deepEqual([...new Set(bordo.points.map(p=>p.z))].sort(),[2.8,3])
  const flat={...item,h:0}
  verifica(misuraFaccia(flat,1),5,12)
  assert.equal(misuraFaccia(flat,2),null)
})

test('Misura faccia · i lati di solidi e pavimenti corrispondono agli indici del disegno in entrambi i versi',()=>{
  for(const kind of ['solid','floor'])for(const points of [profilo,[...profilo].reverse()]){
    const item={kind,id:'s',points,z:3,h:.25,color:'#dddddd'}
    const seen=new Set()
    for(const az of [.7,.7+Math.PI]){
      const c=camera(800,600,{plan:false,az,el:.35,unit:100,center:{x:1,y:1,z:3},dx:0,dy:0})
      for(const f of geometry(c,{items:[item]},{}).faces){
        if(f.faceIndex<2)continue
        seen.add(f.faceIndex)
        const m=misuraFaccia(item,f.faceIndex)
        const length=Math.hypot(f.v[1].x-f.v[0].x,f.v[1].y-f.v[0].y)
        verifica(m,length*item.h,2*(length+item.h))
        for(const p of f.v)assert.ok(m.points.some(q=>q.x===p.x&&q.y===p.y&&q.z===p.z))
      }
    }
    assert.equal(seen.size,points.length)
  }
})

test('Misura faccia · falda concava e solido estruso mantengono le misure 3D senza diagonali interne',()=>{
  // Il segmento (3,0,4) è lungo 5 m. La falda proiettata in pianta perde il 40% dell’area.
  const points=profilo.map(({x,y})=>({x:x*.6,y,z:2+x*.8}))
  const item={kind:'face',id:'falda',points,color:'#dddddd'}
  const {faces}=geometry(pianta,{items:[item]},{})
  assert.ok(faces.length>1)
  assert.ok(faces.every(f=>f.faceIndex===0))
  const m=misuraFaccia(item,faces[0].faceIndex)
  verifica(m,5,12)
  assert.deepEqual(m.points,points)
  const mesh=extrudePlane(item,.25)
  verifica(misuraFaccia(mesh,1),5,12)
  verifica(misuraFaccia(mesh,2),.75,6.5)
})

test('Misura faccia · ciascun fianco del muro obliquo detrae i vani una volta e conserva il contorno esterno',()=>{
  const wall=makeWall({x:1,y:-1},{x:4,y:3},3,.2)
  Object.assign(wall,{cutA:.1,cutB:-.05,z:3})
  wall.openings.push({id:'f',kind:'window',at:3.5,w:1.2,h:1.35,sill:.9},
    {id:'p',kind:'door',at:1,w:.9,h:2.1,sill:0})
  const scene={items:[wall]},initial=structuredClone(scene)
  for(const [fi,length,az] of [['side+',4.85,0],['side-',5.15,Math.PI]]){
    const c=camera(800,600,{plan:false,az,el:.35,unit:100,center:{x:2,y:1,z:4},dx:0,dy:0})
    const fragments=geometry(c,scene,{}).faces.filter(f=>f.faceIndex===fi)
    assert.ok(fragments.length>1)
    const m=misuraFaccia(wall,fragments[0].faceIndex,scene)
    near(m.grossArea,length*3)
    near(m.openingsArea,1.2*1.35+.9*2.1)
    verifica(m,length*3-m.openingsArea,2*(length+3))
    assert.ok(m.points.every(p=>p.z===3||p.z===6))
  }
  const a=Math.hypot(.2,.2),b=Math.hypot(.2,.1)
  verifica(misuraFaccia(wall,'a',scene),a*3,2*(a+3))
  verifica(misuraFaccia(wall,'b',scene),b*3,2*(b+3))
  verifica(misuraFaccia(wall,'top',scene),1,10+a+b)
  assert.deepEqual(scene,initial)
})

test('Misura faccia · i raccordi automatici coincidono con gli spigoli disegnati e rispettano il piano',()=>{
  const wall=makeWall({x:0,y:0},{x:5,y:0},3,.2)
  const next=makeWall({x:5,y:0},{x:5,y:3},3,.3)
  const scene={items:[wall,next]}
  const cap=geometry(pianta,scene,{}).faces.find(f=>f.id===wall.id&&f.faceIndex==='top')
  assert.deepEqual(misuraFaccia(wall,'top',scene).points,cap.v.map(({x,y,z})=>({x,y,z})))
  verifica(misuraFaccia(wall,'side+',scene),4.85*3,2*(4.85+3))
  verifica(misuraFaccia(wall,'side-',scene),5.15*3,2*(5.15+3))
  next.z=3
  verifica(misuraFaccia(wall,'side+',scene),15,16)
})

test('Misura faccia · i vani alle estremità o a tutta altezza incidono sulle sole facce attraversate',()=>{
  const wall=makeWall({x:0,y:0},{x:5,y:0},3,.2)
  wall.openings.push({kind:'door',at:.5,w:1,h:2,sill:0},{kind:'window',at:3,w:1.5,h:2,sill:1})
  verifica(misuraFaccia(wall,'a'),.2,6.4)
  verifica(misuraFaccia(wall,'b'),.6,6.4)
  verifica(misuraFaccia(wall,'top'),.7,10.4)
})

test('Misura faccia · niente misure sui piani di sezione, sui percorsi o su indici inesistenti',()=>{
  const wall=makeWall({x:0,y:0},{x:5,y:0},3,.2)
  const solid={id:'s',kind:'solid',points:profilo,z:0,h:2}
  const scene={items:[wall,solid]}
  const {faces}=geometry(pianta,scene,{section:1})
  assert.equal(faces.length,2)
  for(const f of faces){
    assert.equal(f.faceIndex,null)
    assert.equal(misuraFaccia(scene.items.find(i=>i.id===f.id),f.faceIndex,scene),null)
  }
  for(const [item,fi] of [[wall,0],[solid,99],[solid,'1'],[{kind:'path',points:profilo},0],[null,0]])
    assert.equal(misuraFaccia(item,fi),null)
})
