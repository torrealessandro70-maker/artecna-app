/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let rilevaMuri,creaMuriLetti,tracceNuove,riconosciAmbienti,meta
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({rilevaMuri,creaMuriLetti,tracceNuove}=await import(base+'riconosci-pianta-tracce.js'))
  ;({riconosciAmbienti}=await import(base+'ambienti.js'))
  ;({meta}=await import(base+'project.js'))
})
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const model=()=>({name:'Test',items:[]})
function page(){
  const width=500,height=400
  const base={source:{width,height},a:{x:50,y:50},b:{x:450,y:50},metres:4,x:-1,y:2}
  const pixels={width,height,data:new Uint8ClampedArray(width*height*4).fill(255)}
  function rect(x,y,w,h,tone=0){
    for(let i=y;i<y+h;i++)for(let j=x;j<x+w;j++){
      const n=(i*width+j)*4
      pixels.data.fill(tone,n,n+3)
    }
  }
  function ring(t,w){
    rect(50+t,50+t,400-2*t,w)
    rect(50+t,50+t,w,300-2*t)
    rect(450-t-w,50+t,w,300-2*t)
    rect(50+t,350-t-w,400-2*t,w)
  }
  const detect=opts=>rilevaMuri(pixels,base,opts)
  return {pixels,base,rect,ring,detect}
}

test('Pianta · impronte piene, scala calibrata e raccordi coerenti con il riconoscimento ambienti',()=>{
  const {ring,detect}=page()
  ring(0,15)
  const traces=detect()
  assert.equal(traces.length,4)
  assert(traces.every(t=>t.kind==='pieno'&&t.t===.15))
  near(traces[0].a.x,-.925);near(traces[0].a.y,2.075)
  const original=model(),{next,ids}=creaMuriLetti(original,traces,2.8)
  assert.equal(ids.length,4)
  assert.equal(original.items.length,0)
  const [r]=riconosciAmbienti(next)
  near(r.floor,9.99)
  near(r.perimeter,12.8)
})

test('Pianta · due contorni paralleli, riconoscimento dello spessore e correzione manuale',()=>{
  const {ring,detect}=page()
  ring(0,1)
  ring(15,1)
  const traces=detect()
  assert.equal(traces.length,4)
  assert(traces.every(t=>t.kind==='doppio'&&t.t===.15))
  const next=detect({auto:false,thickness:.18})
  assert.equal(next.length,4)
  assert(next.every(t=>t.t===.18))
})

test('Pianta · righe sottili escluse per impostazione iniziale, soglia e minimo configurabili',()=>{
  const {rect,detect}=page()
  rect(0,10,250,1)
  rect(0,180,69,1)
  rect(10,250,240,1,190)
  assert.equal(detect().length,0)
  assert.equal(detect({single:true}).length,1)
  assert.equal(detect({single:true,minimum:.65}).length,2)
  assert.equal(detect({single:true,minimum:.65,threshold:210}).length,3)
})

test('Pianta · un buco JPEG non interrompe la traccia, un vano da 80 cm resta libero',()=>{
  const {rect,detect}=page()
  rect(20,100,180,15)
  rect(280,100,180,15)
  rect(40,100,1,15,255)
  const lines=detect().sort((a,b)=>a.a.x-b.a.x)
  assert.equal(lines.length,2)
  near(lines[1].a.x-lines[0].b.x,.8)
})

test('Pianta · esclusione manuale, spessore individuale e altezza dei muri',()=>{
  const {ring,detect}=page()
  ring(0,15)
  const selected=detect().slice(1)
  selected[0].t=.3
  const {next}=creaMuriLetti(model(),selected,3.2)
  assert.equal(next.items.length,3)
  assert.equal(next.items[0].t,.3)
  assert(next.items.every(w=>w.h===3.2))
  assert.equal(riconosciAmbienti(next).length,0)
})

test('Pianta · la seconda analisi non raddoppia i muri ed esclude tracce fuori disegno',()=>{
  const {ring,detect}=page()
  ring(0,15)
  const traces=detect(),{next}=creaMuriLetti(model(),traces,2.8)
  const result=tracceNuove(next,[...traces,{a:{x:-201,y:0},b:{x:0,y:0},t:.1}])
  assert.equal(result.copies,4)
  assert.equal(result.outside,1)
  assert.equal(result.list.length,0)
  assert.throws(()=>creaMuriLetti(next,traces,2.8),/coincidono/)
})

test('Pianta · riconoscimento assegnato al piano di lavoro senza interferenze coi livelli sovrapposti',()=>{
  const {ring,detect}=page()
  ring(0,15)
  const traces=detect(),{next}=creaMuriLetti(model(),traces,3)
  meta(next).storeys=[{id:'base',name:'Piano terra',ids:next.items.map(i=>i.id),z:0,hidden:false},
    {id:'primo',name:'Primo',ids:[],z:3,hidden:false}]
  next.meta.activeStorey='primo'
  const upper=creaMuriLetti(next,traces,2.9)
  assert.deepEqual(upper.next.meta.storeys[1].ids,upper.ids)
  assert.equal(next.meta.storeys[1].ids.length,0)
  assert.equal(riconosciAmbienti(upper.next).length,2)
})

test('Pianta · parametri errati e operazioni incomplete non modificano il modello',()=>{
  const {detect,base}=page()
  assert.throws(()=>detect({threshold:0}),/lunghezza/)
  assert.throws(()=>detect({thickness:.02}),/spessore/)
  base.source.width=450
  assert.throws(()=>detect(),/calibrazione/)
  assert.throws(()=>creaMuriLetti(model(),[],3),/Seleziona/)
  assert.throws(()=>creaMuriLetti(model(),[{}],0),/altezza/)
})
