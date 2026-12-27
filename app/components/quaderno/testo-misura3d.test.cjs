/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let check,copy,meta,camera,fit,overlays,snap,guideTarget,pickGuide,printLayout,printTile
let formatoMisura,disegnaMisura,trovaMisura,dimensioniMisura
before(async()=>{
  const dir='../../../public/quaderno-3d/v1/editor/'
  ;({check,copy,meta}=await import(dir+'project.js'))
  ;({camera,fit,overlays,snap}=await import(dir+'view.js'))
  ;({guideTarget,pickGuide}=await import(dir+'guide-snap.js'))
  ;({printLayout,printTile}=await import(dir+'stampa.js'))
  ;({formatoMisura,disegnaMisura,trovaMisura,dimensioniMisura}=await import(dir+'testo-misura.js'))
})
const xyz=(x,y,z=0)=>({x,y,z})
const note=(id='testo',point=xyz(1,-.2,1.3))=>({id,type:'surface',points:[point],area:12.34,perimeter:8.6})
const view=plan=>camera(810,650,{plan,unit:98,az:.6,el:.55,center:xyz(0,0),dx:5,dy:3})
const scene=(...marks)=>{
  const s={name:'Misure',items:[]}
  meta(s).marks.push(...marks)
  return s
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b)
function drawing(){
  const lines=[],boxes=[]
  const ctx={
    save(){},restore(){},beginPath(){},fill(){},stroke(){},setLineDash(){},
    roundRect(x,y,w,h){boxes.push({x,y,w,h})},
    fillText(text,x,y){lines.push({text,x,y})},
  }
  return {ctx,lines,boxes}
}

test('Testo misura · valore originale conservato dopo copia e riapertura, formato italiano a due righe',()=>{
  const a=note(),s=scene(a)
  a.area=12.34155
  assert.equal(check(s),'')
  const loaded=JSON.parse(JSON.stringify(copy(s)))
  assert.equal(check(loaded),'')
  assert.deepEqual(loaded,s)
  assert.equal(formatoMisura(loaded.meta.marks[0]),'Area 12,34 m²\nPerimetro 8,60 m')
  assert.equal(formatoMisura({area:.001,perimeter:.2}),'Area < 0,01 m²\nPerimetro 0,20 m')
})

test('Testo misura · un punto 3D, identificativo distinto e misure valide sono obbligatori',()=>{
  for(const delta of [{id:'__proto__'},{id:''},{offset:0},{text:'<img>'},{points:null},{points:[]},
    {points:[xyz(0,0),xyz(1,1)]},{points:[{x:2,y:4}]},{points:[xyz(0,0,201)]},{points:[{...xyz(0,0),hint:'a'}]}]){
    assert.notEqual(check(scene({...note(),...delta})),'')
  }
  for(const field of ['area','perimeter'])for(const n of [undefined,0,-1,'4',NaN,Infinity,1e99]){
    assert.notEqual(check(scene({...note(),[field]:n})),'')
  }
  const dim={type:'dim',id:'d',points:[{x:0,y:0},{x:1,y:0}],offset:0}
  assert.equal(check(scene(dim,note())),'')
  assert.notEqual(check(scene(note(),note())),'')
  assert.notEqual(check(scene(note('d'),dim)),'')
  assert.notEqual(check(scene({...dim,area:2})),'')
})

test('Testo misura · anteprima, sovrapposizione e selezione coincidono in pianta e in 3D',()=>{
  const a=note(),b=note('secondo'),s=scene(a,b)
  for(const cam of [view(true),view(false)]){
    const p=cam.project(1,-.2,1.3)
    const {ctx,lines,boxes}=drawing()
    disegnaMisura(ctx,cam,a,true)
    overlays(ctx,cam,{draft:[],scene:s,showAxis:false,selectedMark:b.id})
    assert.equal(boxes.length,3)
    for(const box of boxes){
      near(box.x+box.w/2,p.x)
      near(box.y+box.h/2,p.y)
    }
    assert.deepEqual(lines.map(l=>l.text),Array(3).fill(formatoMisura(a).split('\n')).flat())
    assert.equal(trovaMisura(s,cam,p),b)
    assert.equal(trovaMisura(s,cam,{x:p.x+boxes[0].w/2-1,y:p.y+2}),b)
    assert.equal(trovaMisura(s,cam,{x:p.x,y:p.y+boxes[0].h/2+1}),null)
    if(!cam.plan)assert.equal(trovaMisura(s,cam,cam.project(1,-.2,0)),null)
  }
})

test('Testo misura · la nota non crea vertici di aggancio e non sottrae punti alle guide',()=>{
  const a=note(),g={type:'guide',id:'g',points:[xyz(0,-.2),xyz(2,-.2)],offset:0}
  const cam=view(true),p=cam.project(1,-.2)
  assert.equal(pickGuide(p,cam,scene(a)),null)
  assert.equal(guideTarget(p,cam,scene(a)),null)
  assert.deepEqual(snap(p,cam,scene(a),null,true,false),snap(p,cam,scene(),null,true,false))
  assert.equal(pickGuide(p,cam,scene(a,g)),g)
  assert.deepEqual(guideTarget(p,cam,scene(a,g)),guideTarget(p,cam,scene(g)))
  assert.equal(trovaMisura(scene(g),cam,p),null)
})

test('Testo misura · inquadratura e stampa in scala comprendono l’intera etichetta',()=>{
  const s=scene(note('uno',xyz(0,0)),note('due',xyz(7.5,0)))
  const v={plan:true}
  fit(v,s,320,500)
  const sheet=printLayout(s,50,'A4','verticale')
  assert.equal(sheet.count,2)
  const single=printLayout(s,sheet.fit,'A4','verticale')
  assert.equal(single.count,1)
  for(const cam of [camera(320,500,v),single.all]){
    for(const a of s.meta.marks){
      const {x,y}=cam.project(a.points[0].x,0)
      const {width,height}=dimensioniMisura(a)
      assert.ok(x>=width/2&&x+width/2<=cam.w)
      assert.ok(y>=height/2&&y+height/2<=cam.h)
    }
  }
})

test('Testo misura · il punto sul bordo di due fogli produce una sola etichetta intera',()=>{
  const mid=note('centro',xyz(4.5,0))
  const s=scene(note('sx',xyz(0,0)),mid,note('dx',xyz(9,0)))
  const sheet=printLayout(s,50,'A4','verticale')
  assert.equal(sheet.count,2)
  const {ctx,lines,boxes}=drawing()
  for(let page=1;page<=2;page++){
    const {dx,dy,cam}=printTile(sheet,page)
    const tile={x:dx,y:dy,w:cam.w,h:cam.h}
    const count=boxes.length
    disegnaMisura(ctx,{...sheet.all,printTile:tile},mid)
    if(count!==boxes.length){
      const box=boxes.at(-1)
      assert.ok(box.x>dx&&box.x+box.w<dx+cam.w&&box.y>dy&&box.y+box.h<dy+cam.h)
    }
  }
  assert.equal(boxes.length,1)
  assert.equal(lines.length,2)
})

test('Vuoto per pieno · tre righe solo quando l’area lorda supera la netta',()=>{
  const a={...note(),area:13.2,grossArea:15,perimeter:16}
  const text='Area netta 13,20 m²\nVuoto per pieno 15,00 m²\nPerimetro 16,00 m'
  assert.equal(formatoMisura(a),text)
  const s=scene(a)
  const loaded=JSON.parse(JSON.stringify(copy(s)))
  assert.equal(check(loaded),'')
  assert.equal(formatoMisura(loaded.meta.marks[0]),text)
  for(const grossArea of [13,13.2,NaN,Infinity,'15',null]){
    assert.notEqual(check(scene({...a,grossArea})),'')
  }
  for(const grossArea of [13.2,undefined]){
    assert.equal(formatoMisura({...a,grossArea}),'Area 13,20 m²\nPerimetro 16,00 m')
  }
  for(const cam of [view(true),view(false)]){
    const p=cam.project(1,-.2,1.3)
    const {ctx,lines,boxes}=drawing()
    disegnaMisura(ctx,cam,a,true)
    overlays(ctx,cam,{draft:[],scene:s,showAxis:false})
    assert.deepEqual(lines.map(l=>l.text),[...text.split('\n'),...text.split('\n')])
    assert.deepEqual(boxes[0],boxes[1])
    assert.ok(boxes[0].w>dimensioniMisura(note()).width)
    assert.ok(boxes[0].h>dimensioniMisura(note()).height)
    for(const line of lines){
      near(line.x,p.x)
      assert.ok(Math.abs(line.y-p.y)+7<boxes[0].h/2)
    }
    assert.equal(trovaMisura(s,cam,{x:p.x+boxes[0].w/2-2,y:p.y+boxes[0].h/2-2}),a)
    assert.equal(trovaMisura(s,cam,{x:p.x,y:p.y+boxes[0].h/2+1}),null)
  }
})

test('Vuoto per pieno · le tre righe restano leggibili a 320 px e nello stesso foglio in stampa',()=>{
  const mark=x=>({...note('m'+x,xyz(x,0)),grossArea:1234.56})
  const mid=mark(4.5),s=scene(mark(0),mid,mark(9))
  const v={plan:true}
  fit(v,s,320,460)
  const mobile=camera(320,460,v)
  for(const a of s.meta.marks){
    const {x}=mobile.project(a.points[0].x,0)
    const {width}=dimensioniMisura(a)
    assert.ok(x>=width/2&&x+width/2<=mobile.w)
  }
  const sheet=printLayout(s,50,'A4','verticale')
  assert.equal(sheet.count,2)
  const {ctx,boxes,lines}=drawing()
  for(let page=1;page<=2;page++){
    const {dx,dy,cam}=printTile(sheet,page)
    const tile={x:dx,y:dy,w:cam.w,h:cam.h}
    const previous=boxes.length
    disegnaMisura(ctx,{...sheet.all,printTile:tile},mid)
    if(previous<boxes.length){
      const box=boxes.at(-1)
      assert.ok(box.x>dx&&box.x+box.w<dx+cam.w&&box.y>dy&&box.y+box.h<dy+cam.h)
    }
  }
  assert.equal(boxes.length,1)
  assert.deepEqual(lines.map(l=>l.text),formatoMisura(mid).split('\n'))
})
