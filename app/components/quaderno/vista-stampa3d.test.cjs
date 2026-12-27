/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let viewLayout,planPDF,downloadViewPNG
before(async()=>{
  ;({viewLayout,planPDF,downloadViewPNG}=await import('../../../public/quaderno-3d/v1/editor/stampa.js'))
})
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' ≠ '+y)

test('Vista attuale · orientamento automatico e formato A4 senza scala di disegno',()=>{
  const scene=Object.freeze({width:1607,height:983})
  const sheet=viewLayout(scene)
  assert.equal(sheet.direction,'orizzontale')
  assert.equal(sheet.format,'A4')
  assert.equal(sheet.count,1)
  assert.equal(sheet.scale,undefined)
  assert.equal(sheet.width,297)
  assert.equal(sheet.height,210)
  near(sheet.view.width,277)
  const portrait=viewLayout({width:780,height:1264},'A3')
  assert.equal(portrait.direction,'verticale')
  assert.equal(portrait.width,297)
  assert.equal(portrait.height,420)
  near(portrait.view.height,400)
})

test('Vista attuale · foglio unico, senza ritagli né deformazioni anche cambiando orientamento',()=>{
  for(const [w,h] of [[1607,983],[780,1264],[3000,300],[300,3000],[900,900]]){
    for(const paper of ['A4','A3'])for(const orientation of ['verticale','orizzontale']){
      const {view,width,height,count,direction}=viewLayout({width:w,height:h},paper,orientation)
      assert.equal(direction,orientation)
      assert.equal(count,1)
      assert.equal(view.pxWidth,w)
      assert.equal(view.pxHeight,h)
      near(view.width/view.height,w/h)
      near(2*view.x+view.width,width)
      near(2*view.y+view.height,height)
      near(Math.min(view.x,view.y),10)
    }
  }
})

test('Vista attuale · il PDF conserva tutti i pixel del riquadro centrati sulla pagina',async()=>{
  const layout=viewLayout({width:1607,height:983},'A3','verticale')
  const jpg=Uint8Array.of(255,216,255,217)
  const file=planPDF([jpg],layout)
  const text=Buffer.from(await file.arrayBuffer()).toString('latin1')
  assert.equal(file.type,'application/pdf')
  assert.match(text,/\/Count 1 \/Kids \[3 0 R\]/)
  assert.match(text,/\/MediaBox \[0 0 841\.88976 1190\.55118\]/)
  assert.match(text,/\/Width 1607 \/Height 983/)
  const transform=text.match(/q ([\d. ]+) cm \/Plan Do Q/)[1].split(' ').map(Number)
  const pt=mm=>Number((mm*72/25.4).toFixed(5))
  const height=277*983/1607
  assert.deepEqual(transform,[pt(277),0,0,pt(height),pt(10),pt((420-height)/2)])
})

test('Vista attuale · nessun foglio vuoto o non valido',()=>{
  for(const width of [0,-1,NaN,Infinity,1.3,undefined]){
    assert.throws(()=>viewLayout({width,height:200}),/Vista non disponibile/)
  }
  assert.throws(()=>viewLayout({width:200,height:0}),/Vista non disponibile/)
  assert.throws(()=>viewLayout({width:200,height:100},'A0'),/Formato/)
  assert.throws(()=>viewLayout({width:200,height:100},'A4','ruota'),/orientamento/)
})

test('Vista attuale · il download richiede un PNG valido prima di creare il file',async()=>{
  for(const data of [null,new Blob(['x'],{type:'image/jpeg'})]){
    const canvas={toBlob(cb,type){assert.equal(type,'image/png');cb(data)}}
    await assert.rejects(downloadViewPNG(canvas,true),/PNG non disponibile/)
  }
})
