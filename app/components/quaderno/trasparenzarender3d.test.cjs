/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let camera,geometry,render
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({camera}=await import(dir+'view.js'))
  ;({geometry,render}=await import(dir+'render.js'))
})
const view=(plan=false,az=0)=>camera(800,600,{plan,unit:100,az,el:.35,dx:0,dy:0,center:{x:3,y:0,z:1.4}})
const faded=(item,opacity)=>({...item,display:{mode:'transparent',opacity}})
const wall={id:'m',kind:'wall',a:{x:0,y:0},b:{x:6,y:0},h:2.9,t:.3,color:'#bd6536',openings:[]}
const floor={id:'f',kind:'floor',points:[{x:0,y:-1.6},{x:6,y:-1.6},{x:6,y:3},{x:0,y:3}],h:.1,color:'#cf9551'}
const door={id:'p',kind:'door',at:1.5,w:1.3,h:2.2,sill:0}
const glass={id:'v',kind:'window',at:4.5,w:1.4,h:1.35,sill:.9}
const complete={...wall,openings:[door,glass]}
const styled=(m,p,v)=>({...faded(wall,m),openings:[faded(door,p),faded(glass,v)]})
class Gradient{addColorStop(){}}

// Registra anche le opacità di texture, spigoli, simboli e ombre.
function draw(items,cam,opts={},start=1){
  const stack=[],events=[]
  const record=(ctx,type,color)=>events.push({type,color,alpha:ctx.globalAlpha})
  const ctx={
    globalAlpha:start,beginPath(){},closePath(){},clip(){},transform(){},moveTo(){},lineTo(){},setLineDash(){},
    save(){stack.push({globalAlpha:this.globalAlpha,fillStyle:this.fillStyle,strokeStyle:this.strokeStyle})},
    restore(){Object.assign(this,stack.pop())},
    fill(){record(this,'fill',this.fillStyle)},
    fillRect(){record(this,'rect',this.fillStyle)},
    stroke(){record(this,'stroke',this.strokeStyle)},
    createLinearGradient(){return new Gradient()}
  }
  const pick=render(ctx,{items},cam,{grid:false,shadows:false,...opts})
  assert.equal(stack.length,0)
  assert.equal(ctx.globalAlpha,start)
  assert.equal(events.shift().color,'#f1f5f8')
  return {events,pick,at:(...pt)=>{const a=cam.project(...pt);return pick(a.x,a.y)}}
}

test('Trasparenza · pavimento, muro, finiture e contorni rispettano la propria opacità',()=>{
  for(const cam of [view(),view(true)])for(const item of [floor,{...wall,material:'mattone'}]){
    const {events}=draw([faded(item,37)],cam,{},.8)
    for(const type of ['fill','rect','stroke'])assert.ok(events.some(e=>e.type===type))
    assert.ok(events.every(e=>e.alpha===.37*.8))
    assert.deepEqual(draw([faded(item,0)],cam).events,[])
    assert.deepEqual(draw([faded(item,100)],cam).events,draw([item],cam).events)
  }
})

test('Trasparenza · ombre del muro in luce ambiente e sole, senza residui a zero',()=>{
  for(const sun of [null,.6]){
    const opts={shadows:true,sun}
    const {events}=draw([faded(wall,45)],view(),opts)
    const shadows=events.filter(e=>String(e.color).startsWith('rgba('))
    assert.ok(shadows.length>1&&shadows.every(e=>e.alpha===.45))
    assert.deepEqual(draw([faded(wall,0)],view(),opts).events,[])
    assert.ok(!draw([faded(wall,45)],view(true),opts).events.some(e=>String(e.color).startsWith('rgba(')))
  }
})

test('Trasparenza · porta e finestra 3D hanno opacità distinte e non ereditano quella del muro',()=>{
  const cam=view()
  const {events}=draw([styled(23,42,61)],cam)
  assert.ok(events.some(e=>e.color==='#704f39'&&e.alpha===.42))
  assert.ok(events.some(e=>e.color==='#677e88'&&e.alpha===.61))
  for(const alpha of [.23,.42,.61]){
    assert.ok(events.some(e=>e.type==='stroke'&&e.alpha===alpha))
    assert.ok(events.some(e=>e.type==='fill'&&e.alpha===alpha))
  }
  const onlyDoor=draw([styled(0,42,0)],cam).events
  assert.ok(onlyDoor.length&&onlyDoor.every(e=>e.alpha===.42))
  const onlyWindow=draw([{...faded(wall,0),openings:[faded(door,0),glass]}],cam).events
  assert.ok(onlyWindow.length&&onlyWindow.every(e=>e.alpha===1))
  assert.ok(!onlyWindow.some(e=>e.color==='#704f39'))
})

test('Trasparenza · simboli in pianta, archi e linee di porta e finestra',()=>{
  const {events,at}=draw([styled(0,21,76)],view(true))
  assert.deepEqual(events.filter(e=>e.type==='fill').map(e=>[e.color,e.alpha]),[['#fffbef',.21],['#acd7ed',.76]])
  assert.deepEqual(events.filter(e=>e.type==='stroke').map(e=>e.alpha),[.21,.21,.21,.76,.76,.76,.76,.76,.76])
  assert.equal(at(1.5,.5),'p')
  assert.equal(at(4.5,0),'v')
  assert.equal(at(4.1,.4),'v')
})

test('Trasparenza · a zero si può ancora puntare, selezionare e ripristinare ogni elemento',()=>{
  const items=[faded(floor,0),styled(0,0,0)]
  for(const cam of [view(),view(true)]){
    const {events,at}=draw(items,cam)
    assert.ok(events.every(e=>e.alpha===0))
    assert.equal(at(3,2,0),'f')
    assert.equal(at(3,.1,1.4),'m')
    assert.equal(at(1.5,0,1.4),'p')
    assert.equal(at(4.5,0,1.4),'v')
    for(const id of ['f','m','p','v']){
      for(const opts of [{hover:id},{selected:id},{selection:new Set([id])}]){
        const shown=draw(items,cam,opts).events.filter(e=>e.alpha)
        assert.ok(shown.length&&shown.every(e=>e.type==='stroke'&&e.alpha===1))
      }
    }
  }
})

test('Trasparenza · geometria e punti di presa invariati in pianta, sezione e 3D dai due lati',()=>{
  const original=[floor,complete],items=[faded(floor,31),styled(0,0,53)],before=structuredClone(items)
  for(const cam of [view(true),view(false,.45),view(false,Math.PI+.2)])for(const opts of [{},{section:1.2}]){
    const baseline=draw(original,cam,opts),changed=draw(items,cam,opts)
    const model=list=>{
      const {faces,floors,shadows,symbols}=geometry(cam,{items:list},opts)
      return {faces:[...faces,...floors].map(({id,faceIndex,v})=>({id,faceIndex,v})),shadows,
        symbols:symbols.map(({o,base,i,j})=>({id:o.id,base,i,j}))}
    }
    assert.deepEqual(model(items),model(original))
    for(let x=45;x<760;x+=17)for(let y=60;y<560;y+=21){
      assert.equal(changed.pick(x,y),baseline.pick(x,y))
      assert.equal(changed.pick.face(x,y),baseline.pick.face(x,y))
    }
  }
  assert.deepEqual(items,before)
})
