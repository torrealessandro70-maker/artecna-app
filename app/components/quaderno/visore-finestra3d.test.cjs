/* eslint-disable @typescript-eslint/no-require-imports -- test Node CommonJS */
const test=require('node:test')
const assert=require('node:assert/strict')
const dir='../../../public/quaderno-3d/v1/editor/'
const moduli=Promise.all(['finestre','render','view','visore-mondo','visore-ray'].map(k=>import(dir+k+'.js')))
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' ≠ '+b)
const parete=(opening,props={})=>({
  id:'m',kind:'wall',a:{x:0,y:0},b:{x:8,y:0},t:.22,h:7,z:.4,material:'mattone',
  cutA:.12,cutB:-.06,openings:[{id:'f',kind:'window',at:4,...opening}],...props
})
const vista={plan:false,az:.35,el:.4,center:{x:4,y:0,z:2},unit:200,dx:0,dy:0}

test('Finestre · i vetri dei modelli di libreria rimangono nel vano anche in sezione',async()=>{
  const [{finestre,finestraNelMuro},{geometry},{camera},{preparaMondo}]=await moduli
  for(const m of finestre.values()){
    const w=parete(finestraNelMuro(m.key,m)),scene={items:[w]}
    const initial=structuredClone(scene)
    for(const fraction of [-.01,.5,1.1]){
      const base=w.z+m.z,section=base+fraction*m.h
      const {faces}=geometry(camera(1024,800,vista),scene,{section})
      const panes=faces.filter(f=>f.material==='vetro')
      const {triangles}=preparaMondo(scene,{section})
      const glass=triangles.filter(t=>t.mat.kind==='vetro')
      assert.equal(glass.length,2*panes.length,m.key)
      if(fraction>1)assert.equal(panes.length,m.cols*m.rows,m.key)
      if(fraction<0)assert.equal(panes.length,0)
      assert.ok(triangles.every(t=>t.mat.kind==='base'||t.hi[2]<=section+1e-7))
      assert.ok(panes.every(f=>f.id==='f'&&f.v.every(p=>p.z>=base&&p.z<=section+1e-7)))
    }
    assert.deepEqual(scene,initial)
  }
})

test('Finestre · sotto il davanzale e sopra il vano rimane muratura, le ante lasciano passare luce',async()=>{
  const [{finestre,finestraNelMuro},,,,{creaMotore}]=await moduli
  const m=finestre.get('ed-finestra-due'),w=parete(finestraNelMuro(m.key,m))
  const {cast}=creaMotore({items:[w]},vista)
  for(const sign of [-1,1]){
    const beam=(x,h,shadow=false)=>cast(x,sign,w.z+h,0,-sign,0,2,shadow)
    for(const x of [3.7,4.3]){
      assert.equal(beam(x,.5).item.mat.kind,'mattone')
      assert.equal(beam(x,1.6).item.mat.kind,'vetro')
      assert.equal(beam(x,1.6,true),null)
      assert.equal(beam(x,2.4).item.mat.kind,'mattone')
    }
    assert.equal(beam(4,1.8).item.mat.kind,m.mat)
  }
  assert.equal(cast(4,1,w.z+m.z+m.h*.45,0,-1,0,2).item.mat.kind,'metallo')
})

test('Finestre · il vetro vasistas ruota con il muro e mantiene la propria inclinazione al taglio',async()=>{
  const [{finestre,finestraNelMuro},,,,{creaMotore}]=await moduli
  const m=finestre.get('ed-finestra-vasistas')
  const w=parete(finestraNelMuro(m.key,m),{b:{x:0,y:8}}),base=w.z+m.z
  const beam=(level,section)=>creaMotore({items:[w]},{...vista,section}).cast(-1,4,base+level*m.h,1,0,0,2)
  const below=beam(.25),above=beam(.75)
  assert.equal(below.item.mat.kind,'vetro')
  assert.equal(above.item.mat.kind,'vetro')
  assert.ok(below.t>1&&above.t<1)
  const cut=base+.5*m.h
  near(beam(.25,cut).t,below.t)
  assert.equal(beam(.75,cut),null)
})

test('Finestre · telaio e vetro si selezionano insieme, anche da lontano e a opacità zero',async()=>{
  const [{finestre,finestraNelMuro},{render},{camera}]=await moduli
  const m=finestre.get('ed-finestra-due'),w=parete(finestraNelMuro(m.key,m))
  const stack=[],ctx={globalAlpha:1,beginPath(){},closePath(){},clip(){},transform(){},moveTo(){},lineTo(){},
    setLineDash(){},fill(){},stroke(){},fillRect(){},createLinearGradient(){return {addColorStop(){}}},
    save(){stack.push(this.globalAlpha)},restore(){this.globalAlpha=stack.pop()}}
  for(const plan of [true,false])for(const unit of [40,200])for(const opacity of [100,42,0]){
    w.openings[0].display={mode:'transparent',opacity}
    const cam=camera(1024,800,{...vista,az:0,unit,plan})
    const pick=render(ctx,{items:[w]},cam,{shadows:false,grid:false})
    for(const x of [3.7,4,4.3]){
      const p=cam.project(x,0,2)
      assert.equal(pick(p.x,p.y),'f')
    }
    assert.equal(ctx.globalAlpha,1)
    assert.equal(stack.length,0)
  }
})
