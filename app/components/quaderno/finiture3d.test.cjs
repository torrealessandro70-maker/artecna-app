/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let project,makeRoom,asMesh,extrudePlane,strokeContour,analizzaPareti,creaPareti,demolisciTratto,coloriFasi,compute,creaSuperficie
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  project=await import(dir+'project.js')
  ;({makeRoom}=await import(dir+'geometry.js'))
  ;({asMesh,extrudePlane}=await import(dir+'kernel.js'))
  ;({strokeContour}=await import(dir+'ciclo-linee.js'))
  ;({analizzaPareti,creaPareti}=await import(dir+'trasforma-muro.js'))
  ;({demolisciTratto}=await import(dir+'tratto-demolizione.js'))
  ;({coloriFasi}=await import(dir+'fasi.js'))
  ;({compute}=await import(dir+'computo.js'))
  ;({creaSuperficie}=await import(dir+'superfici.js'))
})
const finish=()=>({width:.6,height:1.2,joint:.003,grout:'#a2B5c8',angle:22.5,layout:'third'})
const room=()=>({name:'Soggiorno',items:makeRoom({x:0,y:0},{x:4,y:3})})
const check=(...items)=>project.check({name:'Campioni',items})

test('Finiture · salvataggio, riapertura, copia e scala conservano i moduli in metri',()=>{
  const scene=room(),before=project.classic(scene)
  assert.ok(before)
  assert.equal(project.check(scene),'')
  const [floor,wall]=scene.items
  Object.assign(floor,{material:'pv_gres_sabbia',finish:finish()})
  Object.assign(wall,{material:'mattone',finish:{...finish(),angle:90,layout:'half'}})
  scene.items[2].finish=finish()
  const saved=JSON.parse(JSON.stringify(scene))
  assert.equal(project.check(saved),'')
  assert.deepEqual(saved,scene)
  assert.deepEqual(project.classic(saved),before)
  const [copy]=project.transform(project.fresh([floor]),{angle:Math.PI/2,scale:2})
  assert.equal(check(copy),'')
  assert.deepEqual(copy.finish,finish())
  assert.notDeepEqual(copy.points,floor.points)
  copy.finish.width=.3
  assert.equal(floor.finish.width,.6)
})

test('Finiture · soli campi previsti, valori finiti, formati e fughe nei limiti',()=>{
  const [floor]=room().items,valid=f=>check({...floor,finish:f})
  for(const layout of ['original','straight','half','third','herringbone']){
    assert.equal(valid({...finish(),layout,width:.01,height:20,joint:0,angle:0}),'')
    assert.equal(valid({...finish(),layout,joint:.05,angle:359.99}),'')
  }
  for(const name of Object.keys(finish())){
    const f=finish()
    delete f[name]
    assert.ok(valid(f))
  }
  for(const bad of [null,undefined,[],true,1,'',{},Object.create(finish())])assert.ok(valid(bad))
  for(const fields of [
    {width:.0099},{height:20.01},{width:NaN},{height:Infinity},{width:'0.3'},
    {joint:-.01},{joint:.051},{joint:NaN},{width:.01,joint:.01},{height:.01,joint:.02},
    {grout:'#123'},{grout:['#112233']},{grout:'#ff000000'},{grout:'red'},
    {angle:-1},{angle:360},{angle:Infinity},{angle:'45'},{layout:'diagonal'},
    {layout:['half']},{extra:true},{constructor:'test'}
  ])assert.ok(valid({...finish(),...fields}))
  assert.ok(check({...floor,finish:finish(),material:'inesistente'}))
})

test('Finiture · linee e aperture escluse, componenti interni validati',()=>{
  const [floor,wall]=room().items
  const path=project.path(floor.points)
  assert.equal(check(path),'')
  assert.ok(check({...path,finish:finish()}))
  wall.openings.push({id:'porta',kind:'door',at:2,w:.9,h:2.1,sill:0})
  assert.equal(check(wall),'')
  wall.openings[0].finish=finish()
  assert.ok(check(wall))
  const scene=room(),part=project.symbol([{...floor,finish:finish()}],'Campione')
  project.meta(scene).parts.push(part)
  assert.equal(project.check(scene),'')
  part.items[0].finish.height=0
  assert.ok(project.check(scene))
})

test('Finiture · il taglio di una faccia e l’estrusione conservano la posa',()=>{
  const [floor]=room().items
  const sheet={...floor,kind:'solid',h:0,material:'pv_gres_sabbia',finish:finish()}
  const split=strokeContour([],[{x:2,y:0},{x:2,y:3}],[sheet])
  assert.equal(split.created.length,2)
  const solids=split.created.map(c=>c.item)
  assert.equal(check(...solids),'')
  for(const solid of solids){
    assert.deepEqual(solid.finish,finish())
    assert.notEqual(solid.finish,sheet.finish)
    assert.deepEqual(asMesh({...solid,h:.05}).finish,finish())
  }
  const vertical={...project.closedLine([{x:0,y:0,z:0},{x:3,y:0,z:0},{x:3,y:0,z:2},{x:0,y:0,z:2}]),finish:finish()}
  const mesh=extrudePlane(vertical,.15)
  assert.equal(check(vertical),'')
  assert.equal(check(mesh),'')
  assert.deepEqual(mesh.finish,finish())
})

test('Finiture · conversione in muro e demolizione parziale mantengono il rivestimento',()=>{
  const wall={...project.surface(project.rectify({x:0,y:0},{x:4,y:.15}),2.8),material:'pv_metro',finish:finish()}
  const plan=analizzaPareti({name:'Studio',items:[wall]},[wall.id])
  const walls=creaPareti(plan,{t:.15,side:'center',h:2.8})
  assert.equal(walls.length,1)
  assert.deepEqual(walls[0].finish,finish())
  const {next}=demolisciTratto({name:'Studio',items:walls},wall.id,1,2)
  assert.equal(project.check(next),'')
  assert.equal(next.items.length,3)
  const view=coloriFasi(next,'compare')
  assert.equal(view.items[1].finish,undefined)
  for(const i of next.items)assert.deepEqual(i.finish,finish())
  next.items[0].finish.angle=90
  assert.equal(next.items[1].finish.angle,22.5)
})

test('Finiture · computo per formato e colore, con prezzi separati e compatibilità storica',()=>{
  const [floor]=room().items
  floor.material='pv_gres_sabbia'
  const model={name:'Computo',items:[floor]}
  const old=compute(model).rows[0]
  assert.equal(old.id,'pavimento_pv_gres_sabbia')
  assert.match(old.description,/120 × 120/)
  const copies=Array.from({length:4},()=>project.fresh([floor])[0])
  // Quattro zone distinte. Le copie geometricamente sovrapposte sono detratte dal computo.
  copies.forEach((copy,i)=>{
    for(const point of copy.points)point.x+=4*(i+1)
    copy.finish=finish()
  })
  copies[1].color=copies[1].color.toUpperCase()
  copies[2].finish.width=.3
  copies[3].color='#bb2312'
  model.items.push(...copies)
  const {rows}=compute(model)
  assert.equal(rows.length,4)
  assert.deepEqual(rows.map(r=>r.quantity),[12,24,12,12])
  assert.match(rows[1].description,/60 × 120 cm/)
  assert.match(rows[2].description,/30 × 120 cm/)
  assert.match(rows[3].description,/#bb2312/)
  for(const r of rows.slice(1))assert.doesNotMatch(r.description,/120 × 120/)
  project.meta(model).prices={[old.id]:10,[rows[2].id]:30}
  const saved=JSON.parse(JSON.stringify(model))
  assert.equal(project.check(saved),'')
  assert.equal(compute(saved,saved.meta.prices).total,12*10+12*30)
})

test('Finiture · il computo del pannello compatto misura una volta sola il lato utile',()=>{
  for(const key of ['pv-gres-sabbia','pv-metro','pv-carrara']){
    const model=creaSuperficie(key)
    const group=project.group(model,model.items.map(i=>i.id),'Campione')
    const original=compute(model).rows[0]
    assert.equal(original.id,'superficie_'+key.replaceAll('-','_'))
    const [base]=model.items
    model.items=[base]
    group.ids=[base.id]
    Object.assign(base,{finish:{...finish(),width:.12345},material:'pv_travertino_argento',phase:'demo'})
    project.transform([base],{angle:Math.PI/5})
    const {rows}=compute(model)
    assert.equal(rows.length,1)
    assert.equal(rows[0].quantity,original.quantity)
    assert.equal(rows[0].unit,'m²')
    assert.match(rows[0].description,/Travertino Silver · 12,345 × 120 cm/)
    model.meta.prices={[rows[0].id]:20}
    assert.equal(project.check(model),'')
  }
})

test('Finiture · i codici di prezzo ammettono tutti i campioni al formato massimo',()=>{
  const solid=project.surface(project.rectify({x:0,y:0},{x:2,y:1}),.1)
  solid.phase='new'
  solid.finish={...finish(),width:20,height:20}
  const scene={name:'Campioni',items:[solid]}
  const {prices}=project.meta(scene)
  for(const material of Object.keys(project.finishes)){
    solid.material=material
    for(const row of compute(scene).rows)prices[row.id]=10
  }
  assert.equal(Object.keys(prices).length,2*Object.keys(project.finishes).length)
  assert.equal(project.check(scene),'')
})
