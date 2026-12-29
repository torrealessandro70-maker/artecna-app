/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let makeRoom,makeWall,check,meta,ambientiValidi,riconosciAmbienti,vociAmbienti,aggiornaAmbienti
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({makeRoom,makeWall}=await import(base+'geometry.js'))
  ;({meta,check}=await import(base+'project.js'))
  ;({riconosciAmbienti,vociAmbienti,aggiornaAmbienti}=await import(base+'ambienti.js'))
  ;({ambientiValidi}=await import(base+'ambienti-dati.js'))
})
const point=(x,y)=>({x,y})
const wall=(x,y,X,Y,h=3,t=.2)=>makeWall(point(x,y),point(X,Y),h,t)
const room=(x=4,y=3)=>({name:'Prova',items:makeRoom(point(0,0),point(x,y),3,.2)})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const door=(at=1)=>({id:'door',kind:'door',at,w:.8,sill:0,h:2.1})
const windowAt=(at=1)=>({id:'window',kind:'window',at,w:1,sill:.8,h:1.2})

test('Ambienti · bagno 170 × 260, porta e finestra attraversano le finiture',()=>{
  const s=room(1.7,2.6)
  s.items[1].openings.push(door())
  s.items[2].openings.push(windowAt())
  for(const w of s.items.slice(1)){
    const face={material:'marmo',color:'#e9e7e4',band:{height:1.2,upper:{material:'intonaco',color:'#f2ede4'}}}
    w.coatings={'side+':face,'side-':face}
  }
  const original=structuredClone(s),[r]=riconosciAmbienti(s)
  assert.deepEqual(s,original)
  near(r.floor,4.42)
  near(r.ceiling,4.42)
  near(r.perimeter,8.6)
  near(r.skirting,7.8)
  near(r.gross,8.6*3)
  near(r.net,8.6*3-1.68-1.2)
  near(r.volume,4.42*3)
  assert.equal(r.walls.length,4)
  near(r.rows.find(j=>j.finish==='Marmo').quantity,9.36-.4)
  near(r.rows.find(j=>j.finish==='Intonaco').quantity,r.net-8.96)
})

test('Ambienti · un muro divisorio a filo o in asse ripartisce le aperture solo sul tratto interno',()=>{
  for(const y of [0,-.1]){
    const s=room()
    s.items[1].openings.push(windowAt())
    const t=wall(2,y,2,3-y)
    t.openings.push(door())
    s.items.push(t)
    const rooms=riconosciAmbienti(s)
    assert.equal(rooms.length,2)
    for(const r of rooms){
      near(r.floor,5.7)
      near(r.skirting,9)
      near(r.perimeter,9.8)
    }
    near(rooms[0].net,9.8*3-1.2-1.68)
    near(rooms[1].net,9.8*3-1.68)
    assert.notEqual(rooms[0].key,rooms[1].key)
  }
})

test('Ambienti · quattro incroci e due tramezzi senza spezzare gli assi',()=>{
  const s=room()
  s.items.push(wall(2,0,2,3),wall(0,1.5,4,1.5))
  const rooms=riconosciAmbienti(s)
  assert.equal(rooms.length,4)
  assert.equal(new Set(rooms.map(r=>r.key)).size,4)
  for(const r of rooms)near(r.floor,1.9*1.4)
})

test('Ambienti · perimetro aperto, pavimento isolato o estremità su quote diverse non chiudono un locale',()=>{
  const s=room()
  s.items.at(-1).z=1
  assert.deepEqual(riconosciAmbienti(s),[])
  s.items.pop()
  assert.deepEqual(riconosciAmbienti(s),[])
  assert.deepEqual(riconosciAmbienti({items:[s.items[0]]}),[])
})

test('Ambienti · elementi coincidenti non raddoppiano le superfici',()=>{
  const s=room()
  s.items.push({...s.items[1],id:'replica'})
  const rooms=riconosciAmbienti(s)
  assert.equal(rooms.length,1)
  near(rooms[0].floor,12)
  near(rooms[0].net,42)
})

test('Ambienti · una parete isolata toglie area e aggiunge entrambi i lati con testate',()=>{
  const s=room()
  s.items.push(wall(1,1,3,1))
  const [r]=riconosciAmbienti(s)
  assert.equal(r.holes.length,1)
  near(r.floor,11.6)
  near(r.perimeter,18.4)
  near(r.net,18.4*3)
})

test('Ambienti · locale annidato, pareti interne sottratte unicamente al locale contenitore',()=>{
  const s=room(7,7)
  s.items.push(...makeRoom(point(2,2),point(5,5),3,.2))
  const list=riconosciAmbienti(s)
  assert.equal(list.length,2)
  near(list[0].floor,49-3.4*3.4)
  near(list[0].perimeter,28+3.4*4)
  near(list[1].floor,9)
})

test('Ambienti · stanze oblique di forma concava e orientamento invertito',()=>{
  const xy=[[0,0],[4,0],[4,2],[2,2],[2,4],[0,4]]
  const corners=xy.map(([x,y])=>point((x-y)*Math.SQRT1_2,(x+y)*Math.SQRT1_2))
  const items=corners.map((a,i)=>makeWall(corners[(i+1)%6],a,3,.2))
  const [r]=riconosciAmbienti({items})
  near(r.floor,3.8*3.8-4)
  near(r.perimeter,15.2)
})

test('Ambienti · i piani accesi restano distinti e le categorie spente escludono le pareti',()=>{
  const s=room(),up=room()
  const piano=(id,els,z)=>({id,name:id,ids:els.map(i=>i.id),z,hidden:false})
  meta(s).storeys=[piano('base',s.items,0),piano('primo',up.items,3)]
  s.meta.activeStorey='base'
  s.items.push(...up.items)
  assert.equal(riconosciAmbienti(s).length,2)
  s.meta.tags.push({id:'cat',name:'Tag',ids:[up.items[1].id],hidden:true})
  assert.deepEqual(riconosciAmbienti(s).map(r=>r.storey),['base'])
  s.meta.tags=[]
  s.meta.storeys[1].hidden=true
  s.items[2].hidden=true
  assert.deepEqual(riconosciAmbienti(s).map(r=>r.storey),['base'])
})

test('Ambienti · stato di fatto e progetto evitano doppi conteggi nei lavori in variante',()=>{
  const s=room()
  s.items.push({...wall(2,0,2,3),phase:'demo'},{...wall(0,1,4,1),phase:'new'})
  const before=riconosciAmbienti(s,'before'),after=riconosciAmbienti(s,'after')
  assert.equal(before.length,2)
  assert.equal(after.length,2)
  near(before[0].floor,5.7)
  near(after[0].floor,3.6)
  near(after[1].floor,7.6)
})

test('Ambienti · ritaglio multiplo, altezze personalizzate e fori',()=>{
  const s=room(),w=s.items[1]
  w.coatings={'side+':{color:'#000000',band:{height:1,upper:{color:'#111111'},
    cuts:[{region:'upper',height:2,upper:{color:'#222222'}}]}}}
  w.openings.push(door())
  const [original]=riconosciAmbienti(s)
  const next=aggiornaAmbienti(s,[{key:original.key,name:'Bagno',height:2.5,work:[]}])
  const [r]=riconosciAmbienti(next)
  near(r.volume,30)
  near(r.net,14*2.5-1.68)
  near(r.rows.find(j=>j.finish==='#000000').quantity,3.2)
  near(r.rows.find(j=>j.finish==='#111111').quantity,3.2)
  near(r.rows.find(j=>j.finish==='#222222').quantity,1.92)
})

test('Ambienti · nome e costi per lavorazione sono ricalcolati dopo spostamento dei lati',()=>{
  const s=room(),[r]=riconosciAmbienti(s)
  const next=aggiornaAmbienti(s,[{key:r.key,name:'Cucina',height:null,work:[
    {key:'floor',finish:'Gres',price:35.2},{key:'ceiling',finish:'',price:0}]}])
  assert.equal(s.meta,undefined)
  const data=JSON.parse(JSON.stringify(next))
  assert.equal(check(data),'')
  for(const w of data.items.slice(1))for(const p of [w.a,w.b])if(p.x>2)p.x+=1
  data.items.reverse()
  const [after]=riconosciAmbienti(data)
  assert.equal(after.name,'Cucina')
  assert.equal(after.total,528)
  const rows=vociAmbienti(data)
  assert.equal(rows[0].room,'Cucina')
  assert.equal(rows[0].level,'Piano terra')
  assert.equal(rows[0].finish,'Gres')
  assert.equal(rows[0].amount,528)
  assert.equal(rows[1].amount,0)
  assert.equal(rows[2].amount,null)
})

test('Ambienti · convalida metadati e prezzi, senza interpretare campi estranei',()=>{
  const r={key:'base:abc.side-',name:'Living',height:null,work:[{key:'floor',finish:'Gres',price:45}]}
  assert(ambientiValidi([r]))
  for(const x of [undefined,{},[r,r],[null],[{...r,name:'\t'}],[{...r,height:21}],[{...r,work:[{...r.work[0],price:-1}]}],[{...r,html:'abc'}]]){
    assert.equal(ambientiValidi(x),false)
  }
  assert.throws(()=>aggiornaAmbienti(room(),[{...r,name:''}]),/Controlla/)
})
