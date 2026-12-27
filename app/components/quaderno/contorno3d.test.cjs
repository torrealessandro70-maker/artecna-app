/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let joinedContour,selectedContour,path,check,planeArea
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({joinedContour,selectedContour}=await import(base+'contorno.js'))
  ;({path,check}=await import(base+'project.js'))
  ;({planeArea}=await import(base+'kernel.js'))
})
const p=(x,y,z=0)=>({x,y,z})
const a=p(0,0),b=p(4,0),c=p(4,3),d=p(0,3)
const line=(...points)=>path(points)
const ring=(...points)=>points.map((v,i)=>line(v,points[(i+1)%points.length]))
const valid=({face,ids},lines)=>{
  assert.equal(check({name:'Area',items:[face]}),'')
  assert.ok(!lines.some(i=>i.id===face.id))
  assert.deepEqual(ids.slice().sort(),lines.map(i=>i.id).sort())
}

test('Contorni · l’ultimo lato unisce linee separate e invertite senza consumare i rami esterni',()=>{
  const chain=[line(c,b),line(a,b),line(c,d)]
  const paths=[line(c,p(5,3)),...chain,line(p(-1,0),a),line(p(4,5),d),line(b,p(2,0,1))]
  const points=[d,a],copy=structuredClone({paths,points})
  const result=joinedContour(paths,points)
  valid(result,chain)
  assert.equal(result.face.kind,'solid')
  assert.equal(result.face.h,0)
  assert.deepEqual(result.face.points,[d,a,b,c].map(({x,y})=>({x,y})))
  assert.deepEqual({paths,points},copy)
})

test('Contorni · conserva tutti i vertici delle polilinee e della bozza in quota',()=>{
  const raised=v=>({...v,z:2})
  const paths=[line(...[a,p(2,0),b].map(raised))]
  const points=[b,c,d,a].map(raised)
  const result=joinedContour(paths,points)
  valid(result,paths)
  assert.equal(result.face.z,2)
  assert.deepEqual(result.face.points,[b,c,d,a,p(2,0)].map(({x,y})=>({x,y})))
  assert.equal(joinedContour([line(a,b,c)],[b,d,a]),null)
})

test('Contorni · facce verticali e oblique rimangono nel piano di origine',()=>{
  for(const z of [0,1]){
    const u=p(0,z,2),v=p(4,z,2)
    const old=[line(a,u,v),line(b,v)]
    const auto=joinedContour(old,[b,a])
    valid(auto,old)
    assert.equal(auto.face.kind,'face')
    assert.equal(planeArea(auto.face.points),4*Math.hypot(z,2))
    const all=[line(b,a),...old]
    const manual=selectedContour(all)
    valid(manual,all)
    assert.deepEqual(manual.face.points,auto.face.points)
  }
})

test('Contorni · il confronto degli estremi è spaziale e non forza i punti su una griglia',()=>{
  const almost=p(-.35e-6,-.3e-6,.5e-6),other=p(4+3e-7,1e-7)
  const old=[line(almost,other),line(b,c,d)]
  const result=joinedContour(old,[d,a])
  valid(result,old)
  assert.deepEqual(result.face.points[1],{x:0,y:0})
  assert.equal(result.face.points[2].x,other.x)
  for(const start of [p(0,0,1.1e-6),p(.8e-6,.8e-6),p(0,0,2)]){
    const paths=[line(start,b,c,d)]
    assert.equal(joinedContour(paths,[d,a]),null)
    assert.throws(()=>selectedContour([...paths,line(d,a)]),/chiuso/)
  }
})

test('Contorni · più chiusure valide restano separate, anche se hanno lunghezze diverse',()=>{
  const first=line(b,c,a),other=[line(b,p(2,-2)),line(p(2,-2),a)]
  for(const paths of [[first,...other],[...other,first],[first,line(a,c,b)]]){
    assert.equal(joinedContour(paths,[a,b]),null)
    assert.throws(()=>selectedContour([line(a,b),...paths]),/contorno/)
  }
  const invalid=line(b,d,c,a)
  const result=joinedContour([invalid,...other],[a,b])
  valid(result,other)
})

test('Contorni · incroci, punti non complanari, linee aperte o coincidenti non producono una faccia',()=>{
  for(const points of [
    [a,c,b,d],[a,b,p(4,3,.1),d],[a,b,p(1,0)],[a,b,p(2,202),d],[a,b]
  ]){
    const lines=ring(...points)
    assert.equal(joinedContour(lines.slice(1),lines[0].points),null)
    assert.throws(()=>selectedContour(lines))
  }
  for(const pts of [[],[a],[a,b],[a,b,c,a]])assert.equal(joinedContour([],pts),null)
  assert.equal(joinedContour([line(a,b)],[a,b,c,a]),null)
  assert.equal(joinedContour([line(a,b)],[d,a]),null)
})

test('Contorni · la selezione deve esaurire un singolo anello, anche per una polilinea già chiusa',()=>{
  const one=[line(a,b,c,d,a)]
  valid(selectedContour(one),one)
  const lines=[line(d,c),line(b,c),line(d,a),line(b,a)]
  const copy=structuredClone(lines)
  valid(selectedContour(lines),lines)
  assert.deepEqual(lines,copy)
  const separate=ring(p(6,0),p(8,0),p(8,2))
  for(const group of [[],lines.slice(1),[line(a,b,c,d)],[...lines,line(c,p(5,4))],
    [...lines,...separate],[...lines,lines[0]],[...lines,{kind:'wall'}]]){
    assert.throws(()=>selectedContour(group),/contorno/)
  }
})

test('Contorni · conserva fino a 256 vertici senza semplificare né troncare il perimetro',()=>{
  const polygon=n=>ring(...Array.from({length:n},(_,i)=>p(Math.cos(i*2*Math.PI/n),Math.sin(i*2*Math.PI/n))))
  const allowed=polygon(256)
  const result=joinedContour(allowed.slice(1),allowed[0].points)
  valid(result,allowed.slice(1))
  assert.equal(result.face.points.length,256)
  const lines=polygon(257)
  assert.equal(joinedContour(lines.slice(1),lines[0].points),null)
  assert.throws(()=>selectedContour(lines),/256 vertici/)
})

test('Contorni · una rete molto ramificata e scollegata mantiene tutte le linee originali',()=>{
  const nodes=Array.from({length:20},(_,i)=>p(i,1))
  const network=[line(a,nodes[0]),line(b,d)]
  for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++)network.push(line(nodes[i],nodes[j]))
  const copy=structuredClone(network)
  assert.equal(joinedContour(network,[b,a]),null)
  assert.deepEqual(network,copy)
})
