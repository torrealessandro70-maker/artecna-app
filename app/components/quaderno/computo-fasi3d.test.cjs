/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test}=require('node:test')
const assert=require('node:assert/strict')
const computations=import('../../../public/quaderno-3d/v1/editor/computo.js')
const workbook=import('../../../public/quaderno-3d/v1/editor/computo-xlsx.js')
const project=import('../../../public/quaderno-3d/v1/editor/project.js')
const library=import('../../../public/quaderno-3d/v1/editor/catalogo.js')
const p=(x,y)=>({x,y})
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' ≠ '+b)
const row=(data,id)=>data.rows.find(r=>r.id===id)
function scene(){
  const wall={kind:'wall',color:'#efede4',a:p(0,0),b:p(3,4),h:3,t:.2,openings:[]}
  const floor={kind:'floor',points:[p(0,0),p(4,0),p(4,3),p(0,3)],h:.1,material:'pietra',color:'#efede4'}
  return {name:'Interventi',items:[
    {...wall,id:'conservato'},
    {...wall,id:'rimosso',phase:'demo',openings:[
      {id:'p',kind:'door',at:1,w:1,h:2,sill:0},
      {id:'f',kind:'window',at:3,w:1.5,h:1,sill:1}
    ]},
    {...wall,id:'aggiunto',phase:'new',a:p(1,1),b:p(5,1),t:.1,openings:[
      {id:'p2',kind:'door',at:2,w:1,h:2,sill:0}
    ]},
    {...floor,id:'pav1',phase:'demo'},{...floor,id:'pav2',phase:'new'}
  ]}
}

test('Computo per fasi · lo stato di fatto e il progetto includono i muri conservati una volta sola',async()=>{
  const {compute,computePhases}=await computations
  const model=scene(),original=structuredClone(model)
  const before=compute(model,{},{phaseView:'before'})
  const after=compute(model,{},{phaseView:'after'})
  const work=compute(model)
  assert.deepEqual(work,computePhases(model))
  assert.equal(work.phaseView,'work')
  assert.equal(before.stats.length,10)
  assert.equal(after.stats.length,9)
  assert.equal(work.stats.length,9)
  assert.equal(work.stats.walls,2)
  for(const key of ['walls','length','gross','net','openings','volume','doors','windows','floors']){
    near(before.stats[key]-work.phases.demo.stats[key]+work.phases.new.stats[key],after.stats[key])
  }
  assert.equal(work.quoted,0)
  assert(work.rows.every(r=>r.price===null&&r.amount===null))
  assert.deepEqual(model,original)
  assert.throws(()=>computePhases(model,{},{phaseView:'altro'}),/fase/)
})

test('Computo per fasi · detrazione dei vani, rimozioni a pezzo e nessuna doppia finitura',async()=>{
  const {compute}=await computations
  const demo=compute(scene(),{},{phaseView:'demo'})
  assert.equal(demo.stats.gross,15)
  assert.equal(demo.stats.openings,3.5)
  assert.equal(demo.stats.net,11.5)
  near(demo.stats.volume,2.3)
  assert.deepEqual(demo.rows.map(r=>[r.id,r.unit,r.quantity]),[
    ['demo_muratura','m³',2.3],['demo_porta_1000_2000','cad',1],
    ['demo_finestra_1500_1000','cad',1],['demo_pavimento_pietra','m²',12]
  ])
  assert.match(row(demo,'demo_porta_1000_2000').description,/Rimozione porta/)
  const added=compute(scene(),{},{phaseView:'new'})
  assert.equal(row(added,'new_muratura').quantity,1)
  assert.equal(row(added,'new_pareti').quantity,20)
  assert.equal(row(added,'new_battiscopa').quantity,6)
  assert.equal(row(added,'new_porta_1000_2000').quantity,1)
  assert.equal(added.stats.windows,0)
})

test('Computo per fasi · il prezzo a m² esclude quello a m³, anche dopo il salvataggio',async()=>{
  const {compute}=await computations
  const {meta,check}=await project
  const model=scene()
  const prices={muratura:17,demo_muratura:100,demo_muratura_m2:5,new_muratura:21.12,new_pavimento_pietra:0}
  const volume=compute(model,prices)
  assert.equal(volume.total,251.12)
  assert.equal(volume.quoted,3)
  assert.equal(volume.phases.demo.total,230)
  assert.equal(volume.phases.new.total,21.12)
  assert.equal(row(volume,'demo_muratura_m2'),undefined)
  Object.assign(meta(model),{prices,demoUnit:'m2'})
  const saved=JSON.parse(JSON.stringify(model))
  assert.equal(check(saved),'')
  const surface=compute(saved,saved.meta.prices)
  assert.equal(surface.total,78.62)
  assert.equal(row(surface,'demo_muratura'),undefined)
  assert.equal(row(surface,'demo_muratura_m2').quantity,11.5)
  assert.equal(row(surface,'demo_muratura_m2').unit,'m²')
  assert.equal(compute(saved,prices,{phaseView:'demo',demoUnit:'m3'}).total,230)
  for(const phaseView of ['before','after']){
    const report=compute(saved,prices,{phaseView})
    assert.equal(report.quoted,1)
    assert.equal(row(report,'muratura').price,17)
  }
})

test('Computo per fasi · disegno precedente senza fasi e passaggio esplicito agli interventi',async()=>{
  const {compute}=await computations
  const model={name:'Archivio',items:[scene().items[0]]}
  const original=compute(model,{muratura:7.25})
  assert.equal(original.total,21.75)
  assert.equal(original.phaseView,undefined)
  assert.equal(row(original,'muratura').description,'Volume di muratura al netto dei vani')
  assert.equal(compute(model,{muratura:7.25},{phaseView:'work'}).rows.length,0)
  assert.equal(compute(model,{muratura:7.25},{phaseView:'before'}).total,21.75)
  model.items[0].phase='new'
  assert.equal(compute(model,{muratura:7.25}).quoted,0)
})

test('Computo per fasi · gruppi, materiali, codici validi e rimozione dei solidi',async()=>{
  const {compute}=await computations
  const {check,group}=await project
  const {creaOggetto}=await library
  const model=creaOggetto('in-bidet')
  group(model,model.items.map(i=>i.id),'Arredo')
  for(const item of model.items)item.phase='demo'
  const grouped=compute(model)
  assert.equal(grouped.rows.length,1)
  assert.equal(row(grouped,'demo_oggetto_in_bidet').quantity,1)
  model.meta.prices={demo_oggetto_in_bidet:50}
  assert.equal(check(model),'')
  const byMaterial=compute(model,model.meta.prices,{byMaterial:true})
  assert.equal(byMaterial.quoted,0)
  assert(byMaterial.stats.solids>0)
  assert(!byMaterial.rows.some(r=>r.id.includes('rivestimento')))
  model.items[0].phase='new'
  assert.equal(compute(model,model.meta.prices).stats.objects,0)
})

test('Computo per fasi · rispetta il filtro dei piani e delle categorie ricevuto dal disegno',async()=>{
  const {compute}=await computations
  const {meta,visible}=await project
  const model=scene(),m=meta(model)
  m.storeys=[
    {id:'terra',name:'Terra',z:0,hidden:false,ids:['rimosso','pav1']},
    {id:'primo',name:'Primo',z:3,hidden:false,ids:['conservato','aggiunto','pav2']}
  ]
  m.activeStorey='terra'
  m.tags.push({id:'cat',name:'Pavimenti',hidden:true,ids:['pav1','pav2']})
  const all=compute(visible(model,true))
  assert.equal(all.stats.walls,2)
  assert.equal(all.stats.floors,0)
  m.storeys[1].hidden=true
  const ground=compute(visible(model,true))
  assert.equal(ground.stats.walls,1)
  assert.equal(ground.phases.new.rows.length,0)
})

test('Computo per fasi · CSV ed Excel distinguono le lavorazioni e mantengono le formule',async()=>{
  const {compute,tabellaComputo,csvComputo}=await computations
  const {excel}=await workbook
  const result=compute(scene(),{demo_muratura:2.5,new_muratura:11.2})
  const csv=csvComputo(result),table=tabellaComputo(result)
  const xlsx=new TextDecoder().decode(excel(table))
  for(const output of [csv,xlsx]){
    assert.match(output,/Demolizioni · Muratura/)
    assert.match(output,/Nuove costruzioni · Volume di muratura/)
    assert.doesNotMatch(output,/Stato di fatto/)
  }
  assert.equal(table.length,result.rows.length+2)
  assert.equal(table.at(-1)[5],16.95)
  assert.match(xlsx,/ROUND\(D2\*E2,2\)/)
  assert.match(xlsx,/SUM\(F2:F\d+\)/)
})
