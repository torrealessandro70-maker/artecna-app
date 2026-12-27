/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let makeWall,finestre,finestraNelMuro,geometry,printLayout,check,fresh,transform,compute,properties
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({makeWall}=await import(dir+'geometry.js'))
  ;({finestre,finestraNelMuro}=await import(dir+'finestre.js'))
  ;({geometry}=await import(dir+'render.js'))
  ;({printLayout}=await import(dir+'stampa.js'))
  ;({check,fresh,transform}=await import(dir+'project.js'))
  ;({compute}=await import(dir+'computo.js'))
  globalThis.window={addEventListener(){}}
  try{({properties}=await import(dir+'panel.js'))}finally{delete globalThis.window}
})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const symbol=scene=>geometry({plan:true,az:0,el:Math.PI/2},scene,{}).symbols[0]
function model(code,props={}){
  const wall=makeWall({x:1,y:-2},{x:4,y:2},3,.2)
  const key='ed-finestra-'+code
  const size=code?finestraNelMuro(key,finestre.get(key)):{w:1.2,h:1.3,sill:.9}
  const o={id:'f',kind:'window',at:2.5,...size,...props}
  wall.openings.push(o)
  return {scene:{name:'Pianta',items:[wall]},wall,o}
}
// Coordinate in metri lungo l’asse (3,4) del muro e sulla sua normale.
const lungo=p=>((p.x-1)*3+(p.y+2)*4)/5
const lato=p=>((p.y+2)*3-(p.x-1)*4)/5

test('Finestre · il quarto di cerchio descrive la sola anta principale sul muro obliquo',()=>{
  for(const [code,n] of [['',2],['anta',1],['due',2],['tre',3],['inglese',2]]){
    for(const dir of [1,-1])for(const verso of [{},{swing:1},{swing:-1}]){
      const {o,scene}=model(code,dir===1?verso:{...verso,hinge:'end'})
      // Il verso predefinito delle finestre non dipende dal centro del disegno.
      scene.items.push(makeWall({x:12,y:-7},{x:13,y:-7},3,.2))
      const {arc,s}=symbol(scene),pivot=o.at-dir*o.w/2,r=o.w/n
      assert.equal(s,o.swing??1)
      assert.equal(arc.length,25)
      near(lungo(arc[0]),pivot+dir*r);near(lato(arc[0]),0)
      near(lungo(arc.at(-1)),pivot);near(lato(arc.at(-1)),s*r)
      for(const p of arc){
        near(Math.hypot(lungo(p)-pivot,lato(p)),r)
        assert.ok((lungo(p)-pivot)*dir>=-1e-8&&lato(p)*s>=-1e-8)
      }
    }
  }
})

test('Finestre · il vasistas indica il verso oltre il muro e non ha cerniera laterale',()=>{
  for(const swing of [1,-1]){
    const {scene,wall,o}=model('vasistas',{swing})
    assert.equal(check(scene),'')
    const {arc,tilt}=symbol(scene)
    assert.ok(!arc?.length)
    assert.equal(tilt.length,3)
    near(lungo(tilt[1]),o.at)
    assert.ok(lato(tilt[1])*swing>wall.t/2)
    o.hinge='end'
    assert.notEqual(check(scene),'')
  }
})

test('Finestre · la stampa comprende la sporgenza della singola anta in entrambi i versi',()=>{
  for(const swing of [1,-1]){
    const {scene,wall,o}=model('tre',{swing,hinge:'end'})
    wall.b={x:6,y:-2}
    const {all}=printLayout(scene,50,'A4','verticale')
    const center=all.ground({x:all.w/2,y:all.h/2})
    near(center.y,wall.a.y+swing*(o.w/3-wall.t/2)/2)
  }
})

test('Finestre · riapertura, copia e rotazione conservano le scelte senza modificare il computo',()=>{
  for(const code of ['','tre','vasistas']){
    const {scene,o}=model(code)
    assert.equal(check(scene),'')
    const initial=compute(scene)
    o.swing=-1
    if(code!=='vasistas')o.hinge='end'
    const restored=JSON.parse(JSON.stringify(scene))
    assert.equal(check(restored),'')
    assert.deepEqual(compute(restored),initial)
    const copy={name:'Copia',items:transform(fresh(restored.items),{angle:Math.PI/2})}
    assert.equal(check(copy),'')
    const stored=copy.items[0].openings[0]
    assert.notEqual(stored.id,o.id)
    assert.deepEqual(stored,{...o,id:stored.id})
    assert.equal(symbol(copy).s,-1)
  }
})

test('Finestre · il progetto rifiuta verso e lato non validi',()=>{
  for(const props of [{swing:0},{swing:'-1'},{swing:null},{hinge:'start'},{hinge:true},{hinge:null}]){
    assert.notEqual(check(model('due',props).scene),'')
  }
})

test('Finestre · le proprietà offrono il cambio DX/SX solo sui battenti',()=>{
  for(const code of ['','anta','due','tre','vasistas']){
    const {scene,o}=model(code)
    const ui=properties(o,{},scene,'select')
    assert.match(ui,/data-act="flipDoor"/)
    assert.equal(ui.includes('data-act="flipHinge"'),code!=='vasistas')
  }
})
