/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let strokeContour,project,planeArea,faceNormal
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({strokeContour}=await import(base+'ciclo-linee.js'))
  project=await import(base+'project.js')
  ;({planeArea,faceNormal}=await import(base+'kernel.js'))
})
const p=(x,y,z=0)=>({x,y,z})
const rectangle=(left=0,right=2)=>[p(left,0),p(right,0),p(right,2),p(left,2)]
const planes=[
  ({x,y})=>p(x,y,3),
  ({x,y})=>p(5,y,x),
  ({x,y})=>p(x,y*.6,2+y*.8)
]
const area=i=>planeArea(i.points.map(q=>({...q,z:q.z??i.z??0})))
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,'Misure diverse '+x+' e '+y)
function draw(paths,points,bases=[],gap=0){
  const before=structuredClone([paths,points,bases])
  const match=strokeContour(paths,points,bases,gap)
  assert.ok(match,'Contorno senza area')
  assert.deepEqual([paths,points,bases],before)
  assert.equal(project.check({name:'Disegno',items:[...match.created,...match.rest].map(c=>c.item)}),'')
  return match
}
test('Aree adiacenti · bordo completo e parziale in pianta, in verticale e su piano inclinato',()=>{
  for(const transform of planes){
    const base=project.closedLine(rectangle().map(transform))
    for(const [a,b] of [[0,2],[.4,1.2],[1.2,.4]]){
      const outline=[p(0,a),p(-1,a),p(-1,b),p(0,b)].map(transform)
      const match=draw([],outline,[base])
      assert.equal(match.created.length,1)
      assert.deepEqual(match.ids,[])
      assert.deepEqual(match.rest,[])
      assert.notEqual(match.face.id,base.id)
      assert.equal(match.face.kind,base.kind)
      assert.equal(match.face.z,base.z)
      near(area(match.face),Math.abs(b-a))
    }
  }
})
test('Divisione · conserva superficie, verso, categoria, piano, gruppo e aspetto di entrambe le parti',()=>{
  for(const transform of planes){
    const base=project.closedLine(rectangle().map(transform).reverse())
    Object.assign(base,{label:'Sala',material:'rovere',color:'#b46316',display:{mode:'transparent',opacity:37}})
    const scene={name:'Base',items:[base]},m=project.meta(scene)
    project.group(scene,[base.id],'Zona')
    m.tags.push({id:'c',name:'Categoria',ids:[base.id],hidden:false})
    m.storeys=[{id:'p',name:'Piano',z:0,ids:[base.id],hidden:false}]
    m.activeStorey='p'
    const original=structuredClone(scene)
    for(const cut of [
      [p(0,0),p(2,2)],
      [p(0,1),p(2,1)],
      [p(0,1),p(.5,1),p(.5,0)]
    ]){
      const match=draw([],cut.map(transform),[base])
      const next=project.replaceContour(scene,match)
      assert.deepEqual(scene,original)
      assert.equal(project.check(next),'')
      assert.equal(next.items.length,2)
      const ids=next.items.map(i=>i.id)
      assert.ok(ids.includes(base.id))
      near(area(next.items[0])+area(next.items[1]),4)
      for(const i of next.items){
        assert.equal(i.kind,base.kind)
        for(const k of ['material','color','display','label','z'])assert.deepEqual(i[k],base[k])
        if(i.kind==='face'){
          const n=faceNormal(i.points),old=faceNormal(base.points)
          near(n.x*old.x+n.y*old.y+n.z*old.z,1)
        }
      }
      for(const level of [next.meta.groups[0],next.meta.tags[0],next.meta.storeys[0]])assert.deepEqual(level.ids,ids)
    }
  }
})
test('Divisione · una linea passante attraverso due aree conserva solo le eccedenze e distingue le categorie',()=>{
  const a=project.closedLine(rectangle()),b=project.closedLine(rectangle(2,4))
  const scene={name:'Doppia',items:[a,b]},m=project.meta(scene)
  m.tags.push({id:'c',name:'A',ids:[a.id],hidden:false},{id:'d',name:'B',ids:[b.id],hidden:false})
  const match=draw([],[p(-1,1),p(5,1)],scene.items)
  const next=project.replaceContour(scene,match)
  assert.equal(project.check(next),'')
  assert.deepEqual(match.rest.map(r=>project.lineLength(r.item.points)),[1,1])
  assert.equal(match.created.length,4)
  for(const {item} of match.created)near(area(item),2)
  for(const [index,tag] of next.meta.tags.entries()){
    assert.equal(tag.ids.length,2)
    assert.ok(next.items.filter(i=>tag.ids.includes(i.id)).every(i=>i.points.every(q=>q.x>=2*index&&q.x<=2*index+2)))
  }
})
test('Rete a T · individua i due vani distinti con rientri, lascia aperta una diramazione',()=>{
  const walls=[p(-2,0),p(-2,2),p(1,2),p(1,1),p(2,1),p(2,0)]
  const divider=project.path([p(0,-1),p(0,2)])
  const branch=project.path([p(-1,2),p(-1,1)])
  const result=draw([project.path(walls),divider,branch],[p(-2,0),p(2,0)])
  assert.deepEqual(result.created.map(c=>area(c.item)).sort(),[3,4])
  assert.ok(!result.ids.includes(branch.id))
  assert.equal(result.rest.length,1)
  near(project.lineLength(result.rest[0].item.points),1)
})
test('Rete con più percorsi · segue la stanza vicina senza inglobare quelle adiacenti',()=>{
  const outer=project.path([p(0,0),p(-3,0),p(-3,2),p(2,2),p(2,0)])
  const inner=project.path([p(0,0),p(0,2)])
  const match=draw([outer,inner],[p(0,0),p(2,0)])
  assert.equal(match.created.length,1)
  near(area(match.face),4)
  assert.equal(match.rest.length,1)
  near(project.lineLength(match.rest[0].item.points),8)
})
test('Contatti · direzione Orto invariata a un piccolo scarto, misura esatta e piani distinti rispettati',()=>{
  const lines=[project.path([p(0,0),p(2,0)]),project.path([p(2.001,2),p(2.001,0)]),project.path([p(.001,2.001),p(2.001,2.001)])]
  const draft=[p(0,0),p(0,2)]
  assert.equal(strokeContour(lines,draft),null)
  const match=draw(lines,draft,[],.01)
  assert.equal(match.rest.length,0)
  assert.equal(match.face.points.length,4)
  near(area(match.face),2.001**2)
  assert.equal(strokeContour(lines,[p(0,0),p(0,1.9)],[],.01),null)
  assert.equal(strokeContour(lines,[p(0,0,.001),p(0,2,.001)],[],.01),null)
})
test('Bordi esclusi · un duplicato, un solido estruso e una proiezione su un’altra quota non creano facce',()=>{
  const face=project.closedLine(rectangle())
  assert.equal(strokeContour([],[p(0,0),p(2,0)],[face]),null)
  assert.equal(strokeContour([],[p(0,1),p(2,1)],[{...face,h:1}]),null)
  assert.equal(strokeContour([],[p(0,1),p(2,1)],[{...face,z:.01}],.05),null)
  assert.equal(strokeContour([],[p(0,1),p(1,1)],[face]),null)
  assert.equal(strokeContour([],[p(0,1),p(2,1)],[face,project.closedLine(rectangle())]),null)
})
test('Piani ambigui · due contorni su piani diversi restano linee per la scelta manuale',()=>{
  const a=project.path([p(0,0),p(0,2),p(2,2),p(2,0)])
  const b=project.path([p(0,0),p(0,0,2),p(2,0,2),p(2,0)])
  assert.equal(strokeContour([a,b],[p(0,0),p(2,0)]),null)
})
test('Chiusura a metà lato · colma lo spazio tra estremità allineate e riusa il bordo opposto',()=>{
  for(const transform of planes){
    const base=project.closedLine(rectangle().map(transform))
    const a=project.path([p(0,0),p(-1,0),p(-1,.5)].map(transform))
    const b=project.path([p(0,2),p(-1,2),p(-1,1.5)].map(transform))
    const match=draw([a,b],[p(-1,.5),p(-1,1.5)].map(transform),[base])
    assert.equal(match.rest.length,0)
    near(area(match.face),2)
    const next=project.replaceContour({name:'Base',items:[a,base,b]},match)
    assert.equal(project.check(next),'')
    assert.deepEqual(next.items,[base,match.face])
  }
})
test('Recupero Orto · niente residui submillimetrici al clic, eccedenze esatte conservate',()=>{
  const shape=[p(-1,0),p(2,0),p(2,2.0001)]
  const lines=[project.path(shape),project.path([p(0,2),p(2,2)])]
  const exact=draw(lines,[p(0,0),p(0,2)])
  assert.equal(exact.rest.length,2)
  near(project.lineLength(exact.rest[1].item.points),.0001)
  const click=draw(lines,[p(0,0),p(0,1.999)],[],.01)
  assert.equal(click.rest.length,1)
  near(project.lineLength(click.rest[0].item.points),1)
})
test('Rete a T · il tramezzo a una frazione di pixel prevale sul perimetro complessivo',()=>{
  const walls=project.path([p(-2,0),p(-2,2),p(2,2),p(2,0)])
  const divider=project.path([p(0,.0001),p(0,2)])
  const result=draw([walls,divider],[p(-2,0),p(2,0)],[],.01)
  assert.deepEqual(result.created.map(c=>area(c.item)),[4,4])
  assert.equal(result.rest.length,0)
})
test('Categorie · una divisione completata con un tratto precedente conserva anche la categoria del tratto',()=>{
  const base=project.closedLine(rectangle())
  const divider=project.path([p(0,1),p(1,1)])
  const scene={name:'Sala',items:[base,divider]},m=project.meta(scene)
  m.tags.push({id:'c',name:'Sala',ids:[base.id],hidden:false},{id:'r',name:'Rilievo',ids:[divider.id],hidden:false})
  const match=draw([divider],[p(1,1),p(2,1)],[base])
  const next=project.replaceContour(scene,match)
  assert.equal(project.check(next),'')
  assert.equal(next.items.length,2)
  for(const tag of next.meta.tags)assert.deepEqual(tag.ids,next.items.map(i=>i.id))
})
test('Categorie · chiusure simultanee conservano le categorie dei soli bordi coinvolti',()=>{
  const a=project.path([p(-2,0),p(-2,2),p(0,2)])
  const b=project.path([p(2,0),p(2,2),p(0,2)])
  const divider=project.path([p(0,0),p(0,2)])
  const scene={name:'Doppia',items:[a,b,divider]},m=project.meta(scene)
  m.tags.push({id:'a',name:'Sinistra',ids:[a.id],hidden:false},{id:'b',name:'Destra',ids:[b.id],hidden:false})
  const match=draw([a,b,divider],[p(-2,0),p(2,0)])
  const next=project.replaceContour(scene,match)
  assert.equal(project.check(next),'')
  for(const [index,tag] of next.meta.tags.entries()){
    assert.equal(tag.ids.length,1)
    assert.ok(next.items.find(i=>i.id===tag.ids[0]).points.every(q=>index?q.x>=0:q.x<=0))
  }
})
test('Divisione a T · ultima linea produce tre vani senza duplicare la superficie comune',()=>{
  for(const transform of planes){
    const base=project.closedLine(rectangle().map(transform))
    const branch=project.path([p(1,2),p(1,1)].map(transform))
    const match=draw([branch],[p(0,1),p(2,1)].map(transform),[base])
    const next=project.replaceContour({name:'Tre vani',items:[branch,base]},match)
    assert.equal(project.check(next),'')
    assert.equal(next.items.length,3)
    const areas=next.items.map(area).sort()
    for(const [index,expected] of [1,1,2].entries())near(areas[index],expected)
  }
})
test('Divisione a T · elimina solo la coda inferiore al tratto minimo quando si clicca',()=>{
  const base=project.closedLine(rectangle())
  for(const [over,gap,count] of [[.003,.05,0],[.003,0,1],[.006,.05,1]]){
    const branch=project.path([p(1,2),p(1,1-over)])
    const match=draw([branch],[p(0,1),p(2,1)],[base],gap)
    assert.equal(match.created.length,3)
    assert.equal(match.rest.length,count)
  }
})
