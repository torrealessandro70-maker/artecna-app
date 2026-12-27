/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let storeys,activeStorey,syncStoreys,levelChange,levelSelection,makeRoom,model,clip
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({storeys,activeStorey,syncStoreys,levelChange,levelSelection}=await import(base+'livelli.js'))
  ;({makeRoom}=await import(base+'geometry.js'))
  model=await import(base+'project.js')
  clip=await import(base+'trasferisci.js')
})
const p=(x,y)=>({x,y})
const room=()=>{
  const items=makeRoom(p(0,0),p(5,4))
  items[0].id='pavimento'
  items[1].id='muro'
  items[1].openings.push({id:'porta',kind:'door',at:1,w:.9,h:2.1,sill:0})
  return {name:'Progetto',items}
}
const add=s=>levelChange(s,'add',{name:'Interrato',z:-3.2})
const ids=s=>s.items.map(i=>i.id)
const building=s=>model.visible(s,false,true)

test('Livelli · Seleziona nel piano implicito non modifica il modello e rispetta la visibilità',()=>{
  const s=room()
  s.items[2].hidden=true
  model.meta(s).tags.push({id:'finiture',name:'Finiture',ids:[s.items[3].id],hidden:true})
  const old=structuredClone(s)
  const result=levelSelection(s,'base')
  assert.equal(result.scene,s)
  assert.deepEqual(result.ids,['pavimento','muro',s.items[4].id])
  assert.deepEqual(s,old)
  assert.throws(()=>levelSelection(s,'finiture',true),/occhio/)
  assert.throws(()=>levelSelection(s,'assente'),/non trovato/)
  assert.throws(()=>levelSelection(s,'assente',true),/non trovata/)
})

test('Livelli · Seleziona attiva il piano richiesto, lascia intatti gli oggetti e non cambia piano se non si può selezionare',()=>{
  const s=add(room()),other=activeStorey(s).id
  const hidden=levelChange(s,'toggle',{id:'base'})
  const before=structuredClone(hidden)
  const {scene,ids:chosen}=levelSelection(hidden,'base')
  assert.equal(activeStorey(scene).id,'base')
  assert.equal(activeStorey(scene).hidden,false)
  assert.deepEqual(chosen,ids(hidden))
  assert.equal(model.check(scene),'')
  assert.deepEqual(hidden,before)
  assert.throws(()=>levelSelection(scene,other),/Nessun elemento/)
  assert.equal(activeStorey(scene).id,'base')
})

test('Livelli · Seleziona su più piani limita la categoria al piano attivo e Assegna conserva le appartenenze',()=>{
  const s=add(room())
  const upper=activeStorey(s).id
  const moved=levelChange(s,'move',{id:upper,ids:['pavimento']})
  const one=levelChange(moved,'category',{name:'Comune',ids:['muro','pavimento']})
  const [common]=one.meta.tags
  const two=levelChange(one,'category',{name:'Altra',ids:['porta']})
  const [,other]=two.meta.tags
  const chosen=levelSelection(two,common.id,true)
  assert.equal(chosen.scene,two)
  assert.deepEqual(chosen.ids,['pavimento'])
  assert.throws(()=>levelSelection(two,other.id,true),/piano attivo/)
  const assigned=levelChange(two,'assign',{id:other.id,ids:chosen.ids})
  assert.deepEqual(assigned.meta.tags[0],common)
  assert.deepEqual(assigned.meta.tags[1].ids,['muro','pavimento'])
  assert.deepEqual(two.meta.tags[1].ids,['muro'])
  const ground=levelSelection(assigned,'base').scene
  assert.deepEqual(levelSelection(ground,common.id,true).ids,['muro'])
  const excluded=levelChange(ground,'toggleTag',{id:other.id})
  assert.throws(()=>levelSelection(excluded,common.id,true),/piano attivo/)
})

test('Livelli · Assegna a un piano dalla selezione di categoria trasferisce gruppo e vani una volta sola',()=>{
  const s=room()
  model.group(s,['pavimento','muro'],'Ingresso')
  const tag=levelChange(s,'category',{name:'Vani',ids:['porta']})
  const initial=add(tag),dest=activeStorey(initial).id
  const ground=levelSelection(initial,'base').scene
  const chosen=levelSelection(ground,tag.meta.tags[0].id,true)
  assert.deepEqual(chosen.ids,['muro'])
  const assigned=levelChange(ground,'move',{id:dest,ids:chosen.ids})
  assert.deepEqual(new Set(storeys(assigned)[1].ids),new Set(['muro','pavimento']))
  assert.equal(storeys(assigned)[1].ids.length,2)
  assert.deepEqual(assigned.items,ground.items)
  assert.deepEqual(assigned.meta.tags,ground.meta.tags)
  assert.equal(model.check(JSON.parse(JSON.stringify(assigned))),'')
})

test('Livelli · le scene precedenti seguono il piano terra e la rimozione non lascia riferimenti orfani',()=>{
  const initial=room()
  model.meta(initial).scenes.push({id:'s',name:'Ingresso',az:0,el:.55,unit:90,center:{x:1,y:1,z:0},dx:1,dy:1,
    width:800,height:600,hidden:[],plan:false,cut:true,section:null,sun:.3})
  const next=add(initial),floor=activeStorey(next)
  assert.equal(next.meta.scenes[0].storey,'base')
  assert.equal(initial.meta.scenes[0].storey,undefined)
  next.meta.scenes[0].storey=floor.id
  assert.equal(model.check(next),'')
  const result=levelChange(next,'remove',{id:floor.id})
  assert.equal(result.meta.scenes[0].storey,'base')
  assert.equal(model.check(result),'')
  result.meta.scenes[0].storey='inesistente'
  assert.ok(model.check(result))
})

test('Livelli · il computo conta i piani accesi, anche se il disegno ne mostra uno solo',async()=>{
  const {compute}=await import('../../../public/quaderno-3d/v1/editor/computo.js')
  const start=add(room())
  const both=syncStoreys({...start,items:start.items.concat(makeRoom(p(0,0),p(3,4)))})
  const totals=s=>compute(model.visible(s,true)).stats
  assert.equal(compute(model.visible(both)).stats.floors,12)
  assert.equal(totals(both).floors,32)
  assert.equal(totals(both).doors,1)
  const one=levelChange(both,'toggle',{id:'base'})
  assert.equal(totals(one).floors,12)
  assert.equal(totals(one).doors,0)
  const tagged=levelChange(both,'category',{name:'Infissi e pareti',ids:['muro']})
  assert.equal(totals(levelChange(tagged,'toggleTag',{id:tagged.meta.tags[0].id})).doors,0)
})

test('Piani · il piano terra implicito non modifica il vecchio formato o la stanza classica',()=>{
  const s=room(),before=structuredClone(s)
  const base={id:'base',name:'Piano terra',z:0,ids:ids(s),hidden:false}
  assert.deepEqual(storeys(s),[base])
  assert.deepEqual(activeStorey(s),base)
  assert.equal(syncStoreys(s),s)
  assert.ok(model.classic(s))
  const next=add(s)
  assert.deepEqual(s,before)
  assert.deepEqual(storeys(next)[0],base)
  assert.equal(activeStorey(next).z,-3.2)
  assert.deepEqual(model.visible(next).items,[])
  assert.equal(model.classic(next),null)
  assert.equal(model.check(JSON.parse(JSON.stringify(next))),'')
  model.meta(s).tags.push({id:'vecchio',name:'Pareti',ids:['muro'],hidden:true})
  assert.equal(syncStoreys(s),s)
  assert.deepEqual(add(s).meta.tags,s.meta.tags)
  assert.equal(building(add(s)).items.length,4)
})

test('Piani · le bozze appaiono sul piano attivo e la sincronizzazione elimina i riferimenti obsoleti',()=>{
  const s=add(room()),line=model.path([p(0,0),{x:1,y:2,z:3}])
  const draft={...s,items:[...s.items,line]}
  assert.equal(model.check(draft),'')
  assert.deepEqual(model.visible(draft).items,[line])
  const revised={...draft,items:draft.items.slice(1)},before=structuredClone(revised)
  assert.ok(model.check(revised))
  const next=syncStoreys(revised)
  assert.deepEqual(revised,before)
  assert.deepEqual(storeys(next)[0].ids,ids(s).slice(1))
  assert.deepEqual(activeStorey(next).ids,[line.id])
  assert.deepEqual(syncStoreys(next),next)
  assert.equal(model.check(next),'')
  assert.deepEqual(next.items.at(-1),line)
})

test('Piani · spostare un vano trasferisce il muro e tutto il gruppo senza cambiare la quota locale',()=>{
  const s=room()
  s.items[0].z=.25
  model.group(s,['muro','pavimento'],'Ingresso')
  const levels=add(s),id=activeStorey(levels).id
  const start=levelChange(levels,'activate',{id:'base'}),before=structuredClone(start)
  const moved=levelChange(start,'move',{id,ids:new Set(['porta'])})
  assert.deepEqual(start,before)
  assert.equal(activeStorey(moved).id,'base')
  assert.deepEqual(model.visible(moved).items,s.items.slice(2))
  assert.deepEqual(moved.items,s.items)
  const active=levelChange(moved,'activate',{id})
  assert.deepEqual(model.visible(active).items,s.items.slice(0,2))
  assert.equal(activeStorey(active).ids.includes('porta'),false)
  const edited=levelChange(active,'edit',{id,z:3.5,name:'  Primo  '})
  assert.equal(activeStorey(edited).name,'Primo')
  assert.equal(activeStorey(edited).z,3.5)
  assert.deepEqual(edited.items,s.items)
  assert.equal(model.check(edited),'')
})

test('Piani · disegno, edificio e computo rispettano visibilità di piani, oggetti e categorie',()=>{
  const s=room()
  s.items[2].hidden=true
  const layers=add(s),id=activeStorey(layers).id
  const moved=levelChange(layers,'move',{id,ids:['pavimento','muro']})
  const categorized=levelChange(moved,'category',{name:'Ingressi',ids:['porta',s.items[3].id]})
  const tagged=levelChange(categorized,'toggleTag',{id:categorized.meta.tags[0].id})
  assert.deepEqual(ids(model.visible(tagged)),['pavimento'])
  assert.deepEqual(ids(building(tagged)),['pavimento',s.items[4].id])
  assert.deepEqual(ids(model.visible(tagged,true)),['pavimento',s.items[2].id,s.items[4].id])
  const off=levelChange(tagged,'toggle',{id:'base'})
  assert.deepEqual(ids(building(off)),['pavimento'])
  assert.deepEqual(ids(model.visible(off,true)),['pavimento'])
  assert.throws(()=>levelChange(off,'toggle',{id}),/piano/)
  const on=levelChange(off,'activate',{id:'base'})
  assert.equal(activeStorey(on).hidden,false)
  assert.deepEqual(ids(model.visible(on)),[s.items[4].id])
})

test('Piani · si possono eliminare solo piani vuoti, e rimane sempre un piano attivo visibile',()=>{
  const s=add(room()),id=activeStorey(s).id
  assert.throws(()=>levelChange(s,'remove',{id:'base'}),/elementi/)
  const off=levelChange(s,'toggle',{id:'base'})
  const only=levelChange(off,'remove',{id})
  assert.equal(storeys(only).length,1)
  assert.equal(activeStorey(only).id,'base')
  assert.equal(activeStorey(only).hidden,false)
  assert.throws(()=>levelChange({name:'Vuoto',items:[]},'remove',{id:'base'}),/almeno un piano/)
})

test('Categorie · assegnare e rimuovere i vani agisce sul muro e non cancella mai gli oggetti',()=>{
  const s=room(),t=levelChange(s,'category',{name:'Finizioni'})
  const id=t.meta.tags[0].id
  const first=levelChange(t,'assign',{id,ids:['porta','muro']})
  assert.deepEqual(t.meta.tags[0].ids,[])
  assert.deepEqual(first.meta.tags[0].ids,['muro'])
  const next=levelChange(first,'assign',{id,ids:['muro','pavimento']})
  assert.deepEqual(next.meta.tags[0].ids,['muro','pavimento'])
  const renamed=levelChange(next,'rename',{id,name:'Opere interne'})
  assert.equal(renamed.meta.tags[0].name,'Opere interne')
  const empty=levelChange(renamed,'unassign',{id,ids:['porta','pavimento']})
  assert.deepEqual(empty.meta.tags[0].ids,[])
  const removed=levelChange(first,'removeTag',{id})
  assert.deepEqual(removed.items,s.items)
  assert.deepEqual(removed.meta.tags,[])
  const cleared=model.cleanup({...structuredClone(next),items:[]})
  assert.deepEqual(cleared.meta.tags[0].ids,[])
  assert.deepEqual(activeStorey(cleared).ids,[])
  assert.equal(model.check(cleared),'')
})

test('Piani · copie sul piano attivo e istanze di componenti aggiornate sul loro piano originale',()=>{
  const item=model.surface(model.rectify(p(0,0),p(1,1)),.6)
  const source={},s={name:'Ripiani',items:[item]},part=model.symbol([item],'Ripiano')
  model.meta(s).parts.push(part)
  model.group(s,[item.id],'Mobile',part.id)
  const copy=clip.capture(s,s.items,source)
  const placed=syncStoreys(clip.prepare(add(s),copy,source).next)
  assert.deepEqual(activeStorey(placed).ids,[placed.items[1].id])
  model.replacePart(placed,{...part,items:[{...part.items[0],h:1.2}]})
  const updated=syncStoreys(placed)
  assert.equal(model.check(updated),'')
  assert.deepEqual(storeys(updated).map(l=>l.ids),updated.meta.groups.map(g=>g.ids))
  assert.equal(model.visible(updated).items.length,1)
  assert.deepEqual(building(updated).items.map(i=>i.h),[1.2,1.2])
})

test('Piani · il lettore rifiuta riferimenti inesistenti o doppi, gruppi divisi, quote e campi non validi',()=>{
  const s=add(room())
  model.group(s,['pavimento','muro'],'Ingresso')
  assert.equal(model.check(s),'')
  for(const change of [
    m=>{delete m.activeStorey},m=>{delete m.storeys},m=>{m.storeys=[]},m=>{m.activeStorey='assente'},
    (m,a,b)=>{b.hidden=true},(m,a,b)=>{b.id=a.id},(m,a)=>{a.id='__proto__'},
    (m,a)=>{a.name=' '},(m,a)=>{a.z=Infinity},(m,a)=>{a.z=-201},(m,a)=>{a.z='3'},
    (m,a)=>{a.hidden=1},(m,a)=>{a.altro=true},(m,a)=>{a.ids.push('porta')},
    (m,a)=>{a.ids.push('muro')},(m,a,b)=>{b.ids.push('pavimento')},
    (m,a,b)=>{b.ids.push(a.ids.shift())},(m,a)=>{a.ids.push('assente')},
    m=>{m.tags.push({id:'t',name:'Tag',ids:['porta'],hidden:false})}
  ]){
    const bad=structuredClone(s)
    change(bad.meta,...bad.meta.storeys)
    assert.ok(model.check(bad),String(change))
  }
  for(const [action,data] of [
    ['add',{name:' ',z:2}],['edit',{id:'base',z:NaN}],['activate',{id:'assente'}],
    ['move',{id:'base',ids:['assente']}],['move',{id:'base',ids:[]}],['rename',{id:'assente',name:'A'}]
  ])assert.throws(()=>levelChange(s,action,data))
})
