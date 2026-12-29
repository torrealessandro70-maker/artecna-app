/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
const mod=name=>import('../../../public/quaderno-3d/v1/editor/'+name+'.js')
let modellazione,check,finishes,copyCoatings,transform,makeWall,makeRoom,meshStats,compute,
  facciaCompleta,dividiMuro,rivestiMuro,destinazione,render,camera,geometry
before(async()=>{
  ;({modellazione}=await mod('q2-modelli'))
  ;({check,finishes,copyCoatings,transform}=await mod('project'))
  ;({makeWall,makeRoom}=await mod('geometry'))
  ;({meshStats}=await mod('kernel'))
  ;({compute}=await mod('computo'))
  ;({facciaCompleta}=await mod('linea-faccia'))
  ;({dividiMuro}=await mod('tratto-demolizione'))
  ;({destinazione,rivestiMuro}=await mod('destinazione-muro'))
  ;({camera}=await mod('view'))
  ;({render,geometry}=await mod('render'))
})
const scene=(...items)=>({name:'Rilievo',items})
const tint=material=>({material,color:finishes[material][1]})
const near=(a,b,tol=1e-8)=>assert(Math.abs(a-b)<tol,a+' ≠ '+b)
const wall=()=>makeWall({x:0,y:0},{x:4,y:0},3,.2)
const floor=()=>makeRoom({x:0,y:0},{x:4,y:3})[0]
const segment=(x,y,X,Y)=>({id:'s'+x+'_'+X,kind:'path',color:'#112233',points:[{x,y},{x:X,y:Y}]})
function apply(i,data,...more){
  const before=scene(i,...more),clone=structuredClone(before)
  const {next,result}=modellazione(before,before.items.map(i=>i.id),data)
  assert.deepEqual(before,clone)
  assert.equal(check(JSON.parse(JSON.stringify(next))),'')
  return result
}
function divided(){
  const w=wall()
  w.coatings={'side+':{...tint('marmo'),band:{height:1.2,upper:tint('intonaco'),cuts:[
    {region:'upper',line:{nx:1,nz:0,d:2},upper:tint('pietra')},
    {region:'r0',height:2.4,upper:tint('rovere')}]}}}
  return w
}
test('Modellazione · più divisioni, prezzo per zona e detrazione di un vano a cavallo',()=>{
  const w=divided()
  w.openings=[{id:'p',kind:'door',at:2,w:1,sill:0,h:2.2}]
  assert.equal(check(scene(w)),'')
  const rows=compute(scene(w)).rows
  const quantities=Object.fromEntries(rows.map(r=>[r.id,r.quantity]))
  assert.equal(quantities.pareti_marmo,3.6)
  assert.equal(quantities.pareti_intonaco,3.1)
  assert.equal(quantities.pareti_pietra,1.9)
  assert.equal(quantities.pareti_rovere,1.2)
  near(rows.filter(r=>r.id.startsWith('pareti')).reduce((n,r)=>n+r.quantity,0),19.6)
})
test('Modellazione · riconoscimento delle zone a video e modifica isolata',()=>{
  const w=divided()
  const c=camera(960,720,{unit:130,plan:false,center:{x:2,y:0,z:1.5},az:.45,el:.55,dx:0,dy:0})
  const ctx=new Proxy({globalAlpha:1,createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>k in o?o[k]:()=>{}})
  const pick=render(ctx,scene(w),c,{grid:false})
  for(const [x,z,id] of [[1,1,'lower'],[1,2,'upper'],[3,2,'r0'],[3,2.7,'r1']]){
    const p=c.project(x,.1,z)
    assert.equal(pick.band(p.x,p.y),id)
  }
  const d=destinazione(scene(w),[w],new Map([[w.id,'side+']]),{band:'r0'})
  rivestiMuro(w,d,tint('cemento'))
  assert.deepEqual(facciaCompleta(4,3,w.coatings['side+']).map(z=>z.finish.material),['marmo','intonaco','cemento','rovere'])
})
test('Modellazione · taglio fisico, inversione, scala e rimozione delle zone esterne',()=>{
  const w=divided()
  const {next}=dividiMuro(scene(w),w.id,2)
  const zones=next.items.map(i=>facciaCompleta(2,3,i.coatings['side+']).map(z=>z.finish.material))
  assert.deepEqual(zones,[['marmo','intonaco'],['marmo','pietra','rovere']])
  w.coatings=copyCoatings(w.coatings,true,4)
  const cut=w.coatings['side-'].band.cuts[0]
  assert.deepEqual(cut.line,{nx:-1,nz:0,d:-2})
  transform([w],{scale:2})
  assert.equal(w.coatings['side-'].band.cuts[1].height,4.8)
  assert.equal(check(scene(w)),'')
})
test('Modellazione · il caricamento rifiuta riferimenti circolari, zone vuote e proprietà estranee',()=>{
  for(const variant of [{region:'r0'},{height:.9,line:undefined},{line:{nx:0,nz:1,d:.95}},{extra:1}]){
    const w=divided()
    Object.assign(w.coatings['side+'].band.cuts[0],variant)
    assert.ok(check(scene(w)))
  }
})
test('Modellazione · muro multistrato nativo con porta, computo senza duplicare la muratura',()=>{
  const w=wall()
  w.openings.push({id:'p',kind:'door',at:1,w:1,h:2,sill:0})
  const [m]=apply(w,{tipo:'strati',layers:[{width:.02,...tint('intonaco')},{width:.18,...tint('mattone')}]})
  const rows=compute(scene(m)).rows
  assert.equal(rows.find(r=>r.id==='strato_muro_mattone').quantity,1.8)
  assert.equal(rows.find(r=>r.id==='strato_muro_intonaco').quantity,.2)
  assert.equal(rows.some(r=>r.id==='muratura'),false)
  assert.equal(m.openings.length,1)
  const c=camera(900,600,{unit:100,center:{x:2,y:0,z:1.5},plan:true,dx:0,dy:0})
  assert.deepEqual(geometry(c,scene(m),{}).faces,geometry(c,scene(w),{}).faces)
  m.strata[1].ratio=4
  assert.ok(check(scene(m)))
})
test('Modellazione · stratigrafia del solaio editabile in un secondo passaggio',()=>{
  const [m]=apply(floor(),{tipo:'strati',layers:[{width:.12,...tint('cemento')},{width:.05,...tint('marmo')}]})
  near(m.h,.17)
  const [other]=apply(m,{tipo:'strati',layers:[{width:.24,...tint('cemento')}]})
  near(other.h,.24);assert.equal(other.id,m.id)
  assert.equal(compute(scene(other)).rows.find(r=>r.id==='strato_solaio_cemento').quantity,2.88)
})
test('Modellazione · muro curvo a tratti sullo stesso piano, fase e categoria',()=>{
  const w={...wall(),phase:'new'}
  const s={...scene(w),meta:{groups:[],prices:{},parts:[],scenes:[],marks:[],tags:[{id:'mur',ids:[w.id],name:'Murature',hidden:false}],
    storeys:[{id:'p',name:'Piano',z:3,ids:[w.id],hidden:false}],activeStorey:'p'}}
  const {result,next,ids}=modellazione(s,[w.id],{tipo:'curvo',sag:.75,segments:16})
  assert.equal(result.length,16)
  near(result[7].b.y,.75)
  assert.deepEqual(result[0].a,w.a);assert.deepEqual(result.at(-1).b,w.b)
  assert(result.every((i,j)=>i.kind==='wall'&&i.phase==='new'&&(!j||i.a.x===result[j-1].b.x)))
  assert.deepEqual(next.meta.tags[0].ids,ids);assert.deepEqual(next.meta.storeys[0].ids,ids)
  assert.deepEqual(next.meta.groups[0].ids,ids)
})
test('Modellazione · parete inclinata ad altezza variabile, fondo nicchia e intradosso curvo',()=>{
  const w={...wall(),z:2}
  const [m]=apply(w,{tipo:'inclina',hA:2,hB:3,slope:.1})
  near(meshStats(m).volume,4*.2*2.5)
  near(Math.max(...m.vertices.map(p=>p.y)),.4)
  for(const side of [-1,1]){
    const [n]=apply(w,{tipo:'nicchia',width:1,height:1,sill:.5,at:1,depth:.12,side})
    near(meshStats(n).volume,2.4-.12)
  }
  const [a]=apply(w,{tipo:'arco',width:1,height:2,sill:0,at:2,rise:.5})
  near(meshStats(a).volume,2.4-.2*(1.5+Math.PI/8),.0002)
  assert.throws(()=>apply(w,{tipo:'nicchia',width:1,height:1,sill:.5,at:1,depth:.21}))
})
test('Modellazione · tetto solido da perimetro concavo con una, due e quattro falde',()=>{
  const f=floor()
  f.points.splice(2,1,{x:4,y:2},{x:3,y:2},{x:3,y:3})
  for(const shape of ['una','due','quattro'])for(const angle of [0,45,90]){
    const [mesh]=apply(f,{tipo:'tetto',z:2.8,rise:1,thickness:.15,shape,angle})
    near(meshStats(mesh).volume,11*.15)
    near(Math.min(...mesh.vertices.map(p=>p.z)),2.65)
  }
})
test('Modellazione · controsoffitto e veletta perimetrale',()=>{
  const [m]=apply(floor(),{tipo:'soffitto',z:2.4,thickness:.012})
  near(meshStats(m).volume,.012*12)
  const [v]=apply(floor(),{tipo:'veletta',z:2.2,width:.1,height:.2})
  near(meshStats(v).volume,14*.1*.2)
})
test('Modellazione · copia specchiata di un muro con verso porta e materiali fisici invertiti',()=>{
  const w=divided()
  w.openings.push({kind:'door',swing:1,at:2,w:1,h:2,sill:0,id:'p'})
  const [m]=apply(w,{tipo:'specchia',angle:90,distance:2,duplicate:true})
  near(m.a.x,8);near(m.b.x,4)
  assert.deepEqual(m.coatings['side-'],w.coatings['side+'])
  assert.notEqual(w.id,m.id);assert.notEqual(m.openings[0].id,'p')
  assert.equal(m.openings[0].swing,-1)
})
test('Modellazione · raccordo tangente e smusso anche su due segmenti consecutivi',()=>{
  const [m]=apply(floor(),{tipo:'raccorda',vertex:1,radius:.2})
  for(const p of m.points.slice(0,10))near(Math.hypot(p.x-.2,p.y-.2),.2)
  const [s]=apply(segment(0,0,2,0),{tipo:'smussa',radius:.1},segment(2,0,2,2))
  assert.equal(s.points.length,4);near(s.points[1].x,1.9);near(s.points[2].y,.1)
})
test('Modellazione · estendi e taglia fino alla retta di riferimento senza spostare i vani',()=>{
  const w=wall()
  w.openings.push({kind:'door',at:2,w:.9,h:2.1,sill:0,id:'p'})
  const [m]=apply(w,{tipo:'estendi',end:'b'},segment(6,0,6,1))
  assert.equal(m.b.x,6)
  const [t]=apply(w,{tipo:'taglia',end:'a'},segment(1,0,1,1))
  assert.equal(t.a.x,1);assert.equal(t.openings[0].at,1)
  assert.throws(()=>apply(w,{tipo:'taglia',end:'a'},segment(2,0,2,1)))
})
