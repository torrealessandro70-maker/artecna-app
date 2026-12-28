/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let modelliCoperture,creaCopertura,creaOggetto,catalogo,check,group,asMesh,convexParts,meshStats,compute
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({modelliCoperture,creaCopertura}=await import(base+'coperture.js'))
  ;({creaOggetto,catalogo}=await import(base+'catalogo.js'))
  ;({check,group}=await import(base+'project.js'))
  ;({asMesh,convexParts,meshStats}=await import(base+'kernel.js'))
  ;({compute}=await import(base+'computo.js'))
})
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ≠ ${b}`)
const bounds=(items,k)=>{
  const coords=items.flatMap(i=>i.vertices.map(v=>v[k]))
  return [Math.min(...coords),Math.max(...coords)]
}

test('Coperture · modelli chiusi, facce planari, ingombri e quote anche agli estremi',()=>{
  const seen=new Set()
  for(const entry of modelliCoperture){
    for(const index of [2,3,4,'mixed']){
      const params=Object.fromEntries(entry.fields.map(f=>[f[0],f[index==='mixed'?(['h','w'].includes(f[0])?3:4):index]]))
      const {w,d,h,z}=params
      const scene=creaCopertura(entry.key,params)
      assert.equal(check(scene),'',entry.key)
      assert.ok(scene.items.length>0&&scene.items.length<=64)
      for(const [k,min,max] of [['x',-w/2,w/2],['y',-d/2,d/2],['z',z,z+h]]){
        const [a,b]=bounds(scene.items,k)
        near(a,min);near(b,max)
      }
      for(const item of scene.items){
        assert.ok(!seen.has(item.id))
        seen.add(item.id)
        assert.equal(item.label,entry.name)
        const mesh=asMesh(item)
        assert.deepEqual(mesh.faces,item.faces)
        for(const face of mesh.faces)assert.ok(convexParts(face.map(i=>mesh.vertices[i])).length)
        const {volume,area}=meshStats(item)
        assert.ok(volume>0&&area>0)
      }
    }
  }
})

test('Coperture · le quattro falde si incontrano senza riempire il sottotetto',()=>{
  for(const [w,d] of [[6,4],[4,6],[4,4],[4.0000001,4]]){
    const obj=creaCopertura('cp-padiglione',{w,d,s:.15,h:1.55,n:5,z:3})
    const structure=obj.items.filter(i=>i.material==='rovere')
    assert.equal(structure.length,4)
    near(structure.reduce((v,i)=>v+meshStats(i).volume,0),w*d*.15)
    near(compute(obj).stats.solids,w*d*(.15+.06))
    const ridge=structure.flatMap(i=>i.vertices.filter(p=>Math.abs(p.z-(3+1.55-.06))<1e-9))
    const span=axis=>Math.max(...ridge.map(p=>p[axis]))-Math.min(...ridge.map(p=>p[axis]))
    near(span('x'),w>d+1e-6?w-d:0)
    near(span('y'),d>w+1e-6?d-w:0)
  }
})

test('Coperture · i manti cambiano con il passo e lasciano invariato il volume del supporto',()=>{
  for(const key of ['cp-monofalda','cp-capanna-coppi','cp-capanna-lastre']){
    const obj=creaCopertura(key,{w:6,d:4,s:.13,n:7})
    const deck=obj.items.filter(i=>i.material==='rovere')
    near(deck.reduce((v,i)=>v+meshStats(i).volume,0),6*4*.13)
    assert.equal(deck.length,key==='cp-monofalda'?1:2)
    const next=creaCopertura(key,{n:8})
    assert.equal(next.items.length-obj.items.length,deck.length)
  }
  const glass=creaCopertura('cp-pensilina-vetro',{n:5})
  assert.equal(glass.items.filter(i=>i.material==='vetro').length,5)
  assert.ok(glass.items.some(i=>i.material==='metallo'))
})

test('Coperture · coppi cavi e rastremati, moduli composti e profili distinti',()=>{
  const {items:[tile]}=creaCopertura('cp-coppo',{w:.2,d:.44,h:.09})
  const width=at=>Math.max(...tile.vertices.filter(v=>v.y===at).map(v=>v.x))*2
  near(width(-.22),.2*.76);near(width(.22),.2)
  assert.ok(meshStats(tile).volume<.3*.2*.44*.09)
  const modulo=creaCopertura('cp-modulo-coppi',{n:5})
  assert.equal(modulo.items.length,2*(5+4))
  const volumes=[]
  for(const key of ['portoghese','marsigliese']){
    const single=creaCopertura('cp-tegola-'+key,{w:.25,d:.42,h:.05})
    const batch=creaCopertura('cp-modulo-'+key,{n:5,w:1.25,d:.84,h:.05})
    const v=compute(single).stats.solids
    volumes.push(v)
    near(compute(batch).stats.solids,v*10)
  }
  assert.notEqual(volumes[0],volumes[1])
})

test('Coperture · il catalogo conserva le misure e conta il gruppo una sola volta',()=>{
  for(const {key,name} of modelliCoperture){
    assert.equal(catalogo.filter(m=>m.name===name).length,1,key)
    const scene=creaOggetto(key,{z:4.7})
    near(bounds(scene.items,'z')[0],4.7)
    group(scene,scene.items.map(i=>i.id),scene.name)
    assert.equal(check(scene),'')
    const grouped=compute(scene)
    assert.equal(grouped.rows.length,1)
    assert.equal(grouped.rows[0].id,'oggetto_'+key.replaceAll('-','_'))
    assert.equal(grouped.rows[0].quantity,1)
    const byMaterial=compute(scene,{}, {byMaterial:true})
    assert.ok(byMaterial.stats.solids>0)
    assert.ok(!byMaterial.rows.some(r=>r.id.startsWith('oggetto_')))
  }
})

test('Coperture · valori fuori intervallo e frazioni di tegola non ammessi',()=>{
  for(const [key,params] of [['cp-piano',{s:0}],['cp-modulo-coppi',{n:2.5}],['cp-coppo',{z:Infinity}],
    ['cp-padiglione',{w:0}],['cp-pensilina-vetro',{d:-1}],['cp-monofalda',{h:NaN}],['cp-inesistente',{}]]){
    assert.throws(()=>creaCopertura(key,params))
    assert.throws(()=>creaOggetto(key,params))
  }
})
