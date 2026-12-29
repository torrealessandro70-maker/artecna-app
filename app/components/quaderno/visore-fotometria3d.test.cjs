/* eslint-disable @typescript-eslint/no-require-imports -- Verifica con raggi reali senza browser. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let creaMotore,campionaFoto,parametriVisore,luciVista
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({creaMotore,campionaFoto}=await import(base+'visore-ray.js'))
  ;({parametriVisore,luciVista}=await import(base+'visore-strumenti.js'))
})
const p=(x,y)=>({x,y})
const rett=(x,y,X,Y)=>[p(x,y),p(X,y),p(X,Y),p(x,Y)]
const pav={id:'f',kind:'floor',points:rett(0,0,4,3),h:.2,color:'#ddddee'}
const scene={items:[pav]}
const cfg={az:0,el:Math.PI/2,origin:[2,1.5,4],target:[2,1.5,0],ortho:true,span:3,tan:.4,
  light:0,altitude:.6,sky:0,shadows:true,direction:1}
const lampada={p:[2,1.5,2],kelvin:3000,potenza:2,raggio:.12}
const rosso={pixel:new Uint8ClampedArray([255,0,0,255]),w:1,h:1,larghezza:1,altezza:1,rough:.84,cos:1,sin:0,
  oggetto:'f',ambito:'faccia',codice:'rovere',faccia:'sopra'}
const pixel=(s,extra={})=>creaMotore(s,{...cfg,...extra}).rows(1,1,0,1,1)
test('Visore · clic identifica elemento, faccia, posizione e normale della superficie',()=>{
  const m=creaMotore(scene,cfg),hit=m.pick(.5,.5,1)
  assert.equal(hit.oggetto,'f')
  assert.equal(hit.faccia,'sopra')
  assert.deepEqual(hit.p,[2,1.5,0])
  assert.equal(hit.normale[2],1)
})
test('Visore · lampade regolabili con decadimento, temperatura e spegnimento',()=>{
  const spenta=pixel(scene),calda=pixel(scene,{luci:[lampada]})
  const fredda=pixel(scene,{luci:[{...lampada,kelvin:6500}]})
  const lontana=pixel(scene,{luci:[{...lampada,p:[2,1.5,5]}]})
  assert.equal(spenta[0],0)
  assert.ok(calda[0]>lontana[0]&&lontana[0]>spenta[0])
  assert.ok(fredda[2]>calda[2])
  assert.deepEqual(pixel(scene,{luci:[{...lampada,potenza:0}]}),spenta)
})
test('Visore · il solido fra lampada e punto osservato proietta ombra, uno oltre la lampada no',()=>{
  const solido={id:'s',kind:'solid',points:rett(2.4,1.4,2.7,1.6),z:.4,h:.3,color:'#112233'}
  const luci=[{...lampada,p:[3,1.5,1]}],s={items:[pav,solido]}
  const libero=pixel(scene,{luci})
  assert.ok(pixel(s,{luci})[0]<libero[0])
  assert.deepEqual(pixel(s,{luci,shadows:false}),libero)
  assert.deepEqual(pixel({items:[pav,{...solido,points:rett(3.4,1.4,3.7,1.6),z:1.4}]},{luci}),libero)
})
test('Visore · confronto sulla stessa camera e stessa rasterizzazione, anche per bande di worker',()=>{
  const old={...pav,id:'a',phase:'demo',color:'#ff0000'},neo={...pav,id:'b',phase:'new',color:'#0022ff'}
  const s={items:[old],confronto:{items:[old,neo]}}
  const settings={...cfg,sky:1,separatore:.25}
  const engine=fase=>creaMotore(s,{...settings,fase})
  const split=engine('split'),prima=engine('before'),dopo=engine('after')
  const rows=m=>m.rows(8,4,0,4,1),a=rows(prima),b=rows(dopo),c=rows(split)
  assert.notDeepEqual(a,b)
  for(let y=0;y<4;y++)for(let x=0;x<8;x++){
    const i=4*(8*y+x),ref=x<2?a:b
    assert.deepEqual(c.slice(i,i+4),ref.slice(i,i+4))
  }
  assert.deepEqual(split.rows(8,4,2,4,1),c.slice(64))
  assert.equal(split.pick(.2,.5,1).oggetto,'a')
  assert.equal(split.pick(.4,.5,1).oggetto,'b')
})
test('Visore · foto sul solo fianco o su tutto il materiale, campionamento metrico ciclico',()=>{
  const colore=pixel(scene,{foto:[rosso],sky:1})
  assert.ok(colore[0]>colore[2]+100)
  assert.deepEqual(pixel(scene,{foto:[{...rosso,faccia:'sotto'}],sky:1}),pixel(scene,{sky:1}))
  assert.deepEqual(pixel(scene,{foto:[{...rosso,ambito:'materiale',oggetto:'a'}],sky:1}),colore)
  const foto={...rosso,w:2,pixel:new Uint8ClampedArray([255,0,0,255,0,255,0,255])}
  assert.deepEqual(campionaFoto(foto,.25,0),[.5,.5,0])
  assert.deepEqual(campionaFoto(foto,-.75,0),campionaFoto(foto,1.25,0))
})
test('Visore · compatibilità scene precedenti e convalida parametri importati',()=>{
  assert.equal(parametriVisore({}),true)
  const v=luciVista({luci:[lampada]})
  assert.ok(parametriVisore(v))
  v.luci[0].p[0]=10
  assert.equal(lampada.p[0],2)
  assert.equal(parametriVisore({...v,luci:[{...lampada,kelvin:-1}]}),false)
  assert.equal(parametriVisore({...v,luci:Array(7).fill(lampada)}),false)
  assert.equal(parametriVisore({...v,fase:'altro'}),false)
  assert.equal(parametriVisore({...v,separatore:1.8}),false)
})
