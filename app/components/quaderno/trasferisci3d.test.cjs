/* eslint-disable @typescript-eslint/no-require-imports -- Test locali con node:test. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let model,geometry,clip
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  model=await import(base+'project.js')
  geometry=await import(base+'geometry.js')
  clip=await import(base+'trasferisci.js')
})
const p=(x,y,z=0)=>({x,y,z})
const scene=(...items)=>({name:'Disegno',items})
const box=()=>model.surface(model.rectify(p(0,0),p(1,1)),2)

test('Copia e incolla · la presa della copia coincide col vertice in quota, anche dopo più anteprime',()=>{
  const line=model.path([p(0,0),p(0,0,2)])
  const s=scene(box(),line),source={}
  const ids=s.items.map(i=>i.id)
  model.group(s,ids,'Modulo')
  model.meta(s).tags.push({id:'tag1',name:'Piano',ids,hidden:false})
  const original=JSON.stringify(s)
  const c=clip.capture(s,s.items,source,p(1,1,2))
  const preview=clip.prepare(s,c,source)
  clip.translated(preview,{x:10,y:15,z:-2})
  const result=clip.translated(preview,clip.deltaTo(c.origin,p(4,3,5),false,false))
  assert.equal(model.check(result),'')
  assert.equal(JSON.stringify(s),original)
  assert.equal(result.items[2].z,3)
  assert.deepEqual(result.items[3].points,[p(3,2,3),p(3,2,5)])
  assert.deepEqual(result.meta.groups[1].ids,preview.ids)
  assert.deepEqual(result.meta.tags[0].ids,[...ids,...preview.ids])
  assert.equal(new Set([...ids,...preview.ids]).size,4)
  assert.notDeepEqual(clip.prepare(s,c,source).ids,preview.ids)
})

test('Copia e incolla · duplicazione dei vani, appunti indipendenti e nessun vincolo estraneo su un altro disegno',()=>{
  const w=geometry.makeWall({x:0,y:0},{x:4,y:0})
  w.openings.push({id:'a',kind:'door',w:.8,h:2.1,sill:0,at:1})
  const s=scene(w),source={}
  const part=model.symbol(s.items,'Ingresso')
  model.meta(s).parts.push(part)
  model.group(s,[w.id],'Ingresso',part.id)
  const data=clip.capture(s,s.items,source)
  const old=clip.prepare(s,data,source)
  assert.equal(old.next.meta.groups[1].component,part.id)
  w.t=.3
  const to=clip.prepare(scene(),data,{})
  const final=clip.translated(to,clip.deltaTo(p(0,0),p(5,3,8),false,true))
  assert.equal(model.check(final),'')
  assert.notEqual(final.items[0].openings[0].id,'a')
  assert.notEqual(final.items[0].t,w.t)
  assert.deepEqual(final.items[0].a,{x:5,y:3})
  assert.equal(final.meta.groups[0].component,null)
})

test('Sposta · in pianta conserva la quota e in 3D segue il bersaglio',()=>{
  assert.deepEqual(clip.deltaTo(p(2,1,3),p(1,4,8),true,false),p(-1,3,0))
  assert.deepEqual(clip.deltaTo(p(2,1,3),p(1,4,8),false,false),p(-1,3,5))
})
