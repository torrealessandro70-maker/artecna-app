/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let pianoMisura,posizioneMisura,camera,meta,visible,check,levelChange
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({pianoMisura,posizioneMisura}=await import(base+'posizione-misura.js'))
  ;({camera}=await import(base+'view.js'))
  ;({meta,visible,check}=await import(base+'project.js'))
  ;({levelChange}=await import(base+'livelli.js'))
})
const point=(x,y,z)=>({x,y,z})
const view=(plan,az,el)=>camera(1280,720,{plan,az,el,center:point(1,2,2),unit:67,dx:29,dy:-43})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)

test('Posa misura · il punto sulla faccia conserva la sua quota anche dopo una rotazione',()=>{
  const a=point(0,0,1),b=point(4,0,1)
  for(const d of [point(0,3,1),point(0,0,4),point(0,3,4)]){
    const c=point(4,d.y,d.z)
    const plane=pianoMisura([a,b,c,d])
    const target=point(2,d.y/2,(d.z+1)/2)
    for(const cam of [view(false,.45,.65),view(false,2.1,.2),...(d.y?[view(true,0,0)]:[])]){
      const p=cam.project(target.x,target.y,target.z)
      const location=posizioneMisura(cam,p,plane)
      for(const k of ['x','y','z'])near(location[k],target[k])
    }
  }
})

test('Posa misura · spostamento del testo e faccia di taglio rispettano il punto scelto sullo schermo',()=>{
  const a=point(1,2,0),b=point(4,2,0),c=point(4,2,2),d=point(1,2,2)
  const plane=pianoMisura([a,b,c,d])
  for(const cam of [view(true,0,0),view(false,Math.PI/2,.22),view(false,-.5,.4)]){
    for(const orig of [plane,null]){
      const at=posizioneMisura(cam,{x:92,y:435},orig,b)
      const p=cam.project(at.x,at.y,at.z)
      near(p.x,92);near(p.y,435)
    }
  }
})

test('Testo muro · area netta, vuoto per pieno e perimetro rimangono sul piano di posa',()=>{
  const s={name:'Piani',items:[]}
  const note={id:'n',type:'surface',points:[point(1,1,1)],area:13.2,grossArea:15,perimeter:16}
  meta(s).marks.push(note)
  assert.equal(check(s),'')
  for(const grossArea of [13,13.2,'15',NaN,Infinity,null]){
    assert.notEqual(check({...s,meta:{...s.meta,marks:[{...note,grossArea}]}}),'')
  }
  const first=levelChange(s,'add',{name:'Piano primo',z:3})
  assert.equal(visible(first).meta.marks.length,0)
  assert.deepEqual(s.meta.marks,[note])
  const base=levelChange(first,'activate',{id:'base'})
  assert.deepEqual(visible(base).meta.marks,[{...note,storey:'base'}])
  const restored=levelChange(first,'remove',{id:'base'})
  assert.deepEqual(visible(restored).meta.marks,[{...note,storey:first.meta.activeStorey}])
  assert.equal(check(restored),'')
  assert.equal(visible(first).meta.marks.length,0)
})
