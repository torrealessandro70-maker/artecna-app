/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let project,makeWall,makeRoom,demolisciTratto,coloriFasi,compute
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  project=await import(dir+'project.js')
  ;({makeWall,makeRoom}=await import(dir+'geometry.js'))
  ;({demolisciTratto}=await import(dir+'tratto-demolizione.js'))
  ;({coloriFasi}=await import(dir+'fasi.js'))
  ;({compute}=await import(dir+'computo.js'))
})
const start={x:0,y:0},end={x:4,y:0}
const wall=()=>makeWall(start,end,3,.2)
const model=(...items)=>({name:'Ambienti',items})
const sample=()=>({
  'side+':{color:'#125471',material:'pv_gres_sabbia',
    finish:{width:.6,height:.3,joint:.002,grout:'#a1b2c3',angle:90,layout:'half'}},
  'side-':{color:'#f2ede4',material:'intonaco'},
  top:{color:'#177799'},a:{color:'#112233'},b:{color:'#445566'},reveal:{color:'#554433'}
})

test('Facce del muro · riapertura, copia, scala e rotazione preservano i rivestimenti',()=>{
  const scene=model(...makeRoom(start,{x:4,y:3})),room=project.classic(scene)
  assert.ok(room)
  const w=scene.items[1]
  w.coatings=sample()
  const saved=JSON.parse(JSON.stringify(scene))
  assert.equal(project.check(saved),'')
  assert.deepEqual(saved,scene)
  assert.deepEqual(project.classic(saved),room)
  const [next]=project.transform(project.fresh([w]),{scale:1.5,angle:Math.PI})
  assert.equal(project.check(model(next)),'')
  assert.deepEqual(next.coatings,sample())
  next.coatings['side+'].finish.width=.5
  assert.equal(w.coatings['side+'].finish.width,.6)
})

test('Facce del muro · invertendo l’asse si scambiano lati e testate anche se manca un lato',()=>{
  const c=sample(),reversed=project.copyCoatings(c,true)
  assert.deepEqual(reversed['side-'],c['side+'])
  assert.deepEqual(reversed['side+'],c['side-'])
  assert.deepEqual(reversed.a,c.b)
  assert.deepEqual(reversed.b,c.a)
  assert.deepEqual(reversed.top,c.top)
  assert.deepEqual(reversed.reveal,c.reveal)
  assert.deepEqual(project.copyCoatings(reversed,true),c)
  const one=project.copyCoatings({'side-':c['side+']},true)
  assert.deepEqual(one,{'side+':c['side+']})
  one['side+'].finish.width=1
  assert.deepEqual(c,sample())
})

test('Facce del muro · accetta solo rivestimenti completi su facce note e muri',()=>{
  const check=coatings=>project.check(model({...wall(),coatings}))
  const c=sample(),face=c['side+']
  for(const key of Object.keys(c))assert.equal(check({[key]:c[key]}),'')
  assert.equal(check({a:{color:face.color,finish:face.finish}}),'')
  for(const bad of [{},null,[],undefined,true,'',1,{side:face},{...c,other:face},
    JSON.parse('{"__proto__":{"color":"#000000"}}')])assert.ok(check(bad))
  for(const bad of [false,null,{},[],{material:'intonaco'},{color:['#00ff00']},{color:'red'},
    {...face,material:'constructor'},{...face,material:null},{...face,material:'sconosciuto'},
    {...face,extra:1},{...face,finish:{...face.finish,joint:.4}},{...face,finish:[]}
  ])assert.ok(check({...c,reveal:bad}))
  const floor=makeRoom(start,{x:4,y:3})[0]
  assert.ok(project.check(model({...floor,coatings:c})))
  const scene=model(wall())
  const part=project.symbol(scene.items,'Parete')
  project.meta(scene).parts.push(part)
  part.items[0].coatings=c
  assert.equal(project.check(scene),'')
  part.items[0].coatings.a.color='#777'
  assert.ok(project.check(scene))
})

test('Facce del muro · taglio di demolizione senza rivestire le nuove testate',()=>{
  const w=wall()
  w.coatings=sample()
  const {next}=demolisciTratto(model(w),w.id,3,1)
  const [first,mid,last]=next.items.map(i=>i.coatings)
  assert.deepEqual(first.a,w.coatings.a)
  assert.deepEqual(last.b,w.coatings.b)
  assert.equal(first.b,undefined)
  assert.equal(last.a,undefined)
  assert.equal(mid.a,undefined)
  assert.equal(mid.b,undefined)
  assert.equal(coloriFasi(next,'compare').items[1].coatings,undefined)
  mid['side+'].finish.width=.15
  assert.deepEqual(w.coatings,sample())
  assert.deepEqual(first['side+'],w.coatings['side+'])
  assert.equal(project.check(next),'')
  w.coatings={a:sample().a}
  const parts=demolisciTratto(model(w),w.id,0,1).next.items
  assert.deepEqual(parts[0].coatings,w.coatings)
  assert.equal('coatings'in parts[1],false)
})

test('Facce del muro · m² netti ripartiti per materiale senza duplicare muratura e vani',()=>{
  const w=wall(),scene=model(w)
  w.material='mattone'
  w.openings.push({id:'porta',kind:'door',at:2,w:1,h:2,sill:0})
  const original=compute(scene)
  const rows=data=>data.rows.filter(r=>r.id.startsWith('pareti'))
  assert.equal(rows(original)[0].quantity,20)
  w.coatings={...sample()}
  delete w.coatings['side-']
  const split=compute(scene)
  assert.deepEqual(split.stats,original.stats)
  assert.deepEqual(rows(split).map(r=>r.quantity),[10,10])
  assert.match(rows(split)[0].description,/60 × 30 cm/)
  assert.equal(rows(split)[1].id,'pareti_mattone')
  assert.deepEqual(split.rows.slice(2),original.rows.slice(1))
  w.coatings['side-']={color:'#112233'}
  assert.match(rows(compute(scene))[1].description,/#112233/)
  w.coatings['side-']=sample()['side+']
  assert.deepEqual(rows(compute(scene)).map(r=>r.quantity),[20])
  w.phase='demo'
  assert.ok(!compute(scene).rows.some(r=>r.id.includes('pareti')))
  assert.equal(compute(scene).stats.volume,2)
})
