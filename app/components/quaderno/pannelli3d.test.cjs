/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let campioni,modelliSuperfici,creaSuperficie,check,group,transform,asMesh,meshStats,
  compattaModulo,pannelliFinitura,unisciPannelli
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({campioni,modelliSuperfici,creaSuperficie}=await import(dir+'superfici.js'))
  ;({check,group,transform}=await import(dir+'project.js'))
  ;({asMesh,meshStats}=await import(dir+'kernel.js'))
  ;({compattaModulo,pannelliFinitura,unisciPannelli}=await import(dir+'pannello-finitura.js'))
})

function scena(key){
  const scene=creaSuperficie(key)
  group(scene,scene.items.map(i=>i.id),scene.name)
  return scene
}
const ids=scene=>scene.items.map(i=>i.id)
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
// Confronto lungo gli assi del pannello. Il rilievo può non raggiungere
// gli spigoli del rettangolo nelle fughe di un rivestimento verticale.
function ingombri(s,next,angle=0){
  const ruota=({x,y,z})=>({x:x*Math.cos(angle)+y*Math.sin(angle),y:y*Math.cos(angle)-x*Math.sin(angle),z})
  const iniziali=s.items.flatMap(i=>asMesh(i).vertices).map(ruota)
  const finali=asMesh(next.items[0]).vertices.map(ruota)
  for(const k of ['x','y','z'])for(const fn of [Math.min,Math.max])
    near(fn(...iniziali.map(p=>p[k])),fn(...finali.map(p=>p[k])))
}

test('Moduli di libreria · superficie unica con identità e ingombro originali a ogni formato',()=>{
  for(const m of modelliSuperfici)for(const k of [2,3,4]){
    const p=Object.fromEntries(m.fields.map(f=>[f[0],f[k]]))
    const sample=creaSuperficie(m.key,p)
    const saved=structuredClone(sample)
    const next=compattaModulo(sample)
    assert.deepEqual(sample,saved)
    assert.equal(check(next),'',m.key)
    assert.equal(next.items.length,1,m.key)
    const piece=next.items[0]
    assert.equal(piece.material,m.key.replaceAll('-','_'))
    assert.equal(piece.color,campioni.get(m.key).color)
    assert.equal(piece.label,m.name)
    assert.equal(piece.id,sample.items[0].id)
    ingombri(sample,next)
    near(meshStats(piece).volume,p.w*p.d*p.h)
  }
})

test('Moduli posati · ogni disegno di posa si riconosce dopo rotazione, scala e traslazione',()=>{
  for(const m of modelliSuperfici){
    const original=scena(m.key)
    const g=original.meta.groups[0]
    g.angle=-1.24;g.scale=1.3
    transform(original.items,{x:2.31,y:-5.32,z:1.55,angle:g.angle,scale:g.scale})
    const saved=structuredClone(original)
    const picked=pannelliFinitura(original,ids(original).reverse())
    assert.deepEqual(picked,[{key:m.key.replaceAll('-','_'),id:g.ids[0],ids:g.ids,color:campioni.get(m.key).color}],m.key)
    assert.deepEqual(saved,original)
    const next=JSON.parse(JSON.stringify(original))
    unisciPannelli(next,picked)
    assert.equal(next.items.length,1,m.key)
    assert.equal(next.meta.groups[0].id,g.id)
    assert.equal(check(next),'',m.key)
    ingombri(original,next,g.angle)
    assert.deepEqual(pannelliFinitura(next,ids(next)),[])
  }
})

test('Moduli · selezione multipla, colore, fase, trasparenza, piani e categorie',()=>{
  const s=scena('pv-zellige')
  const second=creaSuperficie('pv-travertino',{h:.12})
  s.items.push(...second.items)
  group(s,ids(second),second.name)
  const chosen=ids(s)
  for(const i of s.items){
    i.phase='demo';i.color='#741140'
    i.display={mode:'transparent',opacity:40}
  }
  s.meta.tags=[{name:'Finiture',id:'t',hidden:false,ids:chosen}]
  s.meta.storeys=[{name:'Piano',id:'p',z:1.5,hidden:false,ids:chosen}]
  s.meta.activeStorey='p'
  const extra=creaSuperficie('pv-carrara')
  s.items.push(...extra.items)
  group(s,ids(extra),extra.name)
  const panels=pannelliFinitura(s,chosen)
  assert.equal(panels.length,2)
  assert(panels.every(p=>p.color==='#741140'))
  unisciPannelli(s,panels)
  assert.equal(check(s),'')
  assert.deepEqual(s.items.slice(2),extra.items)
  for(const i of s.items.slice(0,2)){
    assert.equal(i.color,'#741140')
    assert.equal(i.phase,'demo')
    assert.deepEqual(i.display,{mode:'transparent',opacity:40})
  }
  const remaining=panels.map(p=>p.id)
  for(const l of [...s.meta.tags,...s.meta.storeys])assert.deepEqual(l.ids,remaining)
})

test('Moduli · gruppi parziali, modificati, misti o collegati non si accorpano',()=>{
  const orig=scena('pv-mosaico')
  assert.deepEqual(pannelliFinitura(orig,ids(orig).slice(1)),[])
  const selected=pannelliFinitura(orig,ids(orig))
  for(const change of [
    i=>{i.phase='new'},i=>{i.color='#023456'},i=>{i.material='marmo'},
    i=>{i.vertices[3].x+=.001},i=>{i.faces[3].reverse()},i=>{i.label='Altro'},
    i=>{i.hidden=true},i=>{i.display={mode:'mono',opacity:100}},
    (_,s)=>{s.meta.groups[0].component='modificabile'},
    (_,s)=>{s.meta.tags.push({id:'m',name:'M',hidden:false,ids:[s.items[1].id]})},
    (_,s)=>{s.items.pop();s.meta.groups[0].ids.pop()}
  ]){
    const s=structuredClone(orig)
    change(s.items[1],s)
    const saved=structuredClone(s)
    assert.deepEqual(pannelliFinitura(s,ids(s)),[])
    unisciPannelli(s,selected)
    assert.deepEqual(s,saved)
  }
})

test('Moduli · la finitura già stesa su tutte le tessere rimane quella di partenza',()=>{
  const s=scena('pv-cotto')
  for(const i of s.items){i.material='pv_carrara';i.color='#efe9dd'}
  const panels=pannelliFinitura(s,ids(s))
  assert.equal(panels.length,1)
  assert.equal(panels[0].key,'pv_carrara')
  unisciPannelli(s,panels)
  assert.equal(s.items.length,1)
  assert.equal(s.items[0].material,'pv_carrara')
  assert.equal(s.items[0].color,'#efe9dd')
  assert.equal(check(s),'')
})
