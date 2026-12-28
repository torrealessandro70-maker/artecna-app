/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let compute,finishes
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({compute}=await import(dir+'computo.js'))
  ;({finishes}=await import(dir+'project.js'))
})
const tinta=material=>({material,color:finishes[material][1]})
const fascia=(height=1.2,lower='pv_metro',upper='intonaco')=>({
  ...tinta(lower),band:{height,upper:tinta(upper)}
})
const taglio=(nx,nz,d)=>({...tinta('pv_metro'),band:{line:{nx,nz,d},upper:tinta('intonaco')}})
function parete(){
  return {id:'muro',kind:'wall',a:{x:1,y:0},b:{x:5,y:0},h:2.8,t:.2,z:3.1,
    ...tinta('mattone'),openings:[
      {id:'p',kind:'door',at:.6,sill:0,h:2.1,w:.9},
      {id:'f',kind:'window',at:2.15,sill:.9,h:1.2,w:1.2},
      {id:'v',kind:'void',at:3.4,sill:.3,h:1.8,w:.5}
    ]}
}
const righe=(data,prefix='pareti')=>data.rows.filter(r=>r.id.startsWith(prefix))
const superfici=(data,prefix)=>Object.fromEntries(righe(data,prefix).map(r=>[r.id,r.quantity]))

test('Fasce · a 120 cm detrae le sole porzioni di porta, finestra e foro nella fascia',()=>{
  const wall=parete(),scene={items:[wall]}
  const base=compute(scene)
  wall.coatings={'side+':fascia()}
  const data=compute(scene,{pareti_pv_metro:40,pareti_intonaco:10})
  // 4 × 1,20 − (0,90 × 1,20 + 1,20 × 0,30 + 0,50 × 0,90).
  assert.deepEqual(superfici(data),{pareti_pv_metro:2.91,pareti_intonaco:4.06,pareti_mattone:6.97})
  assert.deepEqual(data.stats,base.stats)
  const altri=d=>d.rows.filter(r=>!r.id.startsWith('pareti'))
  assert.deepEqual(altri(data),altri(base))
  assert.equal(data.quoted,2)
  assert.equal(data.total,157)
  wall.z=0
  assert.deepEqual(superfici(compute(scene)),superfici(data))
})

test('Fasce · due quote diverse sui due lati, vano intero sopra o sotto il taglio',()=>{
  const wall=parete(),scene={items:[wall]}
  wall.coatings={'side+':fascia(.3),'side-':fascia(2.1,'marmo','pietra')}
  const data=compute(scene)
  assert.deepEqual(superfici(data),{pareti_pv_metro:.93,pareti_intonaco:6.04,pareti_marmo:4.17,pareti_pietra:2.8})
  assert.ok(Math.abs(righe(data).reduce((n,r)=>n+r.quantity,0)-data.stats.net*2)<1e-8)
})

test('Fasce · taglio verticale attraverso la finestra, anche con normale invertita',()=>{
  const wall=parete(),scene={items:[wall]}
  wall.coatings={'side+':taglio(1,0,2)}
  // Il tratto da A copre la porta e 45 cm della finestra.
  assert.deepEqual(superfici(compute(scene)),{pareti_pv_metro:3.17,pareti_intonaco:3.8,pareti_mattone:6.97})
  wall.coatings={'side+':taglio(-1,0,-2)}
  assert.deepEqual(superfici(compute(scene)),{pareti_pv_metro:3.8,pareti_intonaco:3.17,pareti_mattone:6.97})
})

test('Fasce · le due diagonali sottraggono le intersezioni esatte con porta, finestra e foro',()=>{
  const wall=parete(),scene={items:[wall]}
  wall.h=3
  wall.openings=[
    {kind:'door',id:'p',at:.5,w:1,sill:0,h:2},
    {kind:'window',id:'f',at:2,w:2,sill:.75,h:1.5},
    {kind:'void',id:'v',at:3.5,w:1,sill:2.25,h:.75}
  ]
  wall.coatings={'side-':taglio(-.6,.8,0)}
  // Sotto la diagonale crescente 6 m² meno tre triangoli di 0,375, 1,5 e 0,375 m².
  assert.deepEqual(superfici(compute(scene)),{pareti_mattone:6.25,pareti_pv_metro:3.75,pareti_intonaco:2.5})
  wall.coatings={'side-':taglio(.6,.8,2.4)}
  // Sotto la diagonale decrescente restano da detrarre porta intera e mezza finestra.
  assert.deepEqual(superfici(compute(scene)),{pareti_mattone:6.25,pareti_pv_metro:2.5,pareti_intonaco:3.75})
  wall.a={x:10,y:15};wall.b={x:7.6,y:18.2}
  assert.deepEqual(superfici(compute(scene)),{pareti_mattone:6.25,pareti_pv_metro:2.5,pareti_intonaco:3.75})
})

test('Fasce · una retta orizzontale dà lo stesso computo della quota digitata',()=>{
  const wall=parete(),scene={items:[wall]}
  for(const height of [.25,.3,.9,1.2,2.1,2.6]){
    wall.coatings={'side+':fascia(height)}
    const data=compute(scene)
    wall.coatings={'side+':taglio(0,1,height)}
    assert.deepEqual(compute(scene),data)
  }
})

test('Fasce · una sola tariffa per finiture uguali, prezzi distinti per i formati',()=>{
  const wall=parete(),scene={items:[wall]}
  wall.openings=[]
  const lower=fascia(1.2,'pv_metro','pv_metro')
  wall.coatings={'side+':lower,'side-':fascia()}
  assert.deepEqual(superfici(compute(scene)),{pareti_pv_metro:16,pareti_intonaco:6.4})
  const finish={width:.6,height:.3,joint:.002,grout:'#fafafa',layout:'straight',angle:0}
  lower.finish=finish
  lower.band.upper.finish={...finish,height:.6}
  const custom=righe(compute(scene),'pareti_pv_metro_')
  assert.deepEqual(custom.map(r=>r.quantity),[4.8,6.4])
  assert.match(custom[0].description,/60 × 30 cm/)
  assert.match(custom[1].description,/60 × 60 cm/)
  assert.equal(compute(scene,{[custom[0].id]:10,[custom[1].id]:15}).total,144)
})

test('Fasce · in demolizione nessuna finitura, in costruzione e progetto stesso netto',()=>{
  const wall=parete(),scene={items:[wall]}
  wall.coatings={'side+':fascia()}
  const reference=superfici(compute(scene))
  wall.phase='demo'
  assert.deepEqual(superfici(compute(scene,{}, {phaseView:'before'})),reference)
  const demolition=compute(scene,{}, {demoUnit:'m2'})
  assert.equal(demolition.rows.some(r=>r.id.includes('pareti')),false)
  assert.equal(demolition.rows.find(r=>r.id.startsWith('demo_muratura_m2')).quantity,6.97)
  wall.phase='new'
  assert.deepEqual(superfici(compute(scene,{}, {phaseView:'after'})),reference)
  assert.deepEqual(superfici(compute(scene),'new_pareti'),{new_pareti_pv_metro:2.91,new_pareti_intonaco:4.06,new_pareti_mattone:6.97})
})
