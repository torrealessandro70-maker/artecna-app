/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let camera,geometry,render,asMesh
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({camera}=await import(dir+'view.js'))
  ;({geometry,render}=await import(dir+'render.js'))
  ;({asMesh}=await import(dir+'kernel.js'))
})
const view=(plan=false)=>camera(800,600,{plan,unit:100,az:.62,el:.55,dx:0,dy:0,center:{x:1,y:1,z:1}})
const cube=()=>({kind:'solid',id:'s',h:2,material:'mattone',color:'#bc7562',
  points:[{x:0,y:0},{x:2,y:0},{x:2,y:2},{x:0,y:2}]})
const style=(item,mode,opacity=38)=>({...item,display:{mode,opacity}})
const modes=['materials','shaded','mono','hidden','wire','transparent','xray']
class Gradient{
  stops=[]
  addColorStop(k,c){this.stops.push([k,c])}
}

// Registra il disegno in coordinate schermo, senza dipendenze native da Canvas.
function draw(items,cam=view(),opts={}){
  const strokes=[],fills=[],rects=[],stack=[]
  let dash=[],lines=[]
  const ctx={
    globalAlpha:1,beginPath(){lines=[]},closePath(){},clip(){},transform(){},
    save(){stack.push({globalAlpha:this.globalAlpha,fillStyle:this.fillStyle,strokeStyle:this.strokeStyle})},
    restore(){Object.assign(this,stack.pop())},
    moveTo(x,y){lines.push([x,y])},lineTo(x,y){lines.push([x,y])},
    setLineDash(d){dash=d},
    fill(){fills.push({color:this.fillStyle,alpha:this.globalAlpha})},
    fillRect(){rects.push(this.globalAlpha)},
    stroke(){strokes.push({lines,dash,color:this.strokeStyle,alpha:this.globalAlpha})},
    createLinearGradient(){return new Gradient()}
  }
  const pick=render(ctx,{items},cam,{grid:false,shadows:false,...opts})
  assert.equal(stack.length,0)
  assert.equal(ctx.globalAlpha,1)
  assert.deepEqual(dash,[])
  return {pick,fills,strokes,rects}
}

test('Stili • materiali predefiniti invariati, colore senza trama, grigio e linee nascoste',()=>{
  const item=cube(),original=draw([item]),materials=draw([style(item,'materials')])
  assert.deepEqual(materials.fills,original.fills)
  assert.deepEqual(materials.strokes,original.strokes)
  assert.ok(materials.rects.length>1)
  const shaded=draw([style(item,'shaded')])
  assert.deepEqual(shaded.fills,materials.fills)
  assert.equal(shaded.rects.length,1)
  const mono=draw([style(item,'mono')])
  assert.equal(mono.rects.length,1)
  for(const {color} of mono.fills)for(const rgb of color.stops?.map(s=>s[1])||[color]){
    assert.equal(new Set(rgb.match(/\d+/g)).size,1)
  }
  const hidden=draw([style(item,'hidden')],view(),{shadows:true})
  assert.equal(hidden.fills.length,3)
  assert.ok(hidden.fills.every(f=>f.color==='#ffffff'&&f.alpha===1))
  assert.ok(hidden.strokes.every(s=>!s.dash.length))
})

test('Stili • dodici spigoli in fil di ferro, solo i tre posteriori tratteggiati ai raggi X',()=>{
  for(const item of [cube(),asMesh(cube())]){
    const wire=draw([style(item,'wire')],view(),{shadows:true})
    assert.equal(wire.fills.length,0)
    assert.ok(wire.strokes.every(s=>!s.dash.length))
    const xray=draw([style(item,'xray')])
    assert.ok(xray.fills.length&&xray.fills.every(f=>f.alpha===.38))
    assert.equal(xray.rects.length,1)
    const edges=new Set()
    for(const {lines} of wire.strokes)for(let k=0;k<lines.length;k+=2){
      edges.add(lines.slice(k,k+2).map(p=>p.map(x=>x.toFixed(5)).join(',')).sort().join('|'))
    }
    assert.equal(edges.size,12)
    const rear=xray.strokes.filter(s=>s.dash.length)
    assert.equal(rear.reduce((sum,s)=>sum+s.lines.length/2,0),3)
    assert.ok(xray.strokes.some(s=>!s.dash.length))
  }
})

test('Stili • opacità, texture, contorno a zero e selezione davanti a un secondo solido',()=>{
  const bottom={...cube(),id:'base',h:1},top={...cube(),h:1,z:1}
  for(const opacity of [0,35,100]){
    const {fills,rects,strokes,pick}=draw([style(top,'transparent',opacity),bottom],view(true))
    assert.deepEqual(fills.map(f=>f.alpha),opacity===0?[1]:[1,opacity/100])
    assert.equal(rects.at(-1),opacity===0?1:opacity/100)
    assert.equal(strokes.at(-1).alpha,1)
    assert.equal(pick(400,300),'s')
    assert.equal(pick.face(400,300),1)
  }
  const invisible=draw([style(top,'transparent',0)],view(),{shadows:true,selected:'s'})
  assert.equal(invisible.fills.length,0)
  assert.ok(invisible.strokes.every(s=>s.color==='#0476dd'))
})

test('Stili • le facce anteriori, i vuoti e le quote di taglio restano geometricamente invariati',()=>{
  const cam=view(),cut=1.2
  for(const item of [cube(),asMesh(cube()),{
    ...cube(),kind:'face',points:[{x:0,y:1,z:0},{x:2,y:1,z:0},{x:2,y:1,z:2},{x:0,y:1,z:2}]
  }]){
    const opts={section:cut},base=geometry(cam,{items:[item]},opts)
    const p=draw([item],cam,opts).pick
    for(const mode of modes){
      const styled=style(item,mode),original=structuredClone(styled)
      const {pick}=draw([styled],cam,opts)
      for(let x=200;x<600;x+=19)for(let y=100;y<500;y+=17){
        assert.equal(pick(x,y),p(x,y))
        assert.equal(pick.face(x,y),p.face(x,y))
      }
      assert.deepEqual(styled,original)
      assert.deepEqual(geometry(cam,{items:[styled]},opts),base)
      assert.equal(draw([styled],cam,{section:-1}).strokes.length,0)
    }
  }
})

test('Stili · persistenza, copia ed estrusione mantengono materiale e stile, ripristino senza mutazioni',async()=>{
  const {check,withDisplay,fresh}=await import('../../../public/quaderno-3d/v1/editor/project.js')
  const initial={name:'Due solidi',items:[cube(),{...cube(),id:'t'}]}
  const selected=new Set(['s'])
  const scene=JSON.parse(JSON.stringify(withDisplay(initial,selected,'transparent',37)))
  assert.equal(check(scene),'')
  assert.deepEqual(scene.items[1],initial.items[1])
  assert.equal(initial.items[0].display,undefined)
  const copy=fresh([scene.items[0]])[0]
  assert.deepEqual(asMesh(copy).display,{mode:'transparent',opacity:37})
  assert.deepEqual(withDisplay(scene,selected,'materials',100),initial)
  for(const d of [{mode:'transparent',opacity:-1},{mode:['wire'],opacity:100},{mode:'abc',opacity:1},{mode:'mono',opacity:101},null]){
    assert.notEqual(check({name:scene.name,items:[{...cube(),display:d}]}),'')
  }
})

test('Mostra e Nascondi · il computo conserva gli elementi nascosti manualmente e rispetta i tag',async()=>{
  const {check,visible,meta}=await import('../../../public/quaderno-3d/v1/editor/project.js')
  const {compute}=await import('../../../public/quaderno-3d/v1/editor/computo.js')
  const scene={name:'Due solidi',items:[cube(),{...cube(),id:'t'}]}
  const initial=compute(scene)
  scene.items[0].hidden=true
  assert.equal(check(scene),'')
  assert.deepEqual(compute(visible(scene,true)),initial)
  assert.deepEqual(visible(scene).items.map(i=>i.id),['t'])
  meta(scene).tags.push({id:'tag',name:'Esclusi',ids:['t'],hidden:true})
  assert.equal(check(scene),'')
  assert.deepEqual(visible(scene).items,[])
  assert.deepEqual(visible(scene,true).items.map(i=>i.id),['s'])
  scene.items[0].hidden='true'
  assert.notEqual(check(scene),'')
})
