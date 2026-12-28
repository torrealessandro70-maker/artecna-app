/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const library=import('../../../public/quaderno-3d/v1/editor/catalogo.js')
const project=import('../../../public/quaderno-3d/v1/editor/project.js')
const kernel=import('../../../public/quaderno-3d/v1/editor/kernel.js')
const bill=import('../../../public/quaderno-3d/v1/editor/computo.js')
const categories={
  Bagno:['wc-filo','wc-compatto','bidet-filo','bidet-compatto','lavabo-tondo','lavabo-rettangolare',
    'lavabo-centrostanza','mobile-catino','vasca-isola','doccia-scorrevole','doccia-telaio','vasca-doccia'],
  Cucina:['isola-induzione','colonna-caffe','panca-angolare'],
  Soggiorno:['divano-curvo','poltrona-girevole','libreria-bifacciale','mobile-bar'],
  Camera:['letto-imbottito','letto-soppalco','armadio-ponte'],
  Arredi:['tavolo-ellisse','sedia-stecche']
}
const keys=Object.values(categories).flat().map(k=>'in-'+k)
const near=(a,b,key)=>assert(Math.abs(a-b)<1e-8,key+' · '+a+' ≠ '+b)

test('Arredi e sanitari · modelli distinti, categorie, nuovi identificativi e dimensioni effettive',async()=>{
  const {catalogo,creaOggetto}=await library
  const {check}=await project
  const {asMesh,meshStats,planeArea}=await kernel
  const ids=new Set()
  for(const [cat,names] of Object.entries(categories))for(const name of names){
    const key='in-'+name,entry=catalogo.find(m=>m.key===key)
    assert.equal(entry?.cat,cat,key)
    assert.equal(catalogo.filter(m=>m.key===key||m.name===entry.name).length,1,key)
    for(const index of [2,3,4]){
      const options=Object.fromEntries(entry.fields.map(f=>[f[0],f[index]]))
      const obj=creaOggetto(key,options)
      assert.equal(check(JSON.parse(JSON.stringify(obj))),'',key)
      const points=[]
      for(const item of obj.items){
        assert(!ids.has(item.id),key)
        ids.add(item.id)
        assert.equal(item.label,entry.name)
        const mesh=asMesh(item)
        assert(meshStats(mesh).volume>0,key)
        for(const face of mesh.faces)assert(planeArea(face.map(j=>mesh.vertices[j]))>0,key)
        points.push(...mesh.vertices)
      }
      const {w,d,h,z}=options
      for(const [axis,min,max] of [['x',-w/2,w/2],['y',-d/2,d/2],['z',z,z+h]]){
        const values=points.map(p=>p[axis])
        near(Math.min(...values),min,key)
        near(Math.max(...values),max,key)
      }
    }
  }
})

test('Arredi e sanitari · una voce per gruppo, prezzi validi nel progetto e scomposizione per materiali',async()=>{
  const {creaOggetto}=await library
  const {group,check}=await project
  const {compute}=await bill
  for(const key of keys){
    const model=creaOggetto(key)
    group(model,model.items.map(i=>i.id),model.name)
    for(const item of model.items)item.phase='new'
    const data=compute(model)
    assert.equal(data.rows.length,1,key)
    const [row]=data.rows
    assert.equal(row.unit,'cad')
    assert.equal(row.quantity,1)
    model.meta.prices={[row.id]:137}
    assert.equal(check(model),'',key)
    assert.equal(compute(model,model.meta.prices).total,137)
    const parts=compute(model,model.meta.prices,{byMaterial:true})
    assert.equal(parts.quoted,0)
    assert(parts.stats.solids>0,key)
  }
})

test('Sanitari · scavo reale dei catini, sedile passante e quota dei sospesi',async()=>{
  const {creaOggetto}=await library
  const {asMesh}=await kernel
  for(const key of ['lavabo-tondo','lavabo-rettangolare','lavabo-centrostanza','vasca-isola','bidet-filo','bidet-compatto']){
    const [basin]=creaOggetto('in-'+key).items
    const {vertices,faces}=asMesh(basin)
    const bottom=vertices[faces.at(-2)[0]].z,floor=vertices[faces.at(-1)[0]].z
    const rim=Math.max(...vertices.map(v=>v.z))
    assert(bottom<floor&&floor<rim-.05,key)
  }
  const wc=creaOggetto('in-wc-filo')
  // Un anello chiuso con foro passante ha caratteristica di Eulero zero.
  assert(wc.items.some(item=>{
    const m=asMesh(item)
    return m.vertices.length-m.faces.flat().length/2+m.faces.length===0
  }))
  for(const key of ['in-bidet-compatto','in-wc-compatto']){
    const base=creaOggetto(key).items.flatMap(i=>asMesh(i).vertices.map(p=>p.z))
    near(Math.min(...base),.14,key)
  }
})

test('Bagno · vetri già trasparenti, profili distinti e ingombro della doccia modificabile',async()=>{
  const {creaOggetto}=await library
  const {asMesh}=await kernel
  for(const key of ['in-doccia-scorrevole','in-doccia-telaio','in-vasca-doccia']){
    const model=creaOggetto(key,{w:1.55,d:.91,h:2.16,z:.08})
    const glass=model.items.filter(i=>i.material==='vetro')
    assert(glass.length>0)
    for(const i of glass){
      assert.equal(i.display.mode,'transparent')
      assert(i.display.opacity>0&&i.display.opacity<100)
    }
    assert(model.items.some(i=>i.material==='metallo'&&!i.display))
    near(Math.max(...model.items.flatMap(i=>asMesh(i).vertices.map(p=>p.z))),2.24,key)
  }
})

test('Arredi e sanitari · sedute, cassetti, riquadri e ante usano il numero di moduli scelto',async()=>{
  const {catalogo,creaOggetto}=await library
  for(const key of keys){
    const repeat=catalogo.find(m=>m.key===key).fields.find(f=>f[0]==='n')
    if(!repeat)continue
    const min=repeat[3],max=repeat[4]
    assert(creaOggetto(key,{n:min}).items.length<creaOggetto(key,{n:max}).items.length,key)
    assert.throws(()=>creaOggetto(key,{n:min+.5}))
    assert.throws(()=>creaOggetto(key,{n:max+1}))
  }
})
