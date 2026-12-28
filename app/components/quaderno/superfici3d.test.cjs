/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let campioni,modelliSuperfici,creaSuperficie,catalogo,creaOggetto,check,asMesh,planeArea,convexParts,meshStats
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({campioni,modelliSuperfici,creaSuperficie}=await import(dir+'superfici.js'))
  ;({catalogo,creaOggetto}=await import(dir+'catalogo.js'))
  ;({check}=await import(dir+'project.js'))
  ;({asMesh,planeArea,convexParts,meshStats}=await import(dir+'kernel.js'))
})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const dimensions=(m,index)=>Object.fromEntries(m.fields.map(f=>[f[0],f[index]]))
const coords=items=>items.flatMap(i=>asMesh(i).vertices)

test('Superfici · corrispondenza tra libreria, formati in metri e materiali',()=>{
  assert(modelliSuperfici.length>=25)
  assert.equal(modelliSuperfici.length,campioni.size)
  assert.deepEqual(new Set(modelliSuperfici.map(m=>m.cat)),new Set(['Pavimenti','Rivestimenti','Marmi']))
  for(const m of modelliSuperfici){
    const sample=campioni.get(m.key)
    assert.equal(catalogo.filter(x=>x.key===m.key).length,1)
    assert.match(m.key,/^pv-[a-z0-9-]{1,24}$/)
    assert.equal(sample.name,m.name)
    assert.match(sample.color,/^#[a-f0-9]{6}$/i)
    assert(['marmo','pietra','rovere','noce','cemento','intonaco','mattone'].includes(sample.material))
    assert(sample.width>0&&sample.height>0)
    assert.equal(m.fields.find(f=>f[1]==='Spessore')[0],m.cat==='Rivestimenti'?'d':'h')
  }
  assert.deepEqual(new Set([...campioni.values()].map(s=>s.pattern)),new Set([
    'vein','tile','travertino','terrazzo','cement','ribbed','mosaic','herringbone','wood'
  ]))
  near(campioni.get('pv-lastra-avorio').height,2.8)
  near(campioni.get('pv-mosaico-stick').width,.025)
  for(const marble of ['calacatta-oro','carrara','marquina','verde-alpi','travertino'])
    assert.equal(modelliSuperfici.find(m=>m.key==='pv-'+marble).cat,'Marmi')
})

test('Superfici · parti chiuse, piane e con volume positivo entro gli ingombri dichiarati',()=>{
  for(const m of modelliSuperfici)for(const index of [2,3,4]){
    const p=dimensions(m,index),{w,d,h,z}=p
    const model=creaOggetto(m.key,p)
    assert.equal(check(JSON.parse(JSON.stringify(model))),'',m.key)
    assert(model.items.length&&model.items.length<=50)
    const vertices=coords(model.items)
    for(const [key,min,max] of [['x',-w/2,w/2],['y',-d/2,d/2],['z',z,z+h]]){
      const values=vertices.map(v=>v[key])
      near(Math.min(...values),min);near(Math.max(...values),max)
    }
    let volume=0
    for(const item of model.items){
      assert.equal(item.label,m.name)
      const mesh=asMesh(item)
      if(item.faces)assert.deepEqual(mesh.faces,item.faces)
      for(const face of mesh.faces){
        const loop=face.map(i=>mesh.vertices[i])
        assert(planeArea(loop)>0)
        assert(convexParts(loop).length)
      }
      const stats=meshStats(item)
      assert(stats.volume>0)
      volume+=stats.volume
    }
    assert(volume<=w*d*h+1e-8&&volume>.7*w*d*h,m.key)
  }
})

test('Superfici · identica tessitura tra anteprima e copia con identificativi indipendenti',()=>{
  for(const {key} of modelliSuperfici){
    const preview=creaSuperficie(key),placed=creaOggetto(key)
    assert.equal(preview.items.length,placed.items.length)
    preview.items.forEach((item,i)=>{
      const copy=placed.items[i]
      assert.notEqual(copy.id,item.id)
      assert.deepEqual({...copy,id:item.id},item)
    })
    if(campioni.get(key).pattern!=='cement')
      assert(new Set(preview.items.map(i=>i.color)).size>1,key)
  }
})

test('Superfici · listoni a spina, esagoni, tessere smaltate, rilievi e intarsi',()=>{
  const details=key=>creaSuperficie('pv-'+key).items.slice(1)
  const directions=new Set()
  for(const board of details('spina-rovere')){
    const mesh=asMesh(board)
    const [a,b]=mesh.vertices
    directions.add(Math.sign((a.x-b.x)*(a.y-b.y)))
  }
  assert(directions.has(-1)&&directions.has(1))
  assert(details('cotto-esagono').some(item=>asMesh(item).vertices.length===12))
  assert(details('mosaico-rosa').some(item=>asMesh(item).vertices.length===12))
  const zellige=details('zellige')
  assert.equal(zellige.length,36)
  assert(new Set(zellige.map(i=>Math.max(...coords([i]).map(v=>v.y)))).size>10)
  const flute=asMesh(details('rigato')[0]).vertices
  assert(Math.abs(flute[0].x-flute[1].x)>Math.abs(flute[4].x-flute[5].x))
  assert(details('terrazzo').length>=30)
  assert.notDeepEqual(details('calacatta-oro').map(i=>i.color),details('marquina').map(i=>i.color))
})

test('Superfici · combinazioni estreme dei parametri e misure non valide',()=>{
  for(const m of modelliSuperfici){
    for(let mask=0;mask<16;mask++){
      const p=Object.fromEntries(m.fields.map((f,i)=>[f[0],f[mask&1<<i?3:4]]))
      assert.equal(check(creaSuperficie(m.key,p)),'',m.key)
    }
    for(const [key,,,min,max] of m.fields)
      for(const n of [min-.001,max+.001,NaN,Infinity])
        assert.throws(()=>creaSuperficie(m.key,{[key]:n}),/Verifica/)
  }
  assert.throws(()=>creaSuperficie('pv-ignoto'),/sconosciuta/)
})
