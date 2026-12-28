/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let render,geometry,camera,creaMotore
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({render,geometry}=await import(dir+'render.js'))
  ;({camera}=await import(dir+'view.js'))
  ;({creaMotore}=await import(dir+'visore-ray.js'))
})
const finish={width:.6,height:.3,joint:.003,grout:'#ebebeb',angle:0,layout:'straight'}
const cladding={color:'#0000ff',material:'pv_gres_sabbia',finish,
  band:{height:1.2,upper:{color:'#ffffff',material:'intonaco'}}}
const hole={kind:'void',id:'foro',at:2,w:1,sill:.6,h:1.6}
const wall={kind:'wall',id:'w',a:{x:0,y:0},b:{x:4,y:0},t:.4,h:3,z:3.1,color:'#eeeedd',openings:[hole],
  coatings:{'side+':cladding,'side-':{color:'#00ff00'}}}
function draw(item=wall,opts={},az=.45,plan=false){
  const c=camera(960,720,{unit:130,plan,center:{x:2,y:0,z:item.z+1.5},az,el:.55,dx:0,dy:0})
  const lines=[],strokes=[],path=[]
  const ctx=new Proxy({globalAlpha:1,createLinearGradient:()=>({addColorStop(){}}),
    strokeRect(x,y,w,h){lines.push([w,h])},
    beginPath(){path.length=0},moveTo(x,y){path.push([x,y])},lineTo(x,y){path.push([x,y])},
    stroke(){if(this.strokeStyle==='#344658b5')strokes.push(...path)}
  },{get:(o,k)=>k in o?o[k]:()=>{}})
  const pick=render(ctx,{items:[item]},c,{grid:false,pickVoids:true,...opts})
  function hit(x,z,y=.2){
    const p=c.project(x,y,z+item.z)
    return [pick(p.x,p.y),pick.face(p.x,p.y,true),pick.band(p.x,p.y)]
  }
  return {hit,lines,strokes,c}
}

test('Fasce · nella vista 3D la quota parte dalla base e si selezionano due finiture sul medesimo fianco',()=>{
  const original=structuredClone(wall)
  const {hit,lines,c}=draw()
  assert.deepEqual(hit(1,1.19),['w','side+','lower'])
  assert.deepEqual(hit(1,1.21),['w','side+','upper'])
  assert.deepEqual(hit(2,.3),['w','side+','lower'])
  assert.deepEqual(hit(2,2.6),['w','side+','upper'])
  assert.deepEqual(hit(2,1.2,0),['foro',null,null])
  assert.deepEqual(hit(1,3,0),['w','top',null])
  assert.deepEqual(draw(wall,{},Math.PI+.45).hit(1,.8,-.2),['w','side-',null])
  assert.deepEqual(draw(wall,{},0,true).hit(1,0,.1),['w','side+',null])
  assert(lines.length&&lines.every(([w,h])=>w===.6&&h===.3))
  const model=i=>geometry(c,{items:[i]},{}).faces
  assert.deepEqual(model(wall),model({...wall,coatings:{}}))
  assert.deepEqual(wall,original)
})

test('Fasce · la linea resta visibile a parità di tinta, si interrompe al foro e rispetta la sezione',()=>{
  const upper={color:'#aabbcc'}
  const plain={...wall,coatings:{'side+':{...upper,band:{height:1.2,upper}}}}
  const {c,strokes}=draw(plain)
  for(const x of [0,1.5,2.5,4]){
    const p=c.project(x,.2,plain.z+1.2)
    assert(strokes.some(([u,v])=>Math.hypot(u-p.x,v-p.y)<1e-5))
  }
  assert.deepEqual(draw(wall,{section:wall.z+.8}).hit(1,.7),['w','side+','lower'])
  assert.deepEqual(draw(wall,{section:wall.z+.8}).hit(1,.8,0),['w','top',null])
  const ray=draw(wall,{xray:true})
  assert.equal(ray.lines.length,0)
  assert.deepEqual(ray.hit(1,1.9),['w','side+','upper'])
})

test('Fasce · il rendering distingue le altezze sui due fianchi senza creare ripiani nel muro',()=>{
  const back={color:'#00ff00',band:{height:1.9,upper:{color:'#ff0000',material:'pv_metro',finish:{...finish,width:.15,angle:90}}}}
  const w={...wall,coatings:{...wall.coatings,'side-':back}}
  const {cast}=creaMotore({items:[w]},{az:0,el:.7,direction:1,altitude:.6})
  const m=(h,side=1,x=1)=>cast(x,side,h+w.z,0,-side,0)?.item.mat
  assert.deepEqual(m(1.19).rgb,[0,0,1])
  assert.equal(m(1.19).sample.width,.6)
  assert.equal(m(1.21).kind,'intonaco')
  assert.deepEqual(m(1.8,-1).rgb,[0,1,0])
  assert.deepEqual(m(2,-1).rgb,[1,0,0])
  assert.equal(m(2,-1).sample.width,.15)
  assert.equal(m(2,-1).sample.angle,90)
  assert.equal(m(1.1,1,2),undefined)
  assert.equal(m(1.4,-1,2),undefined)
  assert(Math.abs(cast(1,0,w.z+.5,0,0,1).t-2.5)<1e-6)
})

test('Fasce · diagonale da A sul muro ruotato e rialzato, letture coerenti in 3D e nel visore',()=>{
  const length=Math.hypot(.5,1)
  const line={nx:-.5/length,nz:1/length,d:.4/length}
  const wallSide={color:'#0000ff',band:{line,upper:{color:'#ff0000'}}}
  const w={...wall,a:{x:2,y:-2},b:{x:2,y:2},cutA:.09,cutB:-.08,coatings:{'side+':wallSide}}
  const {c}=draw(w,{},Math.PI*1.5)
  const ctx=new Proxy({globalAlpha:1,createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>k in o?o[k]:()=>{}})
  const pick=render(ctx,{items:[w]},c,{grid:false,pickVoids:true})
  const {cast}=creaMotore({items:[w]},{az:0,el:.7,direction:1,altitude:.6})
  for(const [x,z,level] of [[.5,.57,'lower'],[.5,.73,'upper'],[3.5,2.1,'lower'],[3.5,2.2,'upper'],[2,1.3,null]]){
    const p=c.project(1.8,x-2,w.z+z),m=cast(.5,x-2,w.z+z,1,0,0)?.item.mat
    assert.equal(pick.band(p.x,p.y),level)
    assert.deepEqual(m?.rgb,level==='upper'?[1,0,0]:level==='lower'?[0,0,1]:undefined)
  }
})

test('Fasce · linea verticale con entrambi i versi e con taglio sopra la sommità del foro',()=>{
  for(const nx of [-1,1]){
    const line={nx,nz:0,d:2*nx}
    const side={...cladding,band:{line,upper:cladding.band.upper}}
    const w={...wall,coatings:{'side+':side}}
    const {hit}=draw(w,{section:w.z+2.7})
    const {cast}=creaMotore({items:[w]},{az:0,el:.7,direction:1,altitude:.6,section:w.z+2.7})
    for(const x of [1,1.85,2.15,3]){
      const high=nx*(x-2)>0
      assert.equal(hit(x,2.5)[2],high?'upper':'lower')
      assert.equal(cast(x,1,w.z+2.5,0,-1,0).item.mat.kind,high?'intonaco':'pietra')
    }
    assert.equal(hit(2,1,0)[2],null)
  }
})
