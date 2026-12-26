/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let model,geo,view
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  model=await import(base+'project.js')
  geo=await import(base+'geometry.js')
  view=await import(base+'view.js')
})
const p=(x,y)=>({x,y})
const square=()=>model.rectify(p(0,0),p(2,2))
const room=()=>({name:'Stanza',items:geo.makeRoom(p(1,1),p(5,4))})
const close=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' ≠ '+b)

test('La stanza classica sopravvive al formato esteso. Il modello non perde dati per le stanze non convertibili',()=>{
 const s=room()
 s.items[0].material='rovere'
 const m=model.meta(s)
 m.prices.muro=27.76
 m.marks.push({id:'m1',type:'dim',points:[p(1,1),p(5,1)],offset:28})
 m.scenes.push({id:'camera',name:'Vista',az:0,el:.55,unit:90,center:{x:1,y:1,z:0},dx:1,dy:1,width:800,height:600,hidden:[],plan:false,cut:true,section:null,sun:.3})
 const json=JSON.parse(JSON.stringify(s))
 assert.equal(model.check(json),'')
 const r=model.classic(json)
 close(r.L,4);close(r.P,3)
 assert.deepEqual(s,json)
 s.items.push(model.surface(square()))
 assert.equal(model.classic(s),null)
 assert.equal(model.check(s),'')
})
test('Le trasformazioni scalano i vani e rispettano il centro e gli identificativi delle copie',()=>{
 const s=room()
 s.items[1].openings.push({id:'o',kind:'window',w:1.2,h:1.1,sill:.7,at:1.5})
 const c=model.center(s.items)
 const copy=model.transform(model.fresh(s.items),{angle:Math.PI/2,scale:2,x:2,y:-1})
 const d=model.center(copy)
 close(c.x+2,d.x);close(c.y-1,d.y)
 const o=copy[1].openings[0]
 close(o.w,2.4);close(o.h,2.2);close(o.sill,1.4);close(o.at,3)
 assert.notEqual(o.id,'o')
 assert.equal(model.check({name:'Copie',items:s.items.concat(copy)}),'')
 assert.throws(()=>model.transform(copy,{z:1}))
})
test('Le istanze collegate conservano stato dei tag, posizione, scala e orientamento dopo un aggiornamento',()=>{
 const a=model.surface(square(),1),part=model.symbol([a],'Pedana')
 const b=model.transform(model.fresh([a]),{angle:Math.PI/2,x:5,scale:2})[0]
 const s={name:'Copie',items:[a,b]},m=model.meta(s)
 m.parts.push(part)
 model.group(s,[a.id],'Prima',part.id)
 const other=model.group(s,[b.id],'Seconda',part.id)
 other.angle=Math.PI/2;other.scale=2
 m.tags.push({id:'tag',name:'Fase 2',ids:[b.id],hidden:true})
 const updated=model.copy(part)
 updated.items[0].h=.7
 updated.items[0].points=model.rectify(p(-1,-.5),p(1,.5))
 model.replacePart(s,updated)
 assert.equal(model.check(s),'')
 const [first,second]=s.items
 assert.deepEqual(model.visible(s).items,[first])
 close(first.h,.7);close(second.h,1.4)
 close(model.center([second]).x,6)
 close(Math.max(...second.points.map(p=>p.x)),7)
 assert.deepEqual(m.tags[0].ids,[second.id])
 s.items.pop()
 assert.equal(model.check(model.cleanup(s)),'')
 assert.equal(m.groups.length,1);assert.equal(m.tags.length,0)
})
test('Il lettore respinge dati incongruenti, tag alterati e campi non previsti',()=>{
 const s=room(),m=model.meta(s)
 const g=model.group(s,[s.items[0].id],'Pavimento')
 assert.equal(model.check(s),'')
 for(const mutate of [
  o=>{o.meta.groups[0].ids=['assente']},
  o=>{o.meta.groups[0].id='"><script>'},
  o=>{o.meta.groups[0].component=g.id},
  o=>{o.meta.prices={x:-3}},
  o=>{o.items[1].id=o.items[0].id},
  o=>{o.items[1].material='toString'},
  o=>{o.items.push({...model.path([p(0,0),p(2,2)]),z:0})},
  o=>{o.meta.marks.push({id:'m',type:'dim',points:[p(1,1)],offset:20})},
  o=>{o.meta.scenes=[{name:'a',id:'s'}]}
 ]){
   const bad=model.copy(s)
   mutate(bad)
   assert.ok(model.check(bad))
 }
 assert.equal(m.groups.length,1)
})
test('Rettangoli ruotati, poligoni, archi e angoli mantengono le misure del progetto',()=>{
 const pts=model.rectify(p(0,0),p(3,4),p(-4,3))
 close(geo.area(pts),25)
 close(model.angleAt(...pts),90)
 const hex=model.circle(p(0,0),p(0,2),6)
 close(geo.area(hex),6*Math.sqrt(3))
 const arc=model.arc(p(-1,0),p(1,0),p(0,1))
 for(const a of arc){close(Math.hypot(a.x,a.y),1);assert(a.y> -1e-5)}
 assert.throws(()=>model.arc(p(1,1),p(2,2),p(3,3)))
})
test('L’aggancio distingue vertici, punti medi, intersezioni e assi locali',()=>{
 const cam=view.camera(600,600,{plan:true,unit:100,center:{x:0,y:0,z:0},dx:0,dy:0})
 const s={items:[model.path([p(-1,0),p(1,0)]),model.path([p(.4,-1),p(.4,1)])]}
 const infer=(x,y)=>view.snap(cam.project(x,y),cam,s,null,true,false).hint
 assert.equal(infer(.97,.03),'Vertice')
 assert.equal(infer(.03,.02),'Punto medio')
 assert.equal(infer(.39,.02),'Intersezione')
 const locked=view.snap(cam.project(.9,1),cam,s,p(0,0),true,true,.05,{angle:Math.PI/4,x:0,y:0})
 close(locked.x,locked.y)
})
