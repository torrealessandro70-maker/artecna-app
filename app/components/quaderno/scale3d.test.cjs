/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let modelliScale,creaScala,area,asMesh,meshStats,convexParts,planeArea,check,meta,group,compute
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({modelliScale,creaScala}=await import(dir+'scale.js'))
  ;({area}=await import(dir+'geometry.js'))
  ;({asMesh,meshStats,convexParts,planeArea}=await import(dir+'kernel.js'))
  ;({check,meta,group}=await import(dir+'project.js'))
  ;({compute}=await import(dir+'computo.js'))
})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const treads=s=>s.items.filter(i=>['rovere','noce'].includes(i.material))
const bounds=items=>{
  const vertices=items.flatMap(i=>asMesh(i).vertices)
  return ['x','y','z'].flatMap(k=>{
    const values=vertices.map(v=>v[k])
    return [Math.min(...values),Math.max(...values)]
  })
}
const dimensions=(m,index)=>Object.fromEntries(m.fields.map(f=>[f[0],f[index]]))

test('Scale · modelli parametrici, pedate alle quote richieste e parapetti distinti',()=>{
  const ids=new Set()
  assert.deepEqual(modelliScale.map(m=>m.key).sort(),['sc-chiocciola','sc-fazzoletti','sc-l','sc-rettilinea','sc-u'])
  for(const m of modelliScale){
    assert.equal(m.cat,'Scale')
    for(const k of [2,3,4]){
      const p=dimensions(m,k),{w,d,h,n,z}=p
      const s=creaScala(m.key,p)
      assert.equal(check(JSON.parse(JSON.stringify(s))),'',m.key)
      assert(s.items.length<=64)
      const boards=treads(s)
      assert.equal(boards.length,n)
      boards.forEach((b,j)=>near(b.z+b.h,z+h*(j+1)/n))
      bounds(s.items).forEach((value,i)=>near(value,[-w/2,w/2,-d/2,d/2,z,z+h+1][i]))
      assert(s.items.some(i=>i.material==='metallo'))
      if(m.key!=='sc-chiocciola')assert(s.items.some(i=>i.material==='vetro'&&i.display?.opacity<100))
      for(const item of s.items){
        assert(!ids.has(item.id));ids.add(item.id)
        assert.equal(item.label,m.name)
        const mesh=asMesh(item)
        if(item.faces)assert.deepEqual(mesh.faces,item.faces)
        for(const face of mesh.faces){
          const points=face.map(i=>mesh.vertices[i])
          assert(planeArea(points)>0)
          assert(convexParts(points).length)
        }
        const metrics=meshStats(item)
        assert(metrics.area>0&&metrics.volume>0)
      }
    }
  }
})

test('Scale · due rampe collegate da un pianerottolo, curva a sei fazzoletti e assenza di vuoti tra le pedate',()=>{
  const w=2.2,d=3.5,n=17
  for(const key of ['sc-l','sc-u','sc-fazzoletti']){
    const boards=treads(creaScala(key,{w,d,n}))
    for(let i=1;i<n;i++){
      const left=boards[i-1].points,right=boards[i].points
      const match=left.some(p=>right.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<1e-8))
      assert(match,'Pedate scollegate '+key+' '+i)
    }
    const surface=boards.reduce((sum,b)=>sum+area(b.points),0)
    if(key==='sc-l'){
      const width=.33*w
      near(surface,width*(d+w-width))
      near(bounds([boards.at(-1)])[1],w/2)
    }else{
      const width=.45*w,depth=w/2
      near(bounds([boards.at(-1)])[3],d/2)
      if(key==='sc-u'){
        near(surface,2*width*(d-depth)+w*depth)
        near(area(boards[8].points),w*depth)
      }else{
        const turns=boards.filter(b=>b.points.some(p=>p.y<-d/2+depth-1e-8))
        assert.equal(turns.length,6)
        assert.equal(turns.filter(b=>b.points.length===5).length,2)
        // Sei corde delimitano la metà di un dodecagono attorno al vano centrale.
        near(surface,2*width*(d-depth)+w*depth-1.5*(w*.05)*(depth*.1))
      }
    }
  }
})

test('Scale · chiocciola ellittica a gradini dispari, corrimano continuo e specchiatura',()=>{
  const params={w:2.1,d:2.4,h:3,n:19,z:1.75}
  for(const m of modelliScale){
    const s=creaScala(m.key,params),other=creaScala(m.key,{...params,mirror:true})
    assert.equal(check(other),'')
    bounds(s.items).forEach((v,i)=>near(v,[-1.05,1.05,-1.2,1.2,1.75,5.75][i]))
    s.items.forEach((item,i)=>{
      const [x0,x1,y0,y1,z0,z1]=bounds([item])
      bounds([other.items[i]]).forEach((v,k)=>near(v,[-x1,-x0,y0,y1,z0,z1][k]))
      near(meshStats(item).volume,meshStats(other.items[i]).volume)
    })
    if(m.key==='sc-chiocciola'){
      const rail=s.items.find(i=>i.kind==='mesh'&&i.material==='metallo')
      const a=rail.vertices[0],b=rail.vertices.at(-4)
      near(a.x,b.x);near(a.y,b.y);near(b.z-a.z,params.h)
    }
  }
})

test('Scale · computo per materiale uguale alla somma dei volumi dei pezzi',()=>{
  for(const m of modelliScale){
    const s=creaScala(m.key)
    meta(s)
    group(s,s.items.map(i=>i.id),m.name,null)
    assert.equal(check(s),'')
    const result=compute(s,{},{byMaterial:true})
    const volume=s.items.reduce((v,i)=>v+meshStats(i).volume,0)
    near(result.stats.solids,volume)
    assert(result.rows.some(r=>r.id.endsWith('_metallo')))
    assert(result.rows.some(r=>r.id.endsWith('_rovere')||r.id.endsWith('_noce')))
    for(const i of s.items)i.phase='new'
    near(compute(s,{},{phaseView:'before',byMaterial:true}).stats.solids,0)
    near(compute(s,{},{phaseView:'new',byMaterial:true}).stats.solids,volume)
  }
})

test('Scale · estremi incrociati e rifiuto di parametri non validi',()=>{
  assert.throws(()=>creaScala('sc-ignota'),/sconosciuto/)
  for(const m of modelliScale){
    for(let mask=0;mask<32;mask++){
      const p=Object.fromEntries(m.fields.map((f,i)=>[f[0],f[mask&1<<i?3:4]]))
      assert.equal(check(creaScala(m.key,p)),'',m.key)
    }
    for(const [key,,,min,max] of m.fields){
      for(const value of [min-.01,max+.01,Infinity,NaN])assert.throws(()=>creaScala(m.key,{[key]:value}),/Verifica/)
    }
    assert.throws(()=>creaScala(m.key,{n:15.5}),/gradini/)
  }
})
