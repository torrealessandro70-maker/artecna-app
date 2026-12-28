/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let porte,portaNelMuro,tipoPorta,sezioniInfisso,catalogo,creaOggetto,makeWall,check,group,transform,compute
let preparaMondo,geometry,camera,modelliSuperfici,campioni,finestre,finestraNelMuro,finishes
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({porte,portaNelMuro,tipoPorta,sezioniInfisso}=await import(base+'porte.js'))
  ;({finestre,finestraNelMuro}=await import(base+'finestre.js'))
  ;({catalogo,creaOggetto}=await import(base+'catalogo.js'))
  ;({makeWall}=await import(base+'geometry.js'))
  ;({check,group,transform,finishes}=await import(base+'project.js'))
  ;({compute}=await import(base+'computo.js'))
  ;({geometry}=await import(base+'render.js'))
  ;({camera}=await import(base+'view.js'))
  ;({preparaMondo}=await import(base+'visore-mondo.js'))
  ;({modelliSuperfici,campioni}=await import(base+'superfici.js'))
})
const model=(o,extra={})=>{
  const w=makeWall({x:0,y:0},{x:8,y:0},7,.25)
  w.openings.push({id:'infisso',at:4,kind:o.doorType?'door':'window',...o,...extra})
  return {name:'Infissi',items:[w]}
}
const cam=plan=>camera(1200,900,{az:.26,el:.55,plan,unit:110,dx:0,dy:0,center:{x:4,y:0,z:1.5}})
test('Infissi · posa nel muro, inversione, finitura, quantità e riapertura di ogni modello',()=>{
  assert.equal(porte.size,19)
  for(const entry of [...porte.values(),...finestre.values()]){
    const door=porte.has(entry.key)
    assert.ok(catalogo.some(m=>m.key===entry.key))
    const o=(door?portaNelMuro:finestraNelMuro)(entry.key,entry)
    for(const swing of [-1,1])for(const end of [false,true]){
      if(end&&entry.key==='ed-finestra-vasistas')continue
      const s=model(o,{frameFinish:'rovere',frameColor:'#8e4e33',swing,...(end?{hinge:'end'}:{})})
      assert.equal(check(JSON.parse(JSON.stringify(s))),'',entry.key)
      const computed=compute(s)
      assert.equal(computed.stats[door?'doors':'windows'],1)
      assert.equal(computed.stats.net,56-entry.w*entry.h)
      const plan=geometry(cam(true),s,{})
      assert.equal(plan.symbols.length,1)
      if(entry.key.includes('scorrevole')||entry.style==='garage')assert.equal(plan.symbols[0].track,'slide')
      if(entry.style==='lift')assert.equal(plan.symbols[0].track,'lift')
      if(entry.key==='ed-portone-doppio')assert.ok(plan.symbols[0].second)
      assert.ok(geometry(cam(false),s,{}).faces.some(f=>f.id==='infisso'),entry.key)
      assert.ok(preparaMondo(s,{}).triangles.length>10)
    }
  }
})
test('Infissi · vetro e anta piena cambiano sia la posa libera sia il vano',()=>{
  for(const key of ['ed-porta-liscia','ed-casa-binario','ed-garage-lato','ed-sezionale']){
    for(const glazing of ['solid','clear','frosted']){
      const free=creaOggetto(key,{glazing})
      assert.equal(check(free),'')
      assert.equal(free.items.some(i=>i.material==='vetro'),glazing!=='solid')
      const o=portaNelMuro(key,porte.get(key))
      if(glazing==='solid')delete o.glazing
      else o.glazing=glazing
      const s=model(o)
      let panes=0
      sezioniInfisso(s.items[0].openings[0],10,()=>{},()=>panes++)
      assert.equal(panes>0,glazing!=='solid')
      assert.equal(preparaMondo(s,{}).triangles.some(t=>t.mat.kind==='vetro'),glazing!=='solid')
    }
  }
})
test('Infissi · rifiuta profili e tinte non validi, passa da sezionale a porta standard',()=>{
  const s=model(portaNelMuro('ed-sezionale',{w:3,h:2.5,d:.18,n:7}))
  const o=s.items[0].openings[0]
  assert.equal(check(s),'')
  for(const patch of [{doorType:'ed-ignota'},{panels:3.5},{frameColor:'bad'},{frameFinish:'incognito'},{depth:Infinity}]){
    const bad=structuredClone(s)
    Object.assign(bad.items[0].openings[0],patch)
    assert.ok(check(bad))
  }
  transform(s.items,{scale:.7})
  assert.equal(o.depth,.18*.7)
  tipoPorta(o,'')
  assert.equal(check(s),'')
  for(const k of ['panels','doorType','depth','glazing'])assert.equal(k in o,false)
})
test('Finiture · ogni campione è applicabile e si computa una sola volta in metri quadrati anche se ruotato',()=>{
  assert.equal(modelliSuperfici.length,38)
  for(const m of modelliSuperfici){
    const obj=creaOggetto(m.key)
    const s={name:obj.name,items:obj.items}
    group(s,s.items.map(i=>i.id),obj.name)
    transform(s.items,{angle:.7,scale:1.2})
    const data=compute(s)
    const {w,d,h}=Object.fromEntries(m.fields.map(([k,,v])=>[k,v]))
    assert.equal(data.rows.length,1)
    assert.equal(data.rows[0].unit,'m²')
    assert.ok(Math.abs(data.rows[0].quantity-w*(m.cat==='Rivestimenti'?h:d)*1.44)<.000051,m.key)
    const wall=makeWall({x:0,y:0},{x:2,y:0})
    wall.material=m.key.replaceAll('-','_')
    wall.color=campioni.get(m.key).color
    assert.equal(finishes[wall.material][0],m.name)
    const scene={name:m.name,items:[wall]}
    assert.equal(check(scene),'')
    assert.ok(preparaMondo(scene,{}).triangles.some(t=>t.mat.sample?.name===m.name))
    assert.ok(compute(scene).rows.some(row=>row.description.includes(m.name)))
  }
})
