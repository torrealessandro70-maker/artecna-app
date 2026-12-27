/* eslint-disable @typescript-eslint/no-require-imports -- test Node CommonJS */
const test=require('node:test')
const assert=require('node:assert/strict')
const moduli=Promise.all([
  import('../../../public/quaderno-3d/v1/editor/visore-mondo.js'),
  import('../../../public/quaderno-3d/v1/editor/visore-ray.js')
])
const muro=(door={},wall={})=>({
  kind:'wall',a:{x:0,y:0},b:{x:4,y:0},h:3,t:.2,
  openings:[{kind:'door',w:.9,h:2.1,sill:0,at:2,...door}],...wall
})
const vista={
  az:0,el:0,origin:[2,2,1.35],ortho:false,tan:.36,light:.8,altitude:.6,
  direction:1.2,sky:1,shadows:true
}

test('Visore · anta vetrata, montanti di legno e maniglia dal lato opposto al perno',async()=>{
  const [,{creaMotore}]=await moduli
  for(const glazing of ['clear','frosted'])for(const reverse of [false,true]){
    const door=reverse?{glazing,hinge:'end'}:{glazing}
    const scene={items:[muro(door,{cutA:.09,cutB:-.08,z:.5})]}
    const original=structuredClone(scene)
    const {cast}=creaMotore(scene,vista)
    for(const side of [-1,1]){
      const beam=(x,z,shadow=false)=>cast(x,side,.5+z,0,-side,0,1.5,shadow)
      assert.equal(beam(2,1.4).item.mat.kind,'vetro')
      assert.equal(beam(2,1.4,true),null)
      assert.equal(beam(2,.1).item.mat.kind,'noce')
      assert.equal(beam(2,2.04).item.mat.kind,'noce')
      assert.equal(beam(reverse?1.67:2.33,.9).item.mat.kind,'metallo')
      assert.equal(beam(reverse?2.33:1.67,.9).item.mat.kind,'noce')
    }
    assert.deepEqual(scene,original)
  }
  const full=creaMotore({items:[muro()]},vista)
  assert.equal(full.cast(2,1,1.4,0,-1,0,2,true).item.mat.kind,'noce')
})

test('Visore · il satinato attenua il contrasto, indipendentemente dal numero di worker',async()=>{
  const [,{creaMotore}]=await moduli
  for(const mode of [0,1,2]){
    const render=(glazing,color)=>{
      const backdrop=muro({},{a:{x:-2,y:-1},b:{x:6,y:-1},openings:[],color})
      const {rows}=creaMotore({items:[muro({glazing}),backdrop]},vista)
      const data=rows(32,32,0,32,3,mode)
      assert.deepEqual([...data],[...rows(32,32,0,14,3,mode),...rows(32,32,14,32,3,mode)])
      return data[4*(16*32+16)]
    }
    const contrast=g=>render(g,'#ffffff')-render(g,'#101010')
    const clear=contrast('clear'),frosted=contrast('frosted')
    assert(clear>40)
    assert(frosted>0&&frosted<clear*.5)
  }
})

test('Visore · vetro ruotato in quota e apertura in sezione senza residui',async()=>{
  const [{preparaMondo}]=await moduli
  const scene={items:[muro({glazing:'clear'},{z:2,a:{x:3,y:1},b:{x:3,y:5}})]}
  const panes=section=>preparaMondo(scene,{section}).triangles.filter(t=>t.mat.kind==='vetro')
  const full=panes(4.3)
  assert.equal(full.length,2)
  assert(full.every(t=>t.lo[0]===3&&t.hi[0]===3&&t.lo[2]>2&&t.hi[2]<4.1))
  assert.equal(panes(3).length,0)
})
