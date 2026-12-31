/* eslint-disable @typescript-eslint/no-require-imports -- File binari di prova costruiti in memoria. */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
const {parseSkp,createVff}=require('openskp')
let create,leggiSKP,esportaSKP,check,transform,visible,meta,group,originale,latoSKP
before(async()=>{
  const base='../../../public/quaderno-3d/v1/'
  ;({create}=await import(base+'vendor/lettori/skp.js'))
  ;({leggiSKP}=await import(base+'editor/leggi-skp.js'))
  ;({esportaSKP}=await import(base+'editor/esporta-skp.js'))
  ;({check,transform,visible,meta,group}=await import(base+'editor/project.js'))
  ;({originale,latoSKP}=await import(base+'editor/dati-skp.js'))
})
const leggi=bytes=>leggiSKP(bytes,'Progetto.skp').scene
const scrivi=scene=>esportaSKP(scene,create).arrayBuffer()
const rettangolo=x=>[[x,0,0],[x+5,0,0],[x+5,0,10],[x,0,10]]
const membro=(s,t)=>s.items.filter(i=>t.ids.includes(i.id))
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGNgNTrx//80kf8AEh8Ep1gzH1AAAAAASUVORK5CYII=','base64')
const firme=s=>s.meta.tags.map(t=>[t.name,t.hidden,t.ids.length])
const stampa=s=>s.meta.groups.map(g=>[g.name,g.ids.length])
const daJSON=s=>JSON.parse(JSON.stringify(s))

for(const tipo of ['classico','moderno']){
  test('SKP '+tipo+' · livelli nascosti e vuoti, colori uguali, materiali distinti e gruppi annidati',async()=>{
    const m=tipo==='classico'?create():createVff()
    const a=m.addMaterial('Gesso',[172,147,120]),b=m.addMaterial('Legno',[172,147,120],.55)
    const t=m.addLayer('Edificio'),h=m.addLayer('Tetto',{hidden:true})
    m.addLayer('Da completare')
    const figlio=m.addComponentDefinition('Vano',g=>{
      g.addFace(rettangolo(0),{material:a,backMaterial:b})
      g.addFace(rettangolo(6),{material:b,backMaterial:a,layer:h})
    },{isGroup:true})
    m.addGroup(g=>g.addGroupInstance(figlio,{name:'Finestre'}),{name:'Casa',layer:t})
    const s=daJSON(leggi(m.toBytes()))
    assert.equal(check(s),'')
    assert.deepEqual(stampa(s),[['Finestre',2]])
    assert.deepEqual(firme(s),[['Edificio',false,2],['Tetto',true,1],['Da completare',false,0]])
    assert.equal(visible(s).items.length,1)
    s.meta.tags[1].hidden=false
    s.meta.tags[0].name='Fabbricato'
    s.meta.groups[0].name='Serramenti'
    assert.equal(visible(s).items.length,2)
    transform(membro(s,s.meta.groups[0]),{x:1.24})
    const original=daJSON(s)
    const raw=await scrivi(s)
    assert.deepEqual(s,original)
    const r=parseSkp(raw),parent=r.root.instances[0],child=r.definitions.get(parent.refIdx).instances[0]
    assert.equal(r.unreadRootEntities,0)
    assert.equal(parent.name,'Casa')
    assert.equal(child.name,'Serramenti')
    assert.equal(child.isGroup,true)
    assert.ok(Math.abs(r.materials.find(t=>t.name==='Legno').transparency-.55)<1e-6)
    const copy=leggi(raw)
    assert.deepEqual(stampa(copy),stampa(s))
    assert.deepEqual(firme(copy),firme(s))
    const lati=copy.items.map(i=>{
      const c=copy.meta.skp,a=originale(i,c)
      return [latoSKP(c,a,0).name,latoSKP(c,a,0,true).name]
    })
    assert.deepEqual(lati,[['Gesso','Legno'],['Legno','Gesso']])
    assert.ok(Math.abs(copy.items[0].points[0].x-1.24)<1e-8)
  })
}

test('SKP · texture, opacità, fronte e retro persistono. Una nuova pittura interessa solo la faccia scelta',async()=>{
  const m=create()
  const t=m.addTextureMaterialBytes('Tessuto',png,{width:5,height:7,opacity:.6,skpColor:[30,50,100]})
  const b=m.addMaterial('Calce',[5,33,90])
  m.addGroup(g=>{
    g.addFace(rettangolo(0),{material:t,backMaterial:b})
    g.addFace(rettangolo(7),{material:b,backMaterial:t})
  },{name:'Tramezzi'})
  const s=leggi(m.toBytes())
  const one=await scrivi(daJSON(s)),r=parseSkp(one)
  assert.equal(r.root.instances.length,1)
  const mat=r.materials.find(i=>i.name==='Tessuto')
  assert.deepEqual(Buffer.from(mat.texture.data),png)
  assert.deepEqual([mat.texture.width,mat.texture.height],[5,7])
  assert.deepEqual(mat.color,{r:30,g:50,b:100,a:255})
  assert.ok(Math.abs(mat.transparency-.6)<1e-6)
  const next=leggi(one)
  next.items[0].color='#12dcff'
  const copy=leggi(await scrivi(next)),c=copy.meta.skp
  assert.equal(copy.items[0].color,'#12dcff')
  assert.equal(latoSKP(c,copy.items[1].skp,0,true).name,'Tessuto')
})

test('SKP · più categorie dello stesso oggetto e finitura Quaderno modificabile',async()=>{
  const s={name:'Finiture',items:[0,1].map(j=>({id:'i'+j,kind:'face',color:'#bc715b',
    points:rettangolo(j*6).map(([x,y,z])=>({x,y,z})),material:'mattone',
    finish:{width:.6,height:.4,joint:.003,grout:'#919191',angle:30,layout:'half'}}))}
  const ids=s.items.map(i=>i.id)
  group(s,ids,'Recinzione')
  meta(s).tags.push({id:'a',name:'Esterno',ids,hidden:false},{id:'b',name:'Confine',ids:[ids[0]],hidden:false})
  assert.equal(check(s),'')
  const r=leggi(await scrivi(s))
  assert.deepEqual(firme(r),firme(s))
  assert.deepEqual(stampa(r),stampa(s))
  assert.equal(r.items[0].material,'mattone')
  assert.deepEqual(r.items[0].finish,s.items[0].finish)
  assert.equal(r.meta.skp.materials.length,1)
})

test('SKP · catalogo JSON con percorsi circolari, texture esterne o indici falsi bloccato',()=>{
  const m=create()
  m.addGroup(g=>g.addFace(rettangolo(0)),{name:'Test'})
  const s=leggi(m.toBytes())
  assert.equal(check(s),'')
  for(const manomissione of [
    c=>{c.meta.skp.nodes[0].parent=0},
    c=>{c.items[0].skp.sides[0][0]=42},
    c=>{c.meta.skp.materials.push({name:'Test',color:'#112233',opacity:1,texture:{filename:'x',width:1,height:1,type:0,colorized:false,data:'https://example.org/a.png'}})}
  ]){
    const c=daJSON(s)
    manomissione(c)
    assert.match(check(c),/SketchUp/)
  }
})

test('SKP · il colore cambiato su una linea non tinge la faccia senza materiale dello stesso gruppo',async()=>{
  const m=create()
  m.addGroup(g=>{
    g.addFace(rettangolo(0))
    g.addPolyline([[20,0,0],[20,5,0]])
  },{name:'Dettaglio'})
  const s=leggi(m.toBytes())
  s.items.find(i=>i.kind==='path').color='#12dcff'
  s.meta.skp.baseColor='#ffffff'
  for(let n=0;n<2;n++){
    const r=leggi(await scrivi(s))
    assert.equal(r.items.find(i=>i.kind==='path').color,'#12dcff')
    assert.equal(r.items.find(i=>i.kind==='face').color,'#ffffff')
    assert.equal(r.meta.skp.materials.length,1)
    assert.deepEqual(stampa(r),[['Dettaglio',2]])
    Object.assign(s,r)
  }
})
