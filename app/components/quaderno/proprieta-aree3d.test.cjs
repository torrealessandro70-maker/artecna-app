/* eslint-disable @typescript-eslint/no-require-imports -- Proprietà del muro senza browser. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let properties,makeWall,destinazione,setUnit
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({makeWall}=await import(dir+'geometry.js'))
  ;({destinazione}=await import(dir+'destinazione-muro.js'))
  ;({setUnit}=await import(dir+'../units.js'))
  globalThis.window={addEventListener(){}}
  try{({properties}=await import(dir+'panel.js'))}finally{delete globalThis.window}
})
const muro=()=>makeWall({x:0,y:0},{x:5,y:0},3,.2)
const pannello=(w,scene={items:[w]},lati)=>properties(w,{},scene,'select',lati)
function verifica(html,net,gross,perimeter){
  const righe=[...html.matchAll(/<dt>([^<]+)<\/dt><dd data-wall-measure="([^"]+)">([^<]+)<\/dd>/g)]
  assert.deepEqual(righe.map(r=>r.slice(1)),[
    ['Area netta','net',net+' m²'],
    ['Vuoto per pieno','gross',gross+' m²'],
    ['Perimetro esterno','perimeter',perimeter+' m']
  ])
}

test('Proprietà · il muro pieno mostra i tre valori fra lunghezza e campi modificabili',()=>{
  const w=muro()
  for(const [u,testo] of [['cm','500 cm'],['mm','5000 mm'],['m','5,00 m']]){
    setUnit(u)
    const html=pannello(w)
    assert.ok(html.includes('<p>'+testo+'</p><div class="cadWallMeasures"'))
    assert.ok(html.indexOf('data-wall-measure="perimeter"')<html.indexOf('class="cadFields"'))
    verifica(html,'15,00','15,00','16,00')
  }
  setUnit('cm')
})

test('Proprietà · porte, finestre e fori sottratti una sola volta e aggiornati alla modifica',()=>{
  const w=muro()
  w.openings.push({id:'p',kind:'door',at:1,w:.9,h:2.1,sill:0},
    {id:'f',kind:'window',at:2.5,w:1.2,h:1.35,sill:.9},
    {id:'v',kind:'void',at:4,w:.5,h:1,sill:1})
  const prima=structuredClone(w)
  verifica(pannello(w),'10,99','15,00','16,00')
  assert.deepEqual(w,prima)
  w.openings[2].w=1
  verifica(pannello(w),'10,49','15,00','16,00')
  w.h=4
  verifica(pannello(w),'15,49','20,00','18,00')
  w.openings=[]
  verifica(pannello(w),'20,00','20,00','18,00')
})

test('Proprietà · sui raccordi si misura il fianco scelto, mai la somma delle due facce',()=>{
  const w=muro(),vicino=makeWall({x:5,y:0},{x:5,y:3},3,.3)
  const scene={items:[w,vicino]}
  const mostra=scope=>pannello(w,scene,destinazione(scene,[w],new Map([[w.id,'side-']]),{scope}))
  assert.match(mostra('picked'),/Faccia sinistra/)
  verifica(mostra('picked'),'15,45','15,45','16,30')
  verifica(mostra('side+'),'14,55','14,55','15,70')
  for(const scope of ['all','both','top','a','reveal'])verifica(mostra(scope),'15,45','15,45','16,30')
  vicino.z=3
  verifica(mostra('picked'),'15,00','15,00','16,00')
})

test('Proprietà · nessun totale di parete per una porta o in assenza di selezione',()=>{
  const w=muro(),porta={id:'p',kind:'door',at:1,w:.9,h:2.1,sill:0}
  w.openings.push(porta)
  for(const elemento of [porta,null])assert.doesNotMatch(pannello(elemento,{items:[w]}),/cadWallMeasures/)
})

test('Proprietà · il mezzo centesimo del fianco da 4,10 × 2,85 m si arrotonda per eccesso',()=>{
  const w=makeWall({x:0,y:0},{x:4.26,y:0},2.85,.16)
  const a=makeWall({x:0,y:2},{x:0,y:0},2.85,.16)
  const b=makeWall({x:4.26,y:0},{x:4.26,y:2},2.85,.16)
  const scene={items:[w,a,b]}
  const lato=destinazione(scene,[w],new Map([[w.id,'side+']]))
  verifica(pannello(w,scene,lato),'11,69','11,69','13,90')
})
