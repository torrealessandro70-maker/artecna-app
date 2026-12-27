/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let rettangoloLivelli,finestraLivelli
before(async()=>{
  ;({rettangoloLivelli,finestraLivelli}=await import('../../../public/quaderno-3d/v1/editor/finestra-livelli.js'))
})

test('Livelli · prima apertura lascia spazio al disegno e alla presa',()=>{
  const pc=rettangoloLivelli(null,1440,900)
  assert(pc.x>720&&pc.y>=170&&pc.x+pc.w<1440&&pc.y+pc.h<900)
  const telefono=rettangoloLivelli(null,390,844)
  assert(telefono.y>420&&telefono.h>350&&telefono.h<380&&telefono.w>=295)
})

test('Livelli · lo spostamento tiene l’intera finestra nello schermo anche ruotandolo',()=>{
  for(const [width,height] of [[1440,900],[390,844],[844,390],[320,568],[280,245]]){
    for(const delta of [-3000,3000]){
      const {x,y,w,h}=rettangoloLivelli({x:delta,y:delta,w:400,h:560},width,height)
      assert(x>=0&&y>=0&&x+w<=width&&y+h<=height)
      assert.equal(w,Math.min(width-12,400))
      assert.equal(h,Math.min(height-12,560))
    }
  }
})

test('Livelli · la presa conserva il vertice fisso e rispetta le dimensioni minime',()=>{
  const resize=n=>rettangoloLivelli({x:350,y:220,w:n,h:n},900,640,true)
  assert.deepEqual(resize(-500),{x:350,y:220,w:295,h:270})
  assert.deepEqual(resize(5000),{x:350,y:220,w:544,h:414})
})

test('Livelli · tastiera, puntatore, rotazione, chiusura e riapertura',()=>{
  const screen={clientWidth:1440,clientHeight:900},view=new EventTarget()
  function apri(){
    const header=new EventTarget(),resize=new EventTarget(),dialog=new EventTarget()
    dialog.style={}
    dialog.ownerDocument={documentElement:screen,defaultView:view}
    dialog.querySelector=s=>s==='header'?header:resize
    header.closest=()=>null
    header.setPointerCapture=()=>{}
    finestraLivelli(dialog)
    return {header,resize,dialog,style:dialog.style}
  }
  const fire=(el,type,init)=>el.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),init))
  const {header,resize,dialog,style}=apri()
  const start=parseFloat(style.left),width=parseFloat(style.width)
  fire(header,'pointerdown',{button:0,isPrimary:true,pointerId:1,clientX:80,clientY:100})
  fire(header,'pointermove',{pointerId:2,clientX:20,clientY:80})
  assert.equal(parseFloat(style.left),start)
  fire(header,'pointermove',{pointerId:1,clientX:20,clientY:80})
  fire(header,'pointercancel',{pointerId:1})
  fire(header,'pointermove',{pointerId:1,clientX:0,clientY:0})
  assert.equal(parseFloat(style.left),start-60)
  assert.equal(fire(header,'keydown',{key:'ArrowRight'}),false)
  assert.equal(parseFloat(style.left),start-50)
  assert.equal(fire(resize,'keydown',{key:'ArrowLeft',shiftKey:true}),false)
  assert.equal(parseFloat(style.width),width-1)
  assert.equal(fire(resize,'keydown',{key:'Escape'}),true)
  const saved={...style}
  screen.clientWidth=320
  fire(view,'resize')
  assert(parseFloat(style.width)<=320)
  fire(dialog,'close')
  screen.clientWidth=1440
  fire(view,'resize')
  assert(parseFloat(style.width)<=320)
  assert.deepEqual(apri().style,saved)
})
