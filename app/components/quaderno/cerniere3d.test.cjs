/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let makeWall,validate,check,transform,geometry,doorSwing,printLayout,capture,prepare,translated
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({makeWall,validate}=await import(base+'geometry.js'))
  ;({check,transform}=await import(base+'project.js'))
  ;({geometry,doorSwing}=await import(base+'render.js'))
  ;({printLayout}=await import(base+'stampa.js'))
  ;({capture,prepare,translated}=await import(base+'trasferisci.js'))
})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const symbol=s=>geometry({plan:true,az:0,el:Math.PI/2},s,{}).symbols[0]
function model(swing,x=3,y=3){
  const wall=makeWall({x:0,y:0},{x,y},3,.2)
  const door={id:'anta',kind:'door',at:1,w:1,h:2.1,sill:0}
  if(swing!==undefined)door.swing=swing
  wall.openings.push(door)
  return {scene:{name:'Porta',items:[wall]},wall,door}
}

test('Cerniere · cambia lo stipite della porta mantenendo il lato di apertura e il vano',()=>{
  for(const [x,y] of [[5,0],[0,-5],[-3,4],[4,-3]])for(const swing of [1,-1,undefined]){
    const {scene,wall,door}=model(swing,x,y)
    const first=symbol(scene),sign=doorSwing(scene,wall,door)
    assert.deepEqual(first.base,first.pt(first.i,0))
    near(first.u.x,x/5);near(first.u.y,y/5)
    assert.equal(first.s,swing??sign)
    door.hinge='end'
    const last=symbol(scene)
    assert.deepEqual(last.base,last.pt(last.j,0))
    near(last.u.x,-first.u.x);near(last.u.y,-first.u.y)
    assert.deepEqual(last.n,first.n)
    assert.equal(last.s,first.s)
    assert.equal(doorSwing(scene,wall,door),sign)
    assert.equal(last.i,first.i);assert.equal(last.j,first.j)
    for(const k of ['x','y'])near(last.base[k]+door.w*last.u[k],first.base[k])
    door.swing=-sign
    const other=symbol(scene)
    assert.equal(other.s,-sign)
    assert.deepEqual(other.base,last.base)
    assert.deepEqual(other.u,last.u)
  }
})

test('Cerniere · la stampa del muro obliquo comprende solo la sporgenza effettiva dell’arco',()=>{
  function centro(scene){
    const sheet=printLayout(scene,50,'A4','verticale')
    assert.equal(sheet.count,1)
    const c=sheet.all
    return c.ground({x:c.w/2,y:c.h/2})
  }
  for(const swing of [1,-1]){
    const {scene,door}=model(swing)
    const first=centro(scene)
    // A 45° l’anta libera sporge di (0,50 − 0,10) / √2 dal filo esterno.
    const shift=.2/Math.SQRT2
    near(first.x,1.5-(swing===1?shift:0))
    near(first.y,1.5-(swing===-1?shift:0))
    door.hinge='end'
    const last=centro(scene)
    near(last.x,1.5);near(last.y,1.5)
  }
})

test('Cerniere · salvataggio, riapertura, copia, spostamento e rotazione conservano le scelte',()=>{
  for(const swing of [-1,1])for(const end of [false,true]){
    const {scene,door}=model(swing)
    if(end)door.hinge='end'
    door.display={mode:'transparent',opacity:55}
    const loaded=JSON.parse(JSON.stringify(scene))
    assert.equal(check(loaded),'')
    const clip=capture(loaded,loaded.items,'origine')
    const next=translated(prepare({name:'Destinazione',items:[]},clip,'altro'),{x:3,y:-5})
    next.items=transform(next.items,{angle:Math.PI/2})
    assert.equal(check(next),'')
    const copy=next.items[0].openings[0]
    assert.notEqual(copy.id,door.id)
    assert.deepEqual(copy,{...door,id:copy.id})
    const arc=symbol(next)
    assert.deepEqual(arc.base,arc.pt(end?arc.j:arc.i,0))
    assert.equal(arc.s,swing)
    assert.deepEqual(loaded,scene)
  }
})

test('Cerniere · ammesso solo end per le ante a battente di porte e finestre',()=>{
  const {scene,door}=model()
  assert.equal(validate(scene),'')
  door.hinge='end'
  assert.equal(validate(scene),'')
  assert.equal(check(scene),'')
  for(const value of ['start','left','END','',-1,1,true,false,null,{},['end'],undefined]){
    door.hinge=value
    assert.notEqual(validate(scene),'')
    assert.notEqual(check(scene),'')
  }
  delete door.hinge
  door.kind='window';door.sill=.65
  assert.equal(check(scene),'')
  door.hinge='end'
  assert.equal(validate(scene),'')
  assert.equal(check(scene),'')
  door.hinge='left'
  assert.notEqual(validate(scene),'')
  assert.notEqual(check(scene),'')
})
