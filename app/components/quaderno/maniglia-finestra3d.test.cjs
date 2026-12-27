/* eslint-disable @typescript-eslint/no-require-imports -- test Node CommonJS */
const test=require('node:test')
const assert=require('node:assert/strict')
const dir='../../../public/quaderno-3d/v1/editor/'
const moduli=Promise.all(['finestre','visore-ray'].map(k=>import(dir+k+'.js')))
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' ≠ '+b)

function sezioni(fn,o,H=10){
  const blocks=[],glass=[]
  fn(o,H,(...p)=>blocks.push(p),(...p)=>glass.push(p))
  return {blocks,glass}
}

test('Finestre · DX/SX sposta la maniglia sul montante dell’anta principale',async()=>{
  const [{finestre,finestraNelMuro,anteFinestra,sezioniFinestra}]=await moduli
  for(const [code,n] of Object.entries({anta:1,due:2,tre:3,inglese:2,luce:2,nastro:5,officina:6,facciata:4})){
    const key='ed-finestra-'+code,m=finestre.get(key)
    const o={at:4,...finestraNelMuro(key,m)}
    assert.equal(anteFinestra(o),n)
    for(const hinge of ['start','end'])for(const swing of [1,-1]){
      const {blocks,glass}=sezioni(sezioniFinestra,{...o,hinge,swing})
      assert.ok(blocks.every(([l,r,b,h,y,Y])=>r>l&&h>b&&Y>y))
      assert.ok(glass.every(([l,r,b,h])=>r>l&&h>b))
      const [l,r,b,h,y,Y]=blocks.find(([,,, ,y,Y,mat])=>mat==='grafite'&&swing*(y+Y)>.8*o.depth)
      near((b+h)/2,o.sill+o.h*.45)
      near(Math.max(Math.abs(y),Math.abs(Y)),o.depth/2)
      const edge=o.at+(hinge==='start'?-1:1)*o.w/2
      const t=.065/m.cols
      const post=o.w*((1-t)/n+t/2)
      const distances=[Math.abs(l-edge),Math.abs(r-edge)]
      assert.ok(Math.min(...distances)<post&&Math.max(...distances)>post)
      assert.ok((distances[0]+distances[1])/2<post)
    }
  }
})

test('Finestre · il verso specchia la sezione del vasistas e la sola maniglia in alto',async()=>{
  const [{finestre,finestraNelMuro,anteFinestra,sezioniFinestra}]=await moduli
  const key='ed-finestra-vasistas',o={at:4,...finestraNelMuro(key,finestre.get(key))}
  assert.equal(anteFinestra(o),0)
  for(const H of [o.sill+.7*o.h,10]){
    const normal=sezioni(sezioniFinestra,o,H)
    assert.deepEqual(normal,sezioni(sezioniFinestra,{...o,hinge:'end'},H))
    const flipped=sezioni(sezioniFinestra,{...o,swing:-1},H)
    const [l,r,b,h,y,Y]=normal.glass[0]
    assert.ok(y<0&&Y>0)
    assert.deepEqual(flipped.glass,[[l,r,b,h,-y,-Y]])
    assert.ok(!flipped.blocks.some(p=>p[6]==='grafite'))
    const maniglie=flipped.blocks.filter(p=>p[6]==='metallo'&&p[2]>o.sill+.8*o.h)
    assert.equal(maniglie.length,H===10?1:0)
    if(maniglie.length)near(maniglie[0][4],-o.depth/2)
  }
})

test('Finestre · nel visore la standard ha una o due ante con leva sul lato scelto',async()=>{
  const [{anteFinestra,manigliaStandard},{creaMotore}]=await moduli
  for(const w of [.88,1.2])for(const swing of [-1,1])for(const hinge of ['start','end']){
    const o={kind:'window',at:2,w,sill:.9,h:1.3,swing,hinge}
    const wall={kind:'wall',a:{x:0,y:0},b:{x:4,y:0},t:.22,h:3,openings:[o]}
    const {cast}=creaMotore({items:[wall]},{az:0,el:.4})
    const n=w===.88?1:2
    assert.equal(anteFinestra(o),n)
    assert.equal(cast(2,1,1.7,0,-1,0,2).item.mat.kind,n===1?'vetro':'metallo')
    const {x,z,dir,length}=manigliaStandard(o)
    assert.equal(dir,hinge==='start'?-1:1)
    if(n===2)near(x,w/2)
    else near(hinge==='start'?w-x:x,.047/2)
    const beam=side=>cast(2-w/2+x+dir*length/2,side,o.sill+z,0,-side,0,2).item.mat.kind
    assert.equal(beam(swing),'metallo')
    assert.equal(beam(-swing),'vetro')
  }
})
