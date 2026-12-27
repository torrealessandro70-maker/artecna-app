/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let toolbarOrder,markup,paletteMenu
before(async()=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'window')
  try{
    globalThis.window={addEventListener(){}}
    ;({toolbarOrder}=await import('../../../public/quaderno-3d/v1/editor/toolbar.js'))
    ;({markup,paletteMenu}=await import('../../../public/quaderno-3d/v1/editor/panel.js'))
  }finally{
    if(prior)Object.defineProperty(globalThis,'window',prior)
    else delete globalThis.window
  }
})

const transparency='action:transparency'
const defaults=Object.freeze(['tool:select','tool:wall',transparency,'tool:line'])
const available=new Set([...defaults,'action:catalog'])
function read(v1,v2){
  const values={'artecna.quaderno3d.barra.v1':v1,'artecna.quaderno3d.barra.v2':v2}
  return toolbarOrder({getItem:key=>values[key]??null},available,defaults)
}

test('Barra · migra la v1 aggiungendo Trasparenza una sola volta e conserva l’ordine personalizzato',()=>{
  const legacy=['action:catalog','tool:line','tool:wall','tool:select']
  assert.deepEqual(read(JSON.stringify(legacy)),['action:catalog','tool:line',transparency,'tool:wall','tool:select'])
  assert.deepEqual(read('["tool:line"]'),['tool:line',transparency])
  assert.deepEqual(read('[]'),[transparency])
  assert.deepEqual(read(JSON.stringify([transparency,'tool:line',transparency])),[transparency,'tool:line'])
})

test('Barra · la v2 prevale sulla v1 anche se Trasparenza è stata spostata o rimossa',()=>{
  const legacy=JSON.stringify(['tool:wall','action:catalog'])
  for(const order of [[transparency,'tool:line'],['tool:select','tool:line'],[]]){
    assert.deepEqual(read(legacy,JSON.stringify(order)),order)
  }
})

test('Barra · filtra dati non validi e ripristina i comandi predefiniti se la preferenza è illeggibile',()=>{
  const mixed=JSON.stringify(['sconosciuto','tool:line',{},null,'tool:line'])
  assert.deepEqual(read(mixed),['tool:line',transparency])
  assert.deepEqual(read(null,mixed),['tool:line'])
  const blocked={getItem(){throw Error('Accesso negato')}}
  for(const result of [read(),read('{'),read('["tool:wall"]','["inesistente"]'),
    read('["tool:wall"]','{'),toolbarOrder(blocked,available,defaults)]){
    assert.deepEqual(result,defaults)
    assert.notEqual(result,defaults)
  }
})

test('Barra · Trasparenza è raggiungibile dalla barra iniziale, da Visualizza e da Tutti gli strumenti',()=>{
  const html=markup()
  const rail=html.match(/<div[^>]*id="cadTools"[^>]*>([\s\S]*?)<\/div>/)?.[1]
  const view=html.match(/<div[^>]*data-ribbon="Visualizza"[^>]*>([\s\S]*?)<\/div>/)?.[1]
  for(const section of [rail,view,paletteMenu()]){
    const buttons=section.match(/<button[^>]*data-act="transparency"[^>]*>[\s\S]*?<\/button>/g)||[]
    assert.equal(buttons.length,1)
    assert.match(buttons[0],/aria-label="Trasparenza"/)
    assert.match(buttons[0],/>Trasparenza</)
    assert.doesNotMatch(buttons[0],/undefined/)
  }
})

test('Trasparenza · il pannello offre la scelta dell’ambito, la regolazione percentuale e i livelli rapidi',()=>{
  const panel=markup().match(/<section[^>]*id="cadStyle"[^>]*>([\s\S]*?)<\/section>/)?.[1]
  assert.match(panel,/<select[^>]*id="styleScope"[^>]*>/)
  assert.match(panel,/<label[^>]*for="styleTransparency"[^>]*>Trasparenza/)
  const slider=panel.match(/<input[^>]*id="styleTransparency"[^>]*>/)?.[0]
  for(const attr of ['type="range"','min="0"','max="100"','step="1"'])assert.ok(slider.includes(attr),attr)
  assert.deepEqual(Array.from(panel.matchAll(/<button[^>]*data-transparency="(\d+)"/g),m=>Number(m[1])),[0,25,50,75,100])
})
