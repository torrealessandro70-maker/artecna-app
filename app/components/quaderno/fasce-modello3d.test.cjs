/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let check,copyCoatings,transform,fresh,classic,makeWall,makeRoom,resizeWall,
  dividiMuro,demolisciTratto,assegnaFase,coloriFasi
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({check,copyCoatings,transform,fresh,classic}=await import(dir+'project.js'))
  ;({makeWall,makeRoom}=await import(dir+'geometry.js'))
  ;({resizeWall}=await import(dir+'wall-pull.js'))
  ;({dividiMuro,demolisciTratto}=await import(dir+'tratto-demolizione.js'))
  ;({assegnaFase,coloriFasi}=await import(dir+'fasi.js'))
})
const start={x:0,y:0},end={x:4,y:0}
const finish=()=>({width:.6,height:.3,joint:.002,grout:'#a1b2c3',angle:90,layout:'half'})
const face=()=>({
  material:'pv_gres_sabbia',color:'#b8a678',finish:finish(),
  band:{height:1.2,upper:{color:'#efede4',material:'intonaco'}}
})
const wall=()=>({...makeWall(start,end,2.8,.2),coatings:{'side+':face()}})
const model=(...items)=>({name:'Rivestimenti bagno',items})

test('Fasce · riapertura di una stanza, quote diverse per lato e scambio dell’asse',()=>{
  const s=model(...makeRoom(start,{x:4,y:3})),room=classic(s)
  const w=s.items[1],second=face()
  second.band={height:2.1,upper:{color:'#efddee',finish:finish()}}
  w.coatings={'side+':face(),'side-':second}
  const saved=JSON.parse(JSON.stringify(s))
  assert.equal(check(saved),'')
  assert.deepEqual(classic(saved),room)
  assert.deepEqual(saved,s)
  const reversed=copyCoatings(w.coatings,true)
  assert.deepEqual(reversed['side+'],second)
  assert.deepEqual(reversed['side-'],face())
  reversed['side+'].band.upper.finish.width=1.2
  assert.equal(second.band.upper.finish.width,.6)
})

test('Fasce · rifiuta lati impropri, fasce annidate o campi estranei',()=>{
  const issue=(band,side='side+')=>check(model({...wall(),coatings:{[side]:{...face(),band}}}))
  const {band}=face()
  for(const side of ['top','a','b','reveal'])assert.ok(issue(band,side))
  for(const bad of [{},null,[],undefined,1,'',true,{height:1.2},{upper:band.upper},
    {...band,extra:true},...[
      face(),{},null,[],{color:'red'},{material:'marmo'},{...band.upper,material:'foo'},
      {...band.upper,extra:true},{...band.upper,finish:{...finish(),joint:.12}}
    ].map(upper=>({...band,upper}))])assert.ok(issue(bad))
  for(const height of [.001,2.799])assert.equal(issue({...band,height}),'')
  for(const height of [-1,0,.0009,2.7991,2.8,3,Infinity,NaN,'1.2',null])
    assert.match(issue({...band,height}),/linea di divisione/)
})

test('Fasce · il cambio di altezza del muro rispetta la quota locale della linea',()=>{
  const w=wall()
  w.z=3.3
  resizeWall(w,'top',1.8)
  assert.equal(check(model(w)),'')
  assert.equal(w.coatings['side+'].band.height,1.2)
  resizeWall(w,'top',1.2)
  assert.match(check(model(w)),/Sposta o rimuovi/)
})

test('Fasce · la scala agisce sulle quote e non sul formato della singola piastrella',()=>{
  const w=wall()
  w.z=3
  w.coatings['side+'].band.upper.finish=finish()
  w.coatings['side-']=w.coatings['side+']
  const [copy]=transform(fresh([w]),{scale:2,angle:Math.PI,x:1,y:2})
  assert.equal(check(model(copy)),'')
  assert.equal(copy.z,6)
  assert.equal(copy.h,5.6)
  for(const f of Object.values(copy.coatings)){
    assert.equal(f.band.height,2.4)
    assert.deepEqual(f.finish,finish())
    assert.deepEqual(f.band.upper.finish,finish())
  }
  assert.equal(w.coatings['side+'].band.height,1.2)
})

test('Fasce · dividi muro, demolizione parziale e confronto mantengono lo stato dei singoli fianchi',()=>{
  const w=wall(),s=model(w)
  const split=dividiMuro(s,w.id,2).next
  const demo=demolisciTratto(s,w.id,1,3).next
  for(const scene of [split,demo]){
    assert.equal(check(scene),'')
    for(const i of scene.items)assert.deepEqual(i.coatings,w.coatings)
    scene.items[0].coatings['side+'].band.upper.color='#123456'
    assert.deepEqual(scene.items[1].coatings['side+'],face())
    assert.deepEqual(w.coatings['side+'],face())
  }
  assert.equal(coloriFasi(demo,'compare').items[1].coatings,undefined)
  assert.deepEqual(coloriFasi(demo,'before').items[1].coatings['side+'],face())
  const nuova=assegnaFase(s,[w.id],'new')
  assert.equal(check(nuova),'')
  assert.deepEqual(nuova.items[0].coatings,w.coatings)
})

function obliqua(line){
  const c=face()
  c.band={line,upper:c.band.upper}
  return c
}
const near=(x,y)=>assert(Math.abs(x-y)<1e-10)
test('Fasce libere · richiede una linea normale unitaria interna al fianco e una sola modalità',()=>{
  const w=wall(),verify=line=>{
    w.coatings['side-']=obliqua(line)
    return check(model(w))
  }
  const valid={nx:-.6,nz:.8,d:0}
  for(const line of [valid,{nx:1,nz:0,d:.001},{nx:-1,nz:0,d:-3.999},
    {nx:0,nz:-1,d:-1.2},{nx:1+5e-9,nz:0,d:2}])assert.equal(verify(line),'')
  for(const line of [null,undefined,{},[],true,{nx:1,nz:0},{...valid,extra:0},
    {nx:0,nz:0,d:0},{nx:1+2e-8,nz:0,d:2},{nx:'1',nz:0,d:2},{...valid,d:Infinity},
    {...valid,nx:NaN},{...valid,d:-2.4},{...valid,d:2.24},{nx:1,nz:0,d:.0009},
    {nx:-1,nz:0,d:-3.9991},{nx:0,nz:-1,d:-2.7991}])assert.ok(verify(line))
  w.coatings['side-']=obliqua(valid)
  w.coatings['side-'].band.height=1.2
  assert.ok(check(model(w)))
  w.coatings['side-']=obliqua(valid)
  w.a=null
  assert.ok(check(model(w)))
})

test('Fasce libere · scambio di A e B, traslazione, rotazione e scala conservano i semipiani',()=>{
  const w=wall(),line={nx:-.6,nz:.8,d:-.25}
  w.coatings={'side+':obliqua(line),'side-':obliqua({nx:1,nz:0,d:3})}
  const reversed=copyCoatings(w.coatings,true,4)
  assert.deepEqual(reversed['side-'].band.line,{nx:.6,nz:.8,d:2.15})
  assert.deepEqual(reversed['side+'].band.line,{nx:-1,nz:0,d:-1})
  const [copy]=transform(fresh([w]),{scale:2,angle:Math.PI/2,x:3,y:-8})
  assert.deepEqual(copy.coatings['side+'].band.line,{nx:-.6,nz:.8,d:-.5})
  assert.deepEqual(copy.coatings['side+'].finish,finish())
  assert.equal(check(model(copy)),'')
  assert.deepEqual(w.coatings['side+'],obliqua(line))
})

test('Fasce libere · la demolizione di un muro diagonale conserva lato e posizione della linea',()=>{
  const w=wall()
  w.b={x:2.4,y:3.2}
  w.z=5
  w.coatings={'side+':obliqua({nx:1,nz:0,d:1.75}),'side-':obliqua({nx:-1,nz:0,d:-1.75})}
  const {next}=demolisciTratto(model(w),w.id,3,1)
  assert.equal(check(next),'')
  const [left,mid,right]=next.items.map(i=>i.coatings)
  const {band,...lower}=face()
  assert.deepEqual(left,{'side+':lower,'side-':band.upper})
  assert.deepEqual(right,{'side+':band.upper,'side-':lower})
  assert.deepEqual(mid['side+'].band.line,{nx:1,nz:0,d:.75})
  assert.deepEqual(mid['side-'].band.line,{nx:-1,nz:0,d:-.75})
  assert.equal(w.coatings['side+'].band.line.d,1.75)
})

test('Fasce libere · la stessa linea prosegue su più tratti e si semplifica sul confine',()=>{
  const w=wall()
  w.coatings['side+']=obliqua({nx:.6,nz:.8,d:2.1})
  const {next}=dividiMuro(model(w),w.id,2)
  assert.equal(check(next),'')
  const [left,right]=next.items.map(i=>i.coatings['side+'])
  near(left.band.line.d,2.1)
  near(right.band.line.d,.9)
  right.band.upper.color='#343434'
  assert.equal(left.band.upper.color,face().band.upper.color)
  for(const d of [1.9995,2,2.0005]){
    w.coatings['side+']=obliqua({nx:1,nz:0,d})
    const [a,b]=dividiMuro(model(w),w.id,2).next.items.map(i=>i.coatings['side+'])
    assert.equal(a.band,undefined)
    assert.equal(a.material,'pv_gres_sabbia')
    assert.deepEqual(b,face().band.upper)
  }
})
