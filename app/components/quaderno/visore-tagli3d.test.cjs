/* eslint-disable @typescript-eslint/no-require-imports -- suite di test Node CommonJS */
const test=require('node:test')
const assert=require('node:assert/strict')
const moduli=Promise.all([
  import('../../../public/quaderno-3d/v1/editor/visore-mondo.js'),
  import('../../../public/quaderno-3d/v1/editor/visore-ray.js')
])
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' ≠ '+b)
const parete=(options={})=>({
  id:'parete',kind:'wall',a:{x:1,y:2},b:{x:5,y:2},t:.2,h:2.8,
  z:.65,cutA:.24,cutB:-.16,material:'mattone',openings:[],...options
})

test('Visore · la sezione mantiene le testate oblique anche su pareti ruotate e rialzate',async()=>{
  const [{preparaMondo}]=await moduli
  for(const angle of [0,.38,Math.PI/2,Math.PI,4.7])for(const t of [.2,.45]){
    const c=Math.cos(angle),s=Math.sin(angle)
    const w=parete({b:{x:1+4*c,y:2+4*s},t,z:angle-2})
    const prev=structuredClone(w)
    const {triangles,box}=preparaMondo({items:[w]},{section:w.z+1.3})
    const corners=[[-.24,-t/2],[.24,t/2],[3.84,t/2],[4.16,-t/2]]
      .map(([x,y])=>[1+x*c-y*s,2+x*s+y*c])
    for(let i=0;i<2;i++){
      near(box.lo[i],Math.min(...corners.map(p=>p[i])))
      near(box.hi[i],Math.max(...corners.map(p=>p[i])))
    }
    near(box.lo[2],w.z);near(box.hi[2],w.z+w.h)
    const skin=triangles.filter(f=>f.mat.kind==='mattone')
    assert.equal(skin.length,12)
    const points=skin.flatMap(({a,u,v})=>[a,a.map((x,i)=>x+u[i]),a.map((x,i)=>x+v[i])])
    for(const [x,y] of corners)for(const z of [w.z,w.z+1.3])
      assert(points.some(p=>Math.hypot(p[0]-x,p[1]-y,p[2]-z)<1e-8))
    assert.deepEqual(w,prev)
  }
})

test('Cammina · il raggio intercetta la parte sporgente e non il lato arretrato',async()=>{
  const [,{creaMotore}]=await moduli
  const {cast}=creaMotore({items:[parete()]},{})
  const hit=(x,y)=>cast(x,y,1.3,1,0,0,2)
  near(hit(0,1.95).t,.88)
  near(hit(0,2.05).t,1.12)
  near(cast(6,1.95,1.3,-1,0,0,2).t,.92)
  near(cast(6,2.05,1.3,-1,0,0,2).t,1.08)
  assert.equal(cast(1.05,2.05,1.3,-1,0,0,1),null)
  assert.equal(cast(.95,1.95,1.3,-1,0,0,1).item.mat.kind,'mattone')
})

test('Visore · i tagli non deformano porte, vetri, telai o davanzali',async()=>{
  const [{preparaMondo}]=await moduli
  const openings=[
    {kind:'door',at:.74,w:1,h:2.1,sill:0},
    {kind:'window',at:3.34,w:1,h:1.3,sill:.85}
  ]
  const vani=w=>preparaMondo({items:[w]}).triangles.filter(f=>!['mattone','base'].includes(f.mat.kind))
  const originale=vani(parete({openings,cutA:undefined,cutB:undefined}))
  assert(originale.some(f=>f.mat.kind==='vetro'))
  assert(originale.some(f=>f.mat.kind==='noce'))
  assert.deepEqual(vani(parete({openings})),originale)
  assert.deepEqual(vani(parete({openings,cutB:0})),originale)
})
