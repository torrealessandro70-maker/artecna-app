/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con node:test. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let makeRoom,validate,check,classic,fresh,canStyle,withDisplay,canTransparency,transparencyItems,
  withTransparency,group,meta,symbol,compute,capture,prepare,translated
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({makeRoom,validate}=await import(base+'geometry.js'))
  ;({check,classic,fresh,canStyle,withDisplay,canTransparency,transparencyItems,
    withTransparency,group,meta,symbol}=await import(base+'project.js'))
  ;({compute}=await import(base+'computo.js'))
  ;({capture,prepare,translated}=await import(base+'trasferisci.js'))
})
const display=opacity=>({mode:'transparent',opacity})
const style=(s,percent,...ids)=>withTransparency(s,new Set(ids),percent)
function room(){
  const items=makeRoom({x:0,y:0},{x:5,y:4},2.8,.2)
  items[0].id='pavimento'
  items[1].id='muro'
  items[1].openings.push(
    {id:'porta',kind:'door',at:1,w:.9,h:2.1,sill:0},
    {id:'finestra',kind:'window',at:3.4,w:1.5,h:1.3,sill:.95})
  return {name:'Stanza con due vani',items}
}

test('Trasparenza · muri, pavimenti e singoli vani sono indipendenti e condividono i dati invariati',()=>{
  const s=room(),before=structuredClone(s)
  assert.equal(validate(s),'')
  assert.equal(check(s),'')
  const [floor,wall]=s.items,[door,win]=wall.openings
  assert.deepEqual(transparencyItems(s),[floor,wall,door,win,...s.items.slice(2)])
  const first=style(s,30,'porta')
  assert.equal(first.items[0],floor)
  const w=first.items[1]
  assert.notEqual(w,wall)
  assert.equal(w.a,wall.a)
  assert.equal(w.display,undefined)
  assert.notEqual(w.openings,wall.openings)
  assert.deepEqual(w.openings[0].display,display(70))
  assert.equal(w.openings[1],win)
  const second=style(first,65,'muro','pavimento')
  assert.equal(second.items[1].openings,w.openings)
  assert.deepEqual(second.items[1].display,display(35))
  assert.deepEqual(second.items[0].display,display(35))
  const third=style(second,100,'finestra')
  assert.deepEqual(third.items[1].openings[1].display,display(0))
  assert.equal(third.items[1].openings[0],w.openings[0])
  assert.equal(style(third,100,'finestra'),third)
  assert.equal(style(third,55,'assente'),third)
  assert.deepEqual(s,before)
  assert.deepEqual(style(third,0,'porta','finestra','pavimento','muro'),before)
})

test('Trasparenza · persistenza, stanza classica e computo invariati con tutte le superfici trasparenti',()=>{
  const s=room(),expected=classic(s)
  assert(expected);assert.equal(expected.aperture.length,2)
  const ids=transparencyItems(s).map(i=>i.id)
  const updated=style(s,100,...ids)
  const restored=JSON.parse(JSON.stringify(updated))
  assert.equal(check(restored),'')
  assert.deepEqual(classic(restored),expected)
  assert.deepEqual(compute(restored),compute(s))
  assert.deepEqual(updated,restored)
  assert.deepEqual(style(restored,0,...ids),s)
  assert.notEqual(validate(restored),'')
  assert.notEqual(validate(style(s,55,'porta')),'')
})

test('Trasparenza · gli stili completi restano riservati a solidi, mesh e facce',()=>{
  const s=room(),line={id:'linea',kind:'path',color:'#abcdef',points:[{x:0,y:0},{x:1,y:0}]}
  const solid={...s.items[0],id:'solido',kind:'solid'}
  s.items.push(line,solid)
  for(const i of [s.items[0],s.items[1],...s.items[1].openings]){
    assert(canTransparency(i));assert(!canStyle(i))
  }
  for(const kind of ['solid','mesh','face']){
    assert(canTransparency({kind}));assert(canStyle({kind}))
  }
  assert(!canTransparency(line));assert(!canTransparency(null))
  assert(!transparencyItems(s).includes(line))
  const ids=new Set(['pavimento','muro','porta','finestra','linea','solido'])
  const styled=withDisplay(s,ids,'xray',25)
  assert.equal(check(styled),'')
  assert.equal(styled.items[0],s.items[0]);assert.equal(styled.items[1],s.items[1])
  assert.deepEqual(styled.items.at(-1).display,{mode:'xray',opacity:25})
  const changed=withTransparency(styled,ids,37)
  assert.equal(check(changed),'')
  assert.equal(changed.items.at(-2),line)
  assert.deepEqual(changed.items.at(-1).display,display(63))
  assert.deepEqual(withTransparency(changed,ids,0),s)
  assert.notEqual(check({...s,items:[{...line,display:display(100)}]}),'')
})

test('Trasparenza · rifiuta percentuali, modalità e campi non supportati senza indebolire i controlli sui vani',()=>{
  const s=room()
  for(const p of [-1,101,.5,Infinity,NaN,null,'30'])assert.throws(()=>style(s,p,'porta'))
  for(const d of [null,{},[],{mode:'materials',opacity:100},{mode:'xray',opacity:45},
    {mode:['transparent'],opacity:90},{...display(25),extra:true},display(-1),display(101),display(1.2),display('50')]){
    for(const id of ['pavimento','muro','porta','finestra']){
      const bad=room()
      transparencyItems(bad).find(i=>i.id===id).display=d
      assert.notEqual(check(bad),'')
    }
  }
  for(const change of [{hidden:true},{material:'marmo'},{at:-1},{w:10},{id:'finestra'},{sill:1},{kind:'solid'}]){
    const bad=style(room(),50,'porta')
    Object.assign(bad.items[1].openings[0],change)
    assert.notEqual(check(bad),'')
  }
})

test('Trasparenza · gruppo, componente e copia assegnano nuovi id senza condividere gli stili dei vani',()=>{
  const s=style(style(room(),42,'muro','porta'),75,'finestra','pavimento')
  const selected=s.items.slice(0,2),part=symbol(selected,'Parete con aperture')
  meta(s).parts.push(part)
  group(s,selected.map(i=>i.id),part.name,part.id)
  assert.equal(check(s),'')
  const shifted=translated(prepare(s,capture(s,selected,'origine'),'origine'),{x:8,y:4})
  assert.equal(check(shifted),'')
  assert.equal(shifted.meta.groups.length,2)
  assert.equal(shifted.meta.groups[1].component,part.id)
  const wall=selected[1]
  for(const copy of [part.items[1],fresh(selected)[1],shifted.items.at(-1)]){
    assert.notEqual(copy.id,wall.id)
    assert.deepEqual(copy.display,wall.display)
    for(const [j,o] of copy.openings.entries()){
      assert.notEqual(o.id,wall.openings[j].id)
      assert.notEqual(o.display,wall.openings[j].display)
      assert.deepEqual(o.display,wall.openings[j].display)
    }
  }
  const changed=style(shifted,0,shifted.items.at(-1).openings[0].id)
  assert.equal(changed.meta,shifted.meta)
  assert.deepEqual(changed.items[1].openings[0].display,display(58))
  assert.equal(changed.items.at(-1).openings[0].display,undefined)
  part.items[1].openings[0].display.mode='wire'
  assert.notEqual(check(s),'')
})
