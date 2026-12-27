/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let makeWall,check,geometry,transform,fresh,properties,compute,camera
before(async()=>{
 const dir='../../../public/quaderno-3d/v1/editor/'
 ;({makeWall}=await import(dir+'geometry.js'))
 ;({check,transform,fresh}=await import(dir+'project.js'))
 ;({geometry}=await import(dir+'render.js'))
 ;({camera}=await import(dir+'view.js'))
 globalThis.window={addEventListener(){}}
 try{({properties}=await import(dir+'panel.js'))}finally{delete globalThis.window}
 ;({compute}=await import(dir+'computo.js'))
})
function makeScene(){
 const wall=makeWall({x:0,y:0},{x:5,y:0},2.8,.22)
 wall.openings.push({id:'porta',kind:'door',w:1.05,h:2.1,at:1.5,sill:0,hinge:'end',swing:-1})
 return {name:'Ambiente',items:[wall]}
}
test('Anta · i file precedenti si aprono con la porta piena, i vetri si scelgono anche prima della posa',()=>{
 const scene=makeScene(),door=scene.items[0].openings[0]
 assert.equal(check(scene),'')
 const ui=properties(door,{},scene,'select')
 assert.match(ui,/value="solid" selected>Piena/)
 assert.match(ui,/value="clear">Vetro trasparente/)
 assert.match(ui,/value="frosted">Vetro satinato/)
 assert.match(properties(null,{door:{...door,glazing:'clear'}},scene,'door'),/value="clear" selected/)
 assert.doesNotMatch(properties({...door,kind:'window'}, {},scene,'select'),/data-prop="glazing"/)
 assert(!Object.hasOwn(door,'glazing'))
})
test('Anta · il materiale resta sulla porta copiata e ruotata, senza cambiare il foro o il computo',()=>{
 const scene=makeScene(),door=scene.items[0].openings[0]
 const stats=compute(scene).stats
 for(const glazing of ['clear','frosted']){
   door.glazing=glazing
   door.display={mode:'transparent',opacity:60}
   const restored=JSON.parse(JSON.stringify(scene))
   assert.equal(check(restored),'')
   assert.deepEqual(compute(restored).stats,stats)
   const copied={name:'Copia',items:transform(fresh(restored.items),{angle:Math.PI/2})}
   assert.equal(check(copied),'')
   const stored=copied.items[0].openings[0]
   assert.notEqual(stored.id,door.id)
   assert.deepEqual(stored,{...door,id:stored.id})
   const [arc]=geometry({plan:true,az:0,el:Math.PI/2},copied,{}).symbols
   assert.equal(arc.o.glazing,glazing)
   assert.deepEqual(arc.base,arc.pt(arc.j,0))
   assert.equal(arc.s,-1)
   const cam=camera(960,720,{plan:false,az:.5,el:.55,center:{x:2,y:0,z:1},dx:0,dy:0,unit:90})
   const faces=geometry(cam,copied,{}).faces
   assert.ok(faces.some(f=>f.detail?.o?.glazing===glazing))
 }
})
test('Anta · non accetta valori estranei o il campo sulle finestre',()=>{
 const scene=makeScene(),door=scene.items[0].openings[0]
 for(const value of [undefined,null,0,'opaque','solid','',true,'CLEAR',['clear'],{}]){
   door.glazing=value
   assert.notEqual(check(scene),'')
 }
 delete door.glazing
 delete door.hinge
 delete door.swing
 door.kind='window'
 assert.equal(check(scene),'')
 door.glazing='clear'
 assert.notEqual(check(scene),'')
})
