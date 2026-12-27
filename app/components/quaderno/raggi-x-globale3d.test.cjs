/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let camera,geometry,render,asMesh,markup
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({camera}=await import(dir+'view.js'))
  ;({geometry,render}=await import(dir+'render.js'))
  ;({asMesh}=await import(dir+'kernel.js'))
  const prior=Object.getOwnPropertyDescriptor(globalThis,'window')
  try{
    globalThis.window={addEventListener(){}}
    ;({markup}=await import(dir+'panel.js'))
  }finally{
    if(prior)Object.defineProperty(globalThis,'window',prior)
    else delete globalThis.window
  }
})
const view=(plan=false,az=.53)=>camera(900,600,{plan,unit:84,az,el:.52,dx:0,dy:0,center:{x:3,y:0,z:1.4}})
const faded=opacity=>({mode:'transparent',opacity})
const points=[{x:0,y:-1},{x:6,y:-1},{x:6,y:1},{x:0,y:1}]
const block={kind:'solid',id:'s',h:2,material:'mattone',color:'#bc7562',points,display:{mode:'wire',opacity:0}}
const floor={kind:'floor',id:'f',h:.15,points,color:'#ca9144',display:faded(0)}
const face={kind:'face',id:'b',points:points.map(p=>({...p,z:1})),color:'#347512',display:{mode:'hidden',opacity:100}}
const door={kind:'door',id:'d',at:1.5,w:1.2,h:2.2,sill:0,display:faded(0)}
const glass={kind:'window',id:'v',at:4.5,w:1.4,h:1.35,sill:.9,display:faded(78)}
const wall={kind:'wall',id:'m',a:{x:0,y:0},b:{x:6,y:0},h:3,t:.3,color:'#da7534',material:'mattone',
  openings:[door,glass],display:faded(40)}

function draw(scene,cam,opts={}){
  const stack=[],events=[]
  let dash=[]
  const ctx={
    globalAlpha:1,beginPath(){},closePath(){},clip(){},transform(){},moveTo(){},lineTo(){},
    setLineDash(d){dash=d},
    save(){stack.push({globalAlpha:this.globalAlpha,fillStyle:this.fillStyle,strokeStyle:this.strokeStyle})},
    restore(){Object.assign(this,stack.pop())},
    fill(){events.push(['fill',this.globalAlpha])},
    fillRect(){events.push(['texture',this.globalAlpha])},
    stroke(){events.push(['stroke',this.globalAlpha,this.strokeStyle,dash.length])},
    createLinearGradient(){return {addColorStop(){}}}
  }
  const pick=render(ctx,scene,cam,{grid:false,...opts})
  assert.equal(stack.length,0)
  assert.equal(ctx.globalAlpha,1)
  assert.deepEqual(dash,[])
  assert.deepEqual(events.shift(),['texture',1]) // sfondo
  return {events,pick}
}
test('Raggi X globali · tasto accanto a Vista 3D distinto dallo stile dei singoli solidi',()=>{
  const ui=markup()
  assert.match(ui,/data-act="iso"[^]*?<\/button><button [^>]*data-act="xray"[^>]*>[^]*?Raggi X <b>OFF<\/b>/)
  assert.match(ui,/data-mode="xray">Raggi X/)
})
test('Raggi X globali · sostituzione reversibile di stili, trame e ombre su geometrie esistenti o aggiunte',()=>{
  const scene={items:[]}
  for(const item of [wall,floor,block,face,{...asMesh(block),id:'mesh',display:{mode:'mono',opacity:100}}]){
    scene.items.splice(0,1,item)
    const snapshot=structuredClone(scene)
    for(const cam of [view(),view(true)]){
      const original=draw(scene,cam).events
      const {events}=draw(scene,cam,{xray:true})
      assert.ok(events.some(e=>e[0]==='fill'),item.kind)
      assert.ok(events.some(e=>e[0]==='stroke'),item.kind)
      assert.ok(events.every(([kind,alpha])=>kind==='fill'?alpha===.24:kind==='stroke'&&alpha===1))
      if(!cam.plan&&item.kind!=='face')assert.ok(events.some(e=>e[2]==='#236e9a'&&e[3]===2),item.kind)
      assert.deepEqual(draw(scene,cam,{xray:false}).events,original)
    }
    assert.deepEqual(scene,snapshot)
  }
})
test('Raggi X globali · aperture trasparenti con simboli e selezione leggibili in pianta',()=>{
  const cam=view(true,0),scene={items:[wall]}
  const {events,pick}=draw(scene,cam,{xray:true,selected:door.id})
  assert.equal(events.filter(e=>e[0]==='fill'&&e[1]===.24).length,5)
  assert.equal(events.filter(e=>e[2]==='#006cdd'&&e[1]===1).length,3)
  for(const [x,id] of [[1.5,'d'],[3,'m'],[4.5,'v']]){
    const p=cam.project(x,0,0)
    assert.equal(pick(p.x,p.y),id)
  }
})
test('Raggi X globali · nessuna modifica a geometria, identificazione delle facce, sezioni e tracciati',()=>{
  const line={id:'l',kind:'path',points:[{x:0,y:0,z:0},{x:1,y:0,z:1}]}
  const scene={items:[floor,wall,line]}
  for(const cam of [view(),view(true),view(false,2.7)]){
    for(const options of [{},{cut:true},{section:1.2}]){
      const xray={...options,xray:true}
      // I simboli della pianta contengono anche una funzione di proiezione.
      assert.equal(JSON.stringify(geometry(cam,scene,xray)),JSON.stringify(geometry(cam,scene,options)))
      const a=draw(scene,cam,options).pick,b=draw(scene,cam,xray).pick
      for(let y=70;y<580;y+=21)for(let x=50;x<850;x+=23){
        assert.equal(a(x,y),b(x,y))
        assert.equal(a.face(x,y),b.face(x,y))
      }
      assert.deepEqual(draw({items:[line]},cam,xray).events,[])
    }
  }
})
