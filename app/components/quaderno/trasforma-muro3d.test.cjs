/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let analizzaPareti,creaPareti,vicino,applicaPareti,check,meta,transform,compute,wallPoint,wallSnap
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({analizzaPareti,creaPareti,vicino,applicaPareti}=await import(base+'trasforma-muro.js'))
  ;({check,meta,transform}=await import(base+'project.js'))
  ;({compute}=await import(base+'computo.js'))
  ;({wallPoint}=await import(base+'view.js'))
  ;({wallSnap}=await import(base+'wall-snap.js'))
})
const point=(x,y,z=0)=>({x,y,z})
const loop=coords=>coords.map(([x,y])=>({x,y}))
const color='#123456'
const solid=(id,points=loop([[0,0],[6,0],[6,.2],[0,.2]]))=>({id,kind:'solid',h:2.9,color,points})
const corner=()=>solid('angolo',loop([[0,0],[6,0],[6,.2],[.2,.2],[.2,4],[0,4]]))
const scene=(...items)=>({name:'Test pareti',items})
const defaults={t:.16,h:2.7,side:'left'}
const near=(x,y)=>assert(Math.abs(x-y)<1e-7,x+' ≠ '+y)
const planOf=s=>analizzaPareti(s,s.items.map(i=>i.id))
const vano=(w,at=1)=>({wallId:w.id,kind:'door',w:.9,h:2.1,sill:0,at})

test('Pareti · clic sul ritorno della L, vano sul tratto giusto, computo e nessun mutamento in anteprima',()=>{
  const s=scene(corner()),prev=structuredClone(s)
  const plan=planOf(s),walls=creaPareti(plan,defaults)
  assert.equal(walls.length,2)
  const hit=vicino(walls,{x:.06,y:2.6}),w=walls[hit.index]
  near(w.a.x,.1);near(w.b.x,.1)
  near(w.a.y+Math.sign(w.b.y-w.a.y)*hit.at,2.6)
  const {next,selection}=applicaPareti(s,plan,walls,vano(w,hit.at))
  assert.equal(check(next),'')
  assert.deepEqual(s,prev);assert.equal(w.openings.length,0)
  assert.deepEqual(selection,[next.items[hit.index].openings[0].id])
  const {stats}=compute(next)
  assert.equal(stats.doors,1);assert.equal(stats.walls,2);assert.equal(stats.solids,0)
  near(stats.openings,1.89);near(stats.net,stats.gross-1.89)
  near(stats.volume,stats.net*.2)
})

test('Pareti · selezione mista mantiene categoria, piano, gruppo, materiale e trasparenza delle parti',()=>{
  const item={...corner(),label:'Tramezzi',material:'cemento',display:{mode:'transparent',opacity:55}}
  const floor={...solid('base'),kind:'floor'},hidden={...solid('hidden'),hidden:true}
  const s=scene(item,floor,hidden,solid('piano2'))
  const m=meta(s),ids=[item.id]
  m.parts.push({id:'c',name:'Tipo',items:[structuredClone(item)]})
  m.groups.push({id:'g',name:'Ingresso',component:'c',angle:0,scale:1,ids:[...ids]})
  m.tags.push({id:'tag',name:'Muratura',hidden:false,ids:[...ids]})
  m.activeStorey='pt'
  m.storeys=[{id:'pt',name:'Terra',z:0,hidden:false,ids:[item.id,floor.id,hidden.id]},
    {id:'p1',name:'Primo',z:3,hidden:false,ids:['piano2']}]
  assert.equal(check(s),'')
  const plan=planOf(s),walls=creaPareti(plan,defaults)
  assert.equal(plan.linked.size,1);assert.equal(plan.skipped.length,1);assert.equal(plan.ready.length,1)
  const {next,selection}=applicaPareti(s,plan,walls)
  assert.deepEqual(selection,walls.map(w=>w.id));assert.equal(selection[0],item.id)
  assert.equal(m.groups[0].component,'c');assert.equal(next.meta.groups[0].component,null)
  assert.deepEqual(next.meta.parts,m.parts)
  for(const entry of [next.meta.groups[0],next.meta.tags[0]])assert.deepEqual(entry.ids,selection)
  assert.deepEqual(next.meta.storeys[0].ids,[...selection,floor.id,hidden.id])
  assert.deepEqual(next.meta.storeys[1],m.storeys[1]);assert.deepEqual(next.items.slice(2),s.items.slice(1))
  for(const wall of walls)for(const k of ['material','color','display','label','h'])assert.deepEqual(wall[k],item[k])
})

test('Pareti · linea a più segmenti raccordati, lato sinistro e quota della traccia',()=>{
  const s=scene({kind:'path',id:'asse',color,points:[[0,0],[1,0],[4,0],[4,3]].map(([x,y])=>point(x,y,.4))})
  const plan=planOf(s),walls=creaPareti(plan,defaults)
  assert(plan.altezza&&plan.spessore);assert.equal(walls.length,2)
  near(walls[0].a.y,-.08);near(walls[1].b.x,4.08)
  assert.deepEqual(walls[0].b,walls[1].a)
  assert(walls.every(w=>w.z===.4&&w.h===2.7&&w.t===.16))
  const result=applicaPareti(s,plan,walls)
  assert.equal(check(result.next),'')
})

test('Pareti · da faccia verticale si ricava l’altezza, da area orizzontale lo spessore',()=>{
  const s=scene({kind:'face',id:'su',color,points:[point(0,0,1),point(5,0,1),point(5,0,3.8),point(0,0,3.8)]},
    {kind:'face',id:'giu',color,points:solid('p').points.map(p=>point(p.x,p.y+2,.2))})
  const plan=planOf(s),walls=creaPareti(plan,defaults)
  assert.equal(walls.length,2)
  near(walls[0].h,2.8);near(walls[0].t,.16);near(walls[0].z,1)
  near(walls[1].t,.2);near(walls[1].h,2.7);near(walls[1].z,.2)
  assert.equal(check(applicaPareti(s,plan,walls).next),'')
})

test('Pareti · apertura oltre le estremità, sovrapposta o troppo alta non sostituisce gli originali',()=>{
  const s=scene(solid('a'),solid('b')),prev=structuredClone(s)
  const plan=planOf(s),walls=creaPareti(plan,defaults),w=walls[1]
  assert.throws(()=>applicaPareti(s,plan,walls,vano(w,.1)),/esce/)
  assert.throws(()=>applicaPareti(s,plan,walls,{...vano(w),h:4}),/altezza/)
  const {wallId,...fields}=vano(w)
  w.openings.push({...fields,id:'vano-'+wallId})
  assert.throws(()=>applicaPareti(s,plan,walls,vano(w,1.2)),/sovrappongono/)
  assert.deepEqual(s,prev)
})

test('Pareti · un pavimento largo, un muro esistente e una traccia obliqua in Z restano invariati',()=>{
  const wall=creaPareti(planOf(scene(solid('gia'))),defaults)[0]
  const s=scene(wall,solid('largo',loop([[0,0],[4,0],[4,7],[0,7]])),
    {id:'rampa',kind:'path',color,points:[point(0,0),point(1,1,1)]})
  const plan=planOf(s)
  assert.equal(plan.ready.length,0);assert.equal(plan.skipped.length,3)
  assert.throws(()=>applicaPareti(s,plan,[]),/almeno una/)
})

test('Pareti · il vano si misura dalla base rialzata, lo snap usa la quota assoluta del bordo',()=>{
  const s=scene({...solid('tratto'),z:.7})
  const [w]=creaPareti(planOf(s),defaults)
  const cam={az:0,el:0,unit:100,project:(x,y,z=0)=>({x:100*x,y:-100*z})}
  const hit=wallPoint(cam,w,{x:220,y:-170})
  near(hit.at,2.2);near(hit.z,1);near(hit.pos(hit.at,hit.z).z,1.7)
  const other={...w,id:'secondo',z:1,h:3}
  const top=wallSnap(w,'top',3.31,[other],.05)
  near(top.value,3.3);near(top.point.z,4)
  const distant={...other,a:{x:6.5,y:.1},b:{x:8,y:.1},z:4}
  assert.equal(wallSnap(w,'b',7,[distant],.2),null)
  transform([w],{scale:2});near(w.z,1.4);near(w.h,5.8)
})

test('Pareti · all’incrocio a T conta il tratto toccato anche se il capo del ramo è più vicino',()=>{
  const s=scene(solid('T',loop([[0,0],[6,0],[6,.5],[3.1,.5],[3.1,3],[2.9,3],[2.9,.5],[0,.5]])))
  const walls=creaPareti(planOf(s),defaults)
  const hit=vicino(walls,{x:3,y:.48})
  near(walls[hit.index].t,.5);near(hit.at,3)
  near(walls[vicino(walls,{x:3,y:.51}).index].t,.2)
})

test('Pareti · copia di una parete interrata conserva la presa sul vertice alla quota reale',async()=>{
  const {basePoint}=await import('../../../public/quaderno-3d/v1/editor/agganci.js')
  const s=scene({...solid('interrato',loop([[10,11],[14,11],[14,11.2],[10,11.2]])),z:-3})
  const walls=creaPareti(planOf(s),defaults),p=basePoint(walls)
  near(p.x,10);near(p.y,11);near(p.z,-3);near(walls[0].h,2.9)
})

test('Pareti · un architrave può ricevere un serramento sottostante solo su richiesta',async()=>{
  const {vanoSotto}=await import('../../../public/quaderno-3d/v1/editor/trasforma-muro.js')
  const s=scene({...solid('lintel',loop([[0,0],[1.3,0],[1.3,.15],[0,.15]])),z:2.1,h:.7})
  const plan=planOf(s),walls=creaPareti(plan,defaults),[w]=walls
  const p=vanoSotto(w,{sill:0,h:2.1}),f=vanoSotto(w,{sill:.9,h:1.3})
  near(p.at,.65);near(p.w,1.3);near(p.h,2.1);near(f.h,1.2)
  near(applicaPareti(s,plan,walls).next.items[0].z,2.1)
  const m=scene(w)
  assert.equal(planOf(m).ready.length,0)
  assert.equal(analizzaPareti(m,[w.id],w).ready.length,1)
  assert.equal(vanoSotto({...w,z:0},{sill:0,h:2.1}),null)
  assert.equal(vanoSotto({...w,openings:[vano(w)]},{sill:0,h:2.1}),null)
})

test('Pareti · in pianta il riquadro riconosce un architrave sopra un vano a tutta larghezza',async()=>{
  const {boxKeys,camera}=await import('../../../public/quaderno-3d/v1/editor/view.js')
  const s=scene(solid('sopra'))
  const plan=planOf(s),walls=creaPareti(plan,defaults)
  const {next}=applicaPareti(s,plan,walls,{...vano(walls[0],3),w:6})
  const cam=camera(800,600,{plan:true,unit:70,center:{x:3,y:.1,z:0},dx:0,dy:0,az:0,el:.8})
  assert.deepEqual(boxKeys(next,cam,{x:0,y:0},{x:800,y:600}),['sopra'])
  assert.deepEqual(boxKeys(next,cam,{x:415,y:280},{x:385,y:320}),['sopra'])
  assert.deepEqual(boxKeys(next,cam,{x:385,y:280},{x:415,y:320}),[])
})

test('Pianta · da 5 selezionati a 5 muri con rettifica esplicita, senza modifiche durante l’analisi',()=>{
  const walls=Array.from({length:5},(_,i)=>solid('p'+i,loop([[0,i],[5,i],[5,i+.2],[0,i+.2]])))
  walls[1].points[3].x=.004
  walls[3].points[1].y+=.001
  const s=scene(...walls),ids=walls.map(i=>i.id),prev=structuredClone(s)
  assert.equal(planOf(s).ready.length,3)
  const plan=analizzaPareti(s,ids,null,{adatta:true})
  assert.equal(plan.rettifiche,2)
  assert.equal(plan.ready.length,5);assert.equal(plan.pending.length,0)
  const {next,selection}=applicaPareti(s,plan,creaPareti(plan,defaults))
  assert.deepEqual(selection,ids)
  assert(next.items.every(w=>w.kind==='wall'&&w.h===2.9))
  assert.deepEqual(s,prev);assert.equal(check(next),'')
})

test('Pianta · i muri esistenti, i pavimenti e le tracce sovrapposte non generano doppioni',()=>{
  const a=solid('solido'),b={...solid('secondo'),z:4}
  const [wall]=creaPareti(planOf(scene(b)),defaults)
  wall.openings.push({id:'vecchio',kind:'door',w:.9,h:2.1,sill:0,at:1})
  const line={id:'bordo',kind:'path',color,points:loop([[0,0],[6,0]])}
  const floor={...solid('f'),kind:'floor'}
  const other={...line,id:'altra',points:[point(0,0,9),point(6,0,9)]}
  const s=scene(wall,floor,a,line,other)
  const plan=planOf(s)
  assert.equal(plan.existing.length,1);assert.equal(plan.pending.length,0)
  assert.deepEqual(plan.ready.map(e=>e.source.id),['solido','altra'])
  assert.deepEqual(plan.skipped.filter(e=>e.duplicate).map(e=>e.source.id),['bordo'])
  const {next}=applicaPareti(s,plan,creaPareti(plan,defaults))
  assert.deepEqual(next.items[0],wall);assert.deepEqual(next.items[1],floor)
  assert.deepEqual(next.items[3],line);assert.equal(next.items[4].z,9)
})

test('Pianta · il clic individua la parete del vano anche con tratti sovrapposti',async()=>{
  const {trattoIndicato}=await import('../../../public/quaderno-3d/v1/editor/trasforma-muro.js')
  const s=scene(solid('sotto'),{...corner(),z:3},solid('fine'))
  const plan=planOf(s),items=creaPareti(plan,defaults)
  const hit=trattoIndicato(plan,items,'angolo',{x:3,y:.1})
  assert.equal(items[hit.index].z,3)
  assert.equal(trattoIndicato(plan,items,'nessuno',{x:3,y:.1}),null)
  const {next}=applicaPareti(s,plan,items,vano(items[hit.index],hit.at))
  assert.equal(next.items.length,4)
  assert.equal(next.items.filter(w=>w.openings.length).length,1)
  assert.equal(next.items.find(w=>w.openings.length).z,3)
})

test('Pianta · un nuovo vano sul muro già pronto conserva quello esistente e converte la selezione',()=>{
  const [native]=creaPareti(planOf(scene(solid('nativo'))),defaults)
  native.openings.push({id:'prima',kind:'window',w:1,h:1.2,sill:.9,at:1})
  const s=scene(solid('nuovo'),native),prev=structuredClone(s)
  const plan=analizzaPareti(s,['nuovo','nativo'],native,{adatta:true})
  const items=creaPareti(plan,defaults)
  assert.throws(()=>applicaPareti(s,plan,items,vano(native)),/sovrappongono/)
  const {next}=applicaPareti(s,plan,items,vano(native,3.8))
  assert.equal(next.items[0].kind,'wall');assert.equal(next.items[1].openings.length,2)
  assert.deepEqual(next.items[1].openings[0],native.openings[0]);assert.deepEqual(s,prev)
})

test('Pianta · i due tronconi in una sola mesh mantengono le rispettive quote e il gruppo',async()=>{
  const {asMesh,boolean}=await import('../../../public/quaderno-3d/v1/editor/kernel.js')
  const body=boolean(asMesh({...solid('basso'),z:-3}),{...solid('alto'),z:1,h:1.6},'union')
  const s=scene(body,solid('altro'))
  meta(s).groups.push({id:'insieme',name:'Facciata',angle:0,scale:1,component:null,ids:[body.id]})
  const plan=planOf(s),{next}=applicaPareti(s,plan,creaPareti(plan,defaults))
  assert.equal(check(next),'')
  assert.equal(next.items.length,3)
  assert.deepEqual(next.meta.groups[0].ids,next.items.slice(0,2).map(i=>i.id))
  const bodies=next.items.slice(0,2).sort((a,b)=>a.z-b.z)
  near(bodies[0].z,-3);near(bodies[0].h,2.9);near(bodies[1].z,1);near(bodies[1].h,1.6)
})

test('Pianta · una forma irregolare resta evidenziabile, la parte compatibile è atomica',()=>{
  const s=scene(solid('a'),solid('irregolare',loop([[0,1],[4,1],[4,1.2],[.4,1.2]])),solid('c'))
  const plan=analizzaPareti(s,['a','irregolare','c'],null,{adatta:true})
  assert.deepEqual(plan.pending.map(e=>e.source.id),['irregolare'])
  assert.equal(plan.rettifiche,0)
  const {next,selection}=applicaPareti(s,plan,creaPareti(plan,defaults))
  assert.deepEqual(selection,['a','c'])
  assert.deepEqual(next.items[1],s.items[1])
})

test('Pianta · in una selezione mista un unico anello produce quattro muri e lascia il centro libero',async()=>{
  const {boolean}=await import('../../../public/quaderno-3d/v1/editor/kernel.js')
  const outer=solid('stanza',loop([[0,0],[7,0],[7,5],[0,5]]))
  const inner={...solid('vuoto',loop([[.3,.3],[6.7,.3],[6.7,4.7],[.3,4.7]])),z:-.1,h:3.2}
  const ring=boolean(outer,inner,'subtract')
  const s=scene(ring,solid('tramezzo',loop([[3,.3],[3.1,.3],[3.1,4.7],[3,4.7]])))
  const plan=analizzaPareti(s,s.items.map(w=>w.id),null,{adatta:true})
  const result=applicaPareti(s,plan,creaPareti(plan,defaults))
  assert.equal(result.next.items.length,5)
  assert.equal(plan.rettifiche,0)
  assert.equal(plan.pending.length,0)
  near(compute(result.next).stats.volume,(35-6.4*4.4+.1*4.4)*2.9)
})
