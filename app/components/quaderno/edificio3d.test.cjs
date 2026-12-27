/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let buildingScene,camera,fit,geometry,render
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({buildingScene}=await import(dir+'edificio.js'))
  ;({camera,fit}=await import(dir+'view.js'))
  ;({geometry,render}=await import(dir+'render.js'))
})
const point=(x,y)=>({x,y})
const wall=id=>({kind:'wall',id,h:2.9,t:.2,color:'#e6d9c7',a:point(0,0),b:point(6,0),
  openings:[{kind:'door',id:id+'p',at:1.2,w:1,h:2.1,sill:0},
    {kind:'window',id:id+'v',at:4.3,w:1.3,h:1.3,sill:.95,display:{mode:'transparent',opacity:55}}]})
function fixture(){
  const storeys=[{id:'base',name:'Piano terra',z:0,hidden:false,ids:['a']},
    {id:'piano',name:'Primo piano',z:3.2,hidden:false,ids:['b']},
    {id:'sotto',name:'Interrato',z:-3.1,hidden:false,ids:['c']}]
  return {name:'Tre livelli',meta:{storeys,activeStorey:'base'},items:['a','b','c'].map(wall)}
}
const cam=()=>camera(1100,1000,{unit:85,plan:false,az:0,el:.29,dx:0,dy:0,center:{x:3,y:0,z:1.5}})
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const ctx=()=>new Proxy({globalAlpha:1,createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})})

test('Edificio · le quote si sommano alle geometrie locali senza modificare il modello',()=>{
  const s=fixture()
  const points=[point(0,0),point(1,0),point(1,1)]
  const vertices=[{x:0,y:0,z:.7},{x:1,y:0,z:.8},{x:1,y:1,z:1}]
  const added=[
    {kind:'solid',id:'s',points,z:.31,h:1.3},{kind:'floor',id:'f',points,h:.2,z:-.05},
    {kind:'path',id:'l',points:[point(0,0),vertices[2]]},
    {kind:'face',id:'p',points:vertices},{kind:'mesh',id:'m',vertices,faces:[[0,1,2]]}
  ]
  s.items.push(...added)
  s.meta.storeys[1].ids.push(...added.map(i=>i.id))
  const original=structuredClone(s),copy=buildingScene(s)
  const [a,b,c,solid,floor,line,face,mesh]=copy.items
  assert.deepEqual([a.z,b.z,c.z],[0,3.2,-3.1])
  near(solid.z,3.51);near(floor.z,3.15)
  assert.deepEqual(line.points,[{x:0,y:0,z:3.2},{x:1,y:1,z:4.2}])
  for(const vs of [face.points,mesh.vertices])vs.forEach((v,i)=>near(v.z,vertices[i].z+3.2))
  assert.deepEqual(mesh.faces,[[0,1,2]])
  assert.deepEqual(b.openings,original.items[1].openings)
  b.openings[1].display.opacity=12;solid.points[0].x=8;mesh.faces[0].reverse()
  assert.deepEqual(s,original)
})

test('Edificio · muri, finestre, porte, cornici e davanzali seguono il piano anche in interrato',()=>{
  const source=fixture(),scene=buildingScene(source)
  const {faces}=geometry(cam(),scene,{building:true})
  const get=id=>faces.filter(f=>f.id===id)
  for(const {id,z} of scene.items){
    for(const suffix of ['','p','v']){
      const base=get('a'+suffix),translated=get(id+suffix)
      assert.ok(base.length>0)
      assert.equal(translated.length,base.length)
      for(const [j,f] of translated.entries()){
        f.v.forEach((p,k)=>near(p.z,base[j].v[k].z+z))
        if(f.detail){
          near(f.detail.A.z,base[j].detail.A.z+z)
          near(f.detail.B.z,base[j].detail.B.z+z)
        }
      }
    }
  }
  const picked=render(ctx(),scene,cam(),{grid:false,shadows:false,building:true})
  for(const {id,z} of scene.items)for(const [x,suffix] of [[2.3,''],[1.2,'p'],[4.3,'v']]){
    const p=cam().project(x,0,z+1.5)
    assert.equal(picked(p.x,p.y),id+suffix)
  }
})

test('Edificio · raccordi tra pareti sovrapposte indipendenti fra livelli',()=>{
  const s=fixture()
  for(const {ids} of s.meta.storeys){
    const id=ids[0]+'l'
    s.items.push({...wall(id),b:point(0,3),openings:[]})
    ids.push(id)
  }
  const scene=buildingScene(s)
  const {faces}=geometry(cam(),scene,{building:true})
  for(const id of ['a','b','c']){
    const cap=faces.find(f=>f.id===id&&f.faceIndex==='top')
    near(cap.v[0].x,-.1);near(cap.v[3].x,.1)
  }
})

test('Edificio · sezione assoluta e inquadratura includono quote negative e aperture',()=>{
  const scene=buildingScene(fixture())
  const {faces}=geometry(cam(),scene,{section:-1.1,building:true})
  assert.ok(faces.length&&faces.every(f=>f.id.startsWith('c')&&f.v.every(p=>p.z<=-1.1+1e-8)))
  const v={plan:false,az:.59,el:.43}
  fit(v,scene,940,650)
  const view=camera(940,650,v)
  for(const face of geometry(view,scene,{building:true}).faces)for(const p of face.v){
    const q=view.project(p.x,p.y,p.z)
    assert.ok(q.x>=0&&q.x<=940&&q.y>=0&&q.y<=650)
  }
})

test('Edificio · esclusione dei livelli nascosti e compatibilità di un modello senza piani',()=>{
  const s=fixture()
  s.meta.storeys[1].hidden=true
  assert.deepEqual(buildingScene(s).items.map(i=>i.id),['a','c'])
  const old={name:'Stanza',items:[wall('a')]}
  const copy=buildingScene(old)
  assert.deepEqual(geometry(cam(),copy,{}),geometry(cam(),old,{}))
  assert.equal(old.items[0].z,undefined)
})

test('Edificio · il pavimento a quota zero copre gli elementi del piano inferiore',()=>{
  const slab={kind:'floor',id:'f',points:[point(-4,-4),point(10,-4),point(10,4),point(-4,4)],h:.2,color:'#cab498'}
  const scene={items:[slab,{...wall('w'),z:-3.1}]}
  const view=camera(840,600,{plan:false,az:0,el:1.24,dx:0,dy:0,unit:70,center:{x:3,y:0,z:0}})
  const pick=render(ctx(),scene,view,{building:true,shadows:false,grid:false})
  for(const x of [1.2,2.4,4.3]){
    const p=view.project(x,0,-1.6)
    assert.equal(pick(p.x,p.y),'f')
  }
})
