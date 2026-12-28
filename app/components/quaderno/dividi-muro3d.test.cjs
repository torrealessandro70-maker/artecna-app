/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let dividiMuro,intersezioneTaglio,demolisciTratto,makeWall,along,dist,check,meta,group,symbol
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({dividiMuro,intersezioneTaglio,demolisciTratto}=await import(dir+'tratto-demolizione.js'))
  ;({makeWall,along,dist}=await import(dir+'geometry.js'))
  ;({check,meta,group,symbol}=await import(dir+'project.js'))
})
const p=(x,y)=>({x,y})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
function modello(){
  const muro=makeWall(p(1,2),p(5,5),2.9,.2)
  muro.id='tramezzo'
  muro.openings=[
    {kind:'door',at:.8,sill:0,h:2.1,w:.8,id:'porta',hinge:'end',swing:-1},
    {kind:'void',at:2.25,sill:.2,h:2.5,w:1.5,id:'vano'},
    {kind:'window',at:4.15,sill:.9,h:1.2,w:.9,id:'finestra'}
  ]
  return {name:'Piano terra',items:[muro]}
}

test('Dividi muro · conserva tutte le fasi, i vani e le posizioni in diagonale',()=>{
  for(const phase of [undefined,'demo','new']){
    const scene=modello(),w=scene.items[0]
    if(phase)w.phase=phase
    const original=structuredClone(scene)
    const {next,ids,selected}=dividiMuro(scene,w.id,1.5)
    assert.deepEqual(scene,original)
    assert.equal(check(JSON.parse(JSON.stringify(next))),'')
    assert.deepEqual(ids,[w.id,selected])
    assert.notEqual(w.id,selected)
    const [a,b]=next.items
    assert.deepEqual(next.items.map(i=>i.id),ids)
    assert.deepEqual(next.items.map(i=>i.phase),[phase,phase])
    assert.deepEqual(a.a,w.a);assert.deepEqual(a.b,b.a);assert.deepEqual(b.b,w.b)
    near(dist(a.a,a.b),1.5);near(dist(b.a,b.b),3.5)
    assert.deepEqual(a.openings,[w.openings[0]])
    assert.equal(b.openings.length,2)
    b.openings.forEach((o,j)=>{
      const old=w.openings[j+1]
      assert.deepEqual(o,{...old,at:old.at-1.5})
      near(dist(along(w,old.at),along(b,o.at)),0)
    })
    const ripeti=dividiMuro(next,selected,1.5)
    assert.deepEqual(ripeti.next.items.map(i=>i.openings[0].kind),['door','void','window'])
  }
})

test('Dividi muro · piani, categorie, gruppo, testate e finiture indipendenti',()=>{
  const scene=modello(),w=scene.items[0]
  const finish={width:.6,height:1.2,joint:.003,grout:'#ddccff',layout:'half',angle:90}
  Object.assign(w,{phase:'new',cutA:.18,cutB:-.2,z:.4,material:'mattone',
    finish,display:{mode:'transparent',opacity:55},coatings:{
      'side+':{material:'marmo',color:'#f5eeee',finish},a:{color:'#bb5533'},b:{color:'#010203'}
    }})
  const m=meta(scene)
  m.tags.push({id:'muri',name:'Muri',ids:[w.id],hidden:false})
  m.storeys=[{id:'piano',name:'Primo',z:3,ids:[w.id],hidden:false}]
  m.activeStorey='piano'
  group(scene,[w.id],'Zona notte')
  const {next,ids}=dividiMuro(scene,w.id,3.3)
  for(const rows of [next.meta.tags,next.meta.storeys,next.meta.groups])assert.deepEqual(rows[0].ids,ids)
  const [a,b]=next.items
  assert.deepEqual([a.cutA,a.cutB,b.cutA,b.cutB],[w.cutA,0,0,w.cutB])
  assert.deepEqual([a.coatings.a,b.coatings.b],[w.coatings.a,w.coatings.b])
  assert.deepEqual([a.coatings.b,b.coatings.a],[undefined,undefined])
  for(const key of ['material','z','t','h','color','display','finish'])assert.deepEqual([a[key],b[key]],[w[key],w[key]])
  b.coatings['side+'].finish.width=.3
  b.display.opacity=10
  b.finish.angle=45
  assert.equal(a.coatings['side+'].finish.width,.6)
  assert.equal(a.finish.angle,90)
  assert.equal(a.display.opacity,55)
  assert.equal(check(next),'')
})

test('Dividi muro · blocca tagli incompatibili senza modificare il modello',()=>{
  const scene=modello(),w=scene.items[0]
  const original=structuredClone(scene)
  for(const n of [NaN,Infinity,-5,7,0,5,.099,4.901])assert.throws(()=>dividiMuro(scene,w.id,n),/10 cm|tra A e B/)
  for(const n of [.1,4.9])assert.equal(check(dividiMuro(scene,w.id,n).next),'')
  for(const [at,msg] of [[.8,/porta/],[2,/vano vuoto/],[4,/finestra/]]){
    assert.throws(()=>dividiMuro(scene,w.id,at),msg)
    assert.throws(()=>demolisciTratto(scene,w.id,at,4.8),msg)
  }
  assert.throws(()=>dividiMuro(scene,'altro',1.5),/Seleziona un muro/)
  assert.deepEqual(scene,original)
  Object.assign(w,{cutA:.2,cutB:-.15})
  assert.throws(()=>dividiMuro(scene,w.id,.15),/obliqua/)
  const part=symbol([w],'Parete')
  meta(scene).parts.push(part)
  group(scene,[w.id],'Zona giorno',part.id)
  const linked=structuredClone(scene)
  assert.throws(()=>dividiMuro(scene,w.id,1.5),/componente collegato/)
  assert.deepEqual(scene,linked)
})

test('Dividi muro · intersezione reale fra il segmento tracciato e l’asse del muro',()=>{
  const w=modello().items[0],x=along(w,2.4)
  for(const [a,b] of [[p(x.x,1),p(x.x,6)],[p(0,x.y),p(6,x.y)],[p(x.x-2,x.y+1),x]]){
    near(intersezioneTaglio(w,a,b),2.4)
    near(intersezioneTaglio(w,b,a),2.4)
    near(intersezioneTaglio({...w,a:w.b,b:w.a},a,b),2.6)
  }
  near(intersezioneTaglio(w,p(1,1),p(1,5)),0)
  near(intersezioneTaglio(w,p(5,1),p(5,6)),5)
  for(const [p1,p2] of [[p(2,1),p(2,2)],[p(0,0),p(0,3)],[x,x],[w.a,w.b],[p(1,3),p(5,6)]])
    assert.equal(intersezioneTaglio(w,p1,p2),null)
})
