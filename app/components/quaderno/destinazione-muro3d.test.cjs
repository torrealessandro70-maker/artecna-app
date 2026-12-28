/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let destinazione,facceMuro,rivestiMuro,finituraLato,makeRoom
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({destinazione,facceMuro,rivestiMuro,finituraLato}=await import(dir+'destinazione-muro.js'))
  ;({makeRoom}=await import(dir+'geometry.js'))
})
const stanza=()=>({items:makeRoom({x:0,y:0},{x:5,y:4})})
const tinta={color:'#347c8a',material:'pv_metro',finish:{width:.15,height:.075,angle:0,layout:'half',joint:.002,grout:'#ececec'}}
test('Applica sul muro · solo la faccia toccata, anche con una selezione mista',()=>{
  const scene=stanza()
  const [,a,b]=scene.items
  const d=destinazione(scene,[a,b],new Map([[a.id,'side-'],[b.id,'side+']]))
  const old=a.color
  for(const w of [a,b])rivestiMuro(w,d,tinta)
  assert.deepEqual(a.coatings,{'side-':tinta})
  assert.deepEqual(b.coatings,{'side+':tinta})
  assert.equal(a.color,old)
  assert.deepEqual(finituraLato(a,d),tinta)
  rivestiMuro(a,d,{color:'#abcdef'})
  assert.equal(a.coatings['side-'].color,'#abcdef')
  assert.deepEqual(a.coatings['side-'].finish,tinta.finish)
  assert.equal(b.coatings['side+'].color,tinta.color)
})
test('Applica sul muro · interno ed esterno seguono la stanza, entrambi mantiene testate e sommità',()=>{
  const scene=stanza()
  const w=scene.items[1]
  const d=destinazione(scene,[w],new Map(),{scope:'inside'})
  const [k]=facceMuro(d,w.id)
  rivestiMuro(w,d,tinta)
  assert.deepEqual(w.coatings[k],tinta)
  d.scope='outside'
  assert.notEqual(facceMuro(d,w.id)[0],k)
  d.scope='top'
  rivestiMuro(w,d,{color:'#ed6540'})
  d.scope='both'
  rivestiMuro(w,d,{color:'#228899',material:'noce'})
  assert.equal(w.coatings.top.color,'#ed6540')
  assert.deepEqual(w.coatings['side+'],w.coatings['side-'])
  d.scope='all'
  rivestiMuro(w,d,tinta)
  assert.equal(w.coatings,undefined)
  assert.deepEqual(w.finish,tinta.finish)
  assert.equal(w.material,tinta.material)
})
test('Applica sul muro · nei casi ambigui chiede il verso prima di modificare',()=>{
  const w=stanza().items[1],d=destinazione({items:[w]},[w],new Map(),{scope:'outside'})
  assert.throws(()=>rivestiMuro(w,d,tinta),/Indica quale lato/)
  assert.equal(w.coatings,undefined)
  d.manual='side+'
  rivestiMuro(w,d,tinta)
  assert.deepEqual(w.coatings,{'side-':tinta})
})
