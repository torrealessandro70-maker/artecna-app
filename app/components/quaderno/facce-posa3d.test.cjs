/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let render,camera,creaMotore
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({render}=await import(dir+'render.js'))
  ;({camera}=await import(dir+'view.js'))
  ;({creaMotore}=await import(dir+'visore-ray.js'))
})
const finish={width:1,height:.5,joint:.004,grout:'#ebebeb',angle:0,layout:'straight'}
const wall={kind:'wall',id:'w',a:{x:0,y:0},b:{x:4,y:0},t:.4,h:3,color:'#eeeedd',
  openings:[{kind:'window',id:'o',at:2,w:1,sill:.6,h:1.6,depth:.12}],
  coatings:{
    'side+':{color:'#ff0000',material:'pv_gres_sabbia',finish},
    'side-':{color:'#00ff00'},a:{color:'#0000ff'},b:{color:'#ffff00'},
    top:{color:'#00ffff'},reveal:{color:'#ff00ff'}
  }
}
function draw(item=wall,plan=false,az=.7,opts={}){
  const c=camera(960,720,{unit:130,plan,center:{x:2,y:0,z:1.5},az,el:.55,dx:0,dy:0})
  const lines=[],strokes=[]
  const ctx=new Proxy({globalAlpha:1,createLinearGradient:()=>({addColorStop(){}}),
    strokeRect(x,y,w,h){lines.push([w,h])},stroke(){strokes.push(this.strokeStyle)}
  },{get:(o,k)=>k in o?o[k]:()=>{}})
  const pick=render(ctx,{items:[item]},c,{grid:false,...opts})
  function hit(...point){
    const {x,y}=c.project(...point)
    return [pick(x,y),pick.face(x,y),pick.face(x,y,true)]
  }
  return {hit,lines,strokes}
}

test('Finiture per faccia · in pianta lato più vicino e bande, presa strutturale invariata',()=>{
  const {hit,strokes}=draw(wall,true)
  assert.deepEqual(hit(1,.1),['w','top','side+'])
  assert.deepEqual(hit(1,-.1),['w','top','side-'])
  assert.deepEqual(hit(1,0),['w','top','side+'])
  assert.deepEqual(hit(2,0),['o',null,null])
  assert(strokes.includes('#ff0000')&&strokes.includes('#00ff00'))
  const reversed=draw({...wall,a:wall.b,b:wall.a},true)
  assert.deepEqual(reversed.hit(1,.1),['w','top','side-'])
  const rotated=draw({...wall,a:{x:1,y:-2},b:{x:1,y:2}},true)
  assert.deepEqual(rotated.hit(.9,-1),['w','top','side+'])
  assert.deepEqual(rotated.hit(1.1,-1),['w','top','side-'])
  const xray=draw(wall,true,.7,{xray:true})
  assert(!xray.strokes.includes('#ff0000')&&!xray.strokes.includes('#00ff00'))
})

test('Finiture per faccia · fianchi, testate, spallette e sommità anche con taglio basso',()=>{
  const front=draw(),back=draw(wall,false,Math.PI+.7)
  assert.deepEqual(front.hit(1,.2,1.4),['w','side+','side+'])
  assert.deepEqual(back.hit(1,-.2,1.4),['w','side-','side-'])
  assert.deepEqual(front.hit(4,0,1.4),['w','b','b'])
  assert.deepEqual(back.hit(0,0,1.4),['w','a','a'])
  assert.deepEqual(front.hit(1.5,.1,1.4),['w',null,'reveal'])
  assert.deepEqual(back.hit(2.5,-.1,1.4),['w',null,'reveal'])
  assert.deepEqual(front.hit(2,0,1.4),['o',null,null])
  assert.deepEqual(front.hit(1,0,3),['w','top','top'])
  const cut=draw(wall,false,.7,{section:.4})
  assert.deepEqual(cut.hit(1,0,.4),['w',null,'top'])
})

test('Finiture per faccia · tinta senza fuga sostituisce la trama di fondo solo sul lato scelto',()=>{
  const item={...wall,material:'marmo',finish:{...finish,width:.9},coatings:{'side-':wall.coatings['side-']}}
  const original=structuredClone(item)
  assert(draw().lines.some(([w])=>w===1))
  assert.equal(draw(wall,false,Math.PI+.7).lines.length,0)
  assert.equal(draw(wall,false,.7,{xray:true}).lines.length,0)
  const front=draw(item),back=draw(item,false,Math.PI+.7)
  // Cappello, testata e spallette conservano il materiale del muro.
  assert(back.lines.length>0&&back.lines.length<front.lines.length)
  assert(back.lines.every(([w])=>w===.9))
  assert.deepEqual(item,original)
})

test('Finiture per faccia · il visore separa le sei finiture, conserva finestra e tagli',()=>{
  function probe(item,settings={}){
    const engine=creaMotore({items:[item]},{az:0,el:.7,direction:1,altitude:.6,...settings})
    return (...args)=>engine.cast(...args).item.mat
  }
  const get=probe(wall),front=get(1,1,1.4,0,-1,0)
  assert.deepEqual(front.rgb,[1,0,0])
  assert.equal(front.sample.width,1)
  assert.deepEqual(get(1,-1,1.4,0,1,0).rgb,[0,1,0])
  assert.deepEqual(get(-1,0,1.4,1,0,0).rgb,[0,0,1])
  assert.deepEqual(get(5,0,1.4,-1,0,0).rgb,[1,1,0])
  assert.deepEqual(get(1,0,4,0,0,-1).rgb,[0,1,1])
  for(const direction of [[1,0,0],[-1,0,0],[0,0,1]])
    assert.deepEqual(get(2,.1,1.4,...direction).rgb,[1,0,1])
  assert.equal(get(2,1,1.4,0,-1,0).kind,'metallo')
  assert.equal(get(1.76,1,1.4,0,-1,0).kind,'vetro')
  const cut=probe(wall,{section:.4})
  assert.deepEqual(cut(1,0,4,0,0,-1).rgb,[0,1,1])
  const partial=probe({...wall,material:'marmo',finish,coatings:{'side-':wall.coatings['side-']}})
  assert.equal(partial(1,-1,1.4,0,1,0).sample,undefined)
  assert.equal(partial(1,1,1.4,0,-1,0).sample.width,1)
})
