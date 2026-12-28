/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let campionePosa,disegnaFinitura,rivestimenti,render,camera,creaMotore,preparaMondo
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({campionePosa,disegnaFinitura,rivestimenti}=await import(dir+'texture-superfici.js'))
  ;({render}=await import(dir+'render.js'))
  ;({camera}=await import(dir+'view.js'))
  ;({creaMotore}=await import(dir+'visore-ray.js'))
  ;({preparaMondo}=await import(dir+'visore-mondo.js'))
})
const finish={width:1,height:.5,joint:.04,grout:'#ff0000',angle:0,layout:'straight'}
const floor={kind:'floor',id:'p',z:0,h:.08,color:'#333399',material:'pv_gres_sabbia',
  points:[{x:0,y:0},{x:4,y:0},{x:4,y:3},{x:0,y:3}],finish}
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
function canvas(){
  const lines=[],starts=[],angles=[]
  const ctx=new Proxy({lines,starts,angles,globalAlpha:1,
    createLinearGradient:()=>({addColorStop(){}}),
    rotate:r=>angles.push(r),translate:(x,y)=>starts.push([x,y]),
    strokeRect(x,y,w,h){lines.push([w,h,this.strokeStyle,this.lineWidth])}
  },{get:(o,k)=>k in o?o[k]:()=>{}})
  return ctx
}

test('Posa · catalogo immutato e orientamento indipendente per elemento',()=>{
  const key='pv_gres_sabbia',original=structuredClone(rivestimenti.get(key))
  const s=campionePosa(key,{...finish,angle:90})
  near(s.width,1);near(s.height,.5);near(s.sin,1);near(s.cos,0)
  assert.deepEqual(campionePosa(key),original)
  for(const key of ['intonaco','cemento','erba','vetro','metallo','pv_microcemento']){
    assert.equal(campionePosa(key,{...finish,layout:'original',joint:0}).layout,'plain')
    assert.equal(campionePosa(key,{...finish,layout:'original'}).layout,'straight')
  }
  assert.equal(campionePosa('pv_cotto_esagono',{...finish,layout:'original'}).layout,'hex')
})

test('Posa · passo metrico, sfalsamento, fuga e spina in anteprima',()=>{
  for(const [layout,offset] of [['straight',0],['half',.5],['third',1/3]]){
    const ctx=canvas()
    disegnaFinitura(ctx,120,campionePosa('pietra',{...finish,layout}),0,2,0,1)
    assert(ctx.starts.some(([x,y])=>y===.5&&x===offset))
    assert(ctx.lines.length>=4)
    for(const l of ctx.lines)assert.deepEqual(l,[1,.5,'#ff0000',.04])
  }
  const ctx=canvas()
  disegnaFinitura(ctx,120,campionePosa('rovere',{...finish,layout:'herringbone',joint:0}),-2,2,-2,2)
  near(ctx.angles[0],-Math.PI/4)
  assert(ctx.angles.includes(Math.PI/2))
  assert.equal(ctx.lines.length,0)
})

test('Posa · il disegno dei giunti segue il pavimento e i muri senza variare sagoma o selezione',()=>{
  const wall={kind:'wall',id:'m',a:{x:0,y:0},b:{x:4,y:0},h:3,t:.15,color:'#dedede',openings:[],
    material:'pv_calacatta_oro',finish:{...finish,width:.9,angle:90}}
  const scene={items:[floor,wall]},original=structuredClone(scene)
  for(const plan of [true,false]){
    const cam=camera(960,720,{unit:110,plan,center:{x:2,y:1,z:1},az:.25,el:.8,dx:0,dy:0})
    const ctx=canvas(),hits=render(ctx,scene,cam,{grid:false})
    assert(ctx.lines.some(([w])=>w===1))
    assert(ctx.lines.some(([w])=>w===.9))
    assert(ctx.angles.includes(Math.PI/2))
    const plain={items:scene.items.map(i=>({...i,finish:undefined}))}
    const old=render(canvas(),plain,cam,{grid:false})
    for(let x=100;x<900;x+=25)for(let y=100;y<700;y+=25){
      assert.equal(hits(x,y),old(x,y))
      assert.equal(hits.face(x,y),old.face(x,y))
    }
    const xray=canvas()
    render(xray,scene,cam,{grid:false,xray:true})
    assert.equal(xray.lines.length,0)
  }
  assert.deepEqual(scene,original)
})

test('Posa · visore, colore del giunto su coordinate note anche dopo rotazione e sfalsamento',()=>{
  const cfg={az:0,el:Math.PI/2,ortho:true,span:1,direction:1,light:1,altitude:.6,sky:1,shadows:false}
  function grout(x,y,overrides){
    const scene={items:[{...floor,finish:{...finish,...overrides}}]}
    const engine=creaMotore(scene,{...cfg,target:[x,y,0]})
    const [red,,blue]=engine.rows(1,1,0,1,1,0)
    return red>blue
  }
  assert(grout(1,.62))
  assert(!grout(.97,.62))
  assert(!grout(1,.62,{joint:0}))
  assert(!grout(.5,.62))
  assert(grout(.5,.62,{angle:90}))
  assert(grout(.5,.62,{layout:'half'}))
  assert(grout(1/3,.62,{layout:'third'}))
  assert(grout(Math.SQRT1_2,Math.SQRT1_2,{layout:'herringbone'}))
  assert(!grout(Math.SQRT1_2+.05,Math.SQRT1_2,{layout:'herringbone'}))
  const triangles=preparaMondo({items:[floor]}).triangles
  assert.deepEqual(triangles.find(t=>t.mat.sample)?.mat.sample.jointRGB,[1,0,0])
})
