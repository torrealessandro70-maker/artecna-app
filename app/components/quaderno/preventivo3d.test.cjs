/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let makeRoom,api,exporter,preventivoValido
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({makeRoom}=await import(base+'geometry.js'))
  api=await import(base+'preventivo-misure.js')
  exporter=await import(base+'preventivo-export.js')
  ;({preventivoValido}=await import(base+'preventivo-dati.js'))
})
const model=()=>({name:'Casa',items:makeRoom({x:0,y:0},{x:4,y:3},3,.2)})
function setup(){
  const scene=model(),estimate={scope:'ambienti:after',type:'preventivo',rows:[]}
  const bases=api.basiPreventivo(scene,estimate.scope)
  return {scene,estimate,bases}
}

test('Preventivo · le lavorazioni evitano doppioni sulla stessa misura e voce di partenza',()=>{
  const {estimate,bases}=setup()
  let d=api.aggiungiVoci(estimate,bases,'rasatura')
  d=api.aggiungiVoci(d,bases,'pittura')
  d=api.aggiungiVoci(d,bases,'fissativo')
  d=api.aggiungiVoci(d,bases,'demolizione')
  d=api.aggiungiVoci(d,bases,'intonaco')
  d=api.aggiungiVoci(d,bases,'battiscopa')
  d=api.aggiungiVoci(d,bases,'base')
  assert.equal(d.rows.length,12)
  assert.equal(d.rows.at(-1).description.includes('Pavimento'),true)
  assert.equal(d.rows.find(r=>r.task==='battiscopa').quantity,14)
  assert.equal(d.rows.find(r=>r.task==='pittura'&&r.description.includes('Pareti')).quantity,42)
  assert.throws(()=>api.aggiungiVoci(d,bases,'pittura'),/già inserita/)
  assert.throws(()=>api.aggiungiVoci(d,bases,'base'),/già inserita/)
  assert.equal(estimate.rows.length,0)
})

test('Preventivo · il computo complessivo e gli ambienti sono scelte alternative',()=>{
  const {scene,bases}=setup()
  const generale=api.basiPreventivo(scene,'computo:after')
  assert.equal(generale.find(x=>x.key.startsWith('pareti')).quantity,88.8)
  assert.equal(bases.find(x=>x.key.includes('|wall')).quantity,42)
  assert.throws(()=>api.basiPreventivo(scene,'miscela'),/fonte/)
  scene.items[1].phase='demo'
  assert(api.basiPreventivo(scene,'computo:work').every(x=>x.key.startsWith('demo_')))
})

test('Preventivo · prezzo per unità, manodopera e sfrido solo sul fabbisogno',()=>{
  const {estimate,bases}=setup()
  const d=api.aggiungiVoci(estimate,[bases[0]],'rivestimento')
  Object.assign(d.rows[0],{material:'Gres',usage:1,cost:18.5,waste:10,hours:.5,rate:24,price:45})
  const data=api.analisiPreventivo(d)
  assert.equal(data.total,540)
  assert.equal(data.hours,6)
  assert.equal(data.labor,144)
  assert.equal(data.materials[0].quantity,13.2)
  assert.equal(data.supplies,244.2)
  assert.equal(data.expenses,388.2)
  assert.equal(data.balance,151.8)
})

test('Preventivo · distinta aggregata per materiale, UM e costo senza aggregare prezzi diversi',()=>{
  const {estimate,bases}=setup()
  const d=api.aggiungiVoci(estimate,bases,'pittura')
  for(const r of d.rows)Object.assign(r,{material:'Lavabile',mu:'l',usage:.15,cost:10,waste:10})
  const data=api.analisiPreventivo(d)
  assert.equal(data.materials.length,1)
  assert.equal(data.materials[0].quantity,8.91)
  assert.equal(data.supplies,89.1)
  assert.equal(data.unpriced,2)
  assert.equal(data.balance,null)
  d.rows[0].cost=9
  assert.equal(api.analisiPreventivo(d).materials.length,2)
})

test('Preventivo · listini ARTECNA e Sicilia, +25% solo esplicito, UM incompatibili rifiutate',()=>{
  const {bases}=setup(),row=api.creaVoce(bases[0])
  const entry={codice:'A.1',prezzo_unitario:'20,00',unita_misura:'mq'}
  assert.equal(api.voceDaListino(row,entry,'ARTECNA',true).price,20)
  assert.equal(api.voceDaListino(row,entry,'SIC24').price,20)
  assert.equal(api.voceDaListino(row,entry,'SIC24',true).price,25)
  assert.throws(()=>api.voceDaListino(row,{...entry,unita_misura:'ml'},'ARTECNA'),/misura/)
  assert.throws(()=>api.voceDaListino(row,{...entry,prezzo_unitario:null},'SIC24'),/Prezzo/)
})

test('Preventivo · variazione di geometria proposta con vecchie e nuove quantità, originale inalterato',()=>{
  const {scene,estimate,bases}=setup()
  const d=api.aggiungiVoci(estimate,bases,'pittura')
  d.rows.forEach(r=>{r.price=10})
  const next=api.applicaPreventivo(scene,d)
  const original=JSON.stringify(next.meta.estimate)
  next.items[1].openings.push({id:'door',kind:'door',at:2,w:1,sill:0,h:2.1})
  const diff=api.confrontoPreventivo(next.meta.estimate,api.basiPreventivo(next,d.scope))
  assert.equal(diff.changes.length,1)
  assert.equal(diff.changes[0].old.quantity,42)
  assert.equal(diff.changes[0].next.quantity,39.9)
  assert.equal(api.analisiPreventivo(diff.next).total,519)
  assert.equal(JSON.stringify(next.meta.estimate),original)
  next.items.pop()
  const gone=api.confrontoPreventivo(d,api.basiPreventivo(next,d.scope))
  assert.equal(gone.next.rows.length,0)
  assert(gone.changes.every(r=>r.next===null))
})

test('Preventivo · variante e CSV cliente escludono tariffe e distinta interna, protezione celle',()=>{
  const {estimate,bases}=setup()
  const d=api.aggiungiVoci(estimate,[bases[0]],'rivestimento')
  d.type='variante'
  Object.assign(d.rows[0],{price:35.2,material:'Materiale interno',description:'=1+1',cost:18.45})
  const data=api.analisiPreventivo(d)
  const txt=exporter.testoPreventivo('Test',data)
  assert.match(txt,/Variante di cantiere/)
  assert.match(txt,/422,40/)
  assert(!txt.includes('Materiale interno'))
  assert(!exporter.csvPreventivo(data).includes('Materiale interno'))
  assert(exporter.csvPreventivo(data).includes("'=1+1"))
  assert(exporter.csvPreventivo(data,true).includes('Materiale interno'))
})

test('Preventivo · il modello conserva soltanto valori ammessi ed esclude il totale dichiarato',()=>{
  const {estimate,bases}=setup()
  const d=api.aggiungiVoci(estimate,bases,'base')
  assert(preventivoValido(d))
  assert(!preventivoValido({...d,total:1}))
  for(const invalid of [{price:-1},{hours:Infinity},{waste:101},{quantity:NaN},{unit:'a piacere'}]){
    assert(!preventivoValido({...d,rows:[{...d.rows[0],...invalid}]}))
  }
  assert(!preventivoValido({...d,rows:[d.rows[0],d.rows[0]]}))
})
