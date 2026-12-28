/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let finestre,finestraNelMuro,makeWall,check,fresh,transform,compute,catalogo,creaOggetto,markup,properties
let analizzaPareti,creaPareti,applicaPareti
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({finestre,finestraNelMuro}=await import(base+'finestre.js'))
  ;({makeWall}=await import(base+'geometry.js'))
  ;({check,fresh,transform}=await import(base+'project.js'))
  ;({compute}=await import(base+'computo.js'))
  ;({catalogo,creaOggetto}=await import(base+'catalogo.js'))
  ;({analizzaPareti,creaPareti,applicaPareti}=await import(base+'trasforma-muro.js'))
  globalThis.window={addEventListener(){}}
  try{({markup,properties}=await import(base+'panel.js'))}finally{delete globalThis.window}
})
const scena=(...items)=>({name:'Finestre',items})
const misure={w:1.2,h:1.3,d:.16,z:.9}
const vano=()=>({id:'f',kind:'window',at:3,...finestraNelMuro('ed-finestra-due',misure)})
const muro=()=>makeWall({x:0,y:0},{x:6,y:0},2.8,.22)
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)

test('Finestra nel muro · modelli rettangolari, posa libera e comandi di disegno',()=>{
  const wall=muro(),s=scena(wall)
  assert.match(markup(),/data-ribbon="Disegna"[^]*?data-tool="door"[^]*?data-tool="window"[^]*?data-tool="opening"/)
  assert.match(properties(wall,{},s,'select'),/data-tool="door".*data-tool="window"/)
  assert.equal(finestre.size,13)
  for(const name of ['fissa','scorrevole','scorrevole-tre','cucina'])assert.ok(finestre.has('ed-finestra-'+name))
  for(const [key,m] of finestre){
    const params=Object.fromEntries(catalogo.find(c=>c.key===key).fields.map(([name,,value])=>[name,value]))
    const o=finestraNelMuro(key,params)
    assert.deepEqual(o,{w:m.w,h:m.h,depth:m.d,sill:m.z,windowType:key})
    assert(properties(null,{window:o},s,'window').includes('value="'+key+'" selected'))
    const free=creaOggetto(key,params)
    assert.equal(check(free),'')
    assert(free.items.every(i=>['mesh','solid'].includes(i.kind)))
  }
  for(const key of ['ed-oblo','ed-finestra-arco','ed-porta-liscia','tavolo'])
    assert.throws(()=>finestraNelMuro(key,misure),/rettangolare/)
})

test('Finestra nel muro · conserva il vano nella copia, in scala e dopo la riapertura',()=>{
  const wall=muro(),o=vano()
  o.display={mode:'transparent',opacity:75}
  wall.openings.push(o)
  const s=scena(wall),restored=JSON.parse(JSON.stringify(s))
  assert.equal(check(restored),'')
  assert.deepEqual(restored,s)
  const items=transform(fresh(restored.items),{angle:Math.PI/4,scale:1.5})
  assert.equal(check({name:'Copia',items}),'')
  const copy=items[0].openings[0]
  assert.notEqual(copy.id,o.id)
  for(const k of ['at','w','h','depth','sill'])near(copy[k],1.5*o[k])
  assert.equal(copy.windowType,o.windowType)
  assert.deepEqual(copy.display,o.display)
  assert.deepEqual(restored,s)
})

test('Finestra nel muro · il computo sottrae un solo vano e conserva il battiscopa',()=>{
  const wall=muro()
  wall.openings.push({id:'p',kind:'door',w:1,h:2.1,sill:0,at:1,hinge:'end',glazing:'clear'})
  const s=scena(wall),base=compute(s)
  wall.openings.push(vano())
  assert.equal(check(s),'')
  const {stats,rows}=compute(s)
  assert.equal(stats.doors,1)
  assert.equal(stats.windows,1)
  assert.equal(stats.objects,0)
  near(base.stats.net-stats.net,1.56)
  near(base.stats.volume-stats.volume,1.56*wall.t)
  assert.equal(rows.find(r=>r.id==='battiscopa').quantity,10)
  assert.equal(rows.find(r=>r.id==='finestra_1200_1300').quantity,1)
})

test('Finestra nel muro · converte una parete rialzata e ammette solo vani compatibili',()=>{
  const path={id:'asse',kind:'path',color:'#118855',points:[{x:0,y:0,z:1},{x:4,y:3,z:1}]}
  const s=scena(path),plan=analizzaPareti(s,[path.id])
  const walls=creaPareti(plan,{h:2.7,t:.2,side:'center'})
  const {id,...opening}=vano()
  const {next,selection}=applicaPareti(s,plan,walls,{...opening,wallId:path.id})
  const w=next.items[0],o=w.openings[0]
  assert.equal(w.z,1)
  assert.deepEqual(o,{...opening,id:selection[0]})
  assert.notEqual(o.id,id)
  assert.equal(check(next),'')
  assert.equal(walls[0].openings.length,0)
  assert.equal(s.items[0].kind,'path')
  for(const bad of [{windowType:'ed-oblo'},{windowType:['ed-finestra-due']},{depth:0},{depth:null},
    {depth:Infinity},{sill:1.5},{kind:'door',sill:0},{glazing:'clear'},{hinge:'start'}]){
    assert.notEqual(check(scena({...w,openings:[{...o,...bad}]})),'')
  }
  for(const prop of ['depth','windowType']){
    const partial={...o}
    delete partial[prop]
    assert.notEqual(check(scena({...w,openings:[partial]})),'')
  }
  const classic={id:'standard',kind:'window',w:1,h:1,at:2,sill:1}
  assert.equal(check(scena({...w,openings:[classic]})),'')
})
