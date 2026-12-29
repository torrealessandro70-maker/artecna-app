/* eslint-disable @typescript-eslint/no-require-imports -- node:test */
const {test,before}=require('node:test')
const assert=require('node:assert/strict')
let prospettiva,proietta,proporzione,angoliFoto,pennello,simulaFoto,stanzaFoto,posizioneFoto,superficieFoto,compute,check,finishes
before(async()=>{
  const base='../../../public/quaderno-3d/v1/editor/'
  ;({prospettiva,proietta,proporzione,angoliFoto,pennello,simulaFoto,stanzaFoto,posizioneFoto,superficieFoto}=
    await import(base+'foto-rilievo-calcolo.js'))
  ;({compute}=await import(base+'computo.js'))
  ;({check,finishes}=await import(base+'project.js'))
  assert.equal(typeof (await import(base+'foto-rilievo.js')).apriFoto,'function')
})
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' ≠ '+b)
function image(width,height,color){
  const data=new Uint8ClampedArray(width*height*4)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set([...color(x,y),255],4*(y*width+x))
  return {width,height,data}
}
const rect=(w,h)=>[{x:0,y:0},{x:w,y:0},{x:w,y:h},{x:0,y:h}]
const misura={width:4,depth:3,height:2.8,thickness:.15}
const blank=()=>({items:[],name:'Ambiente'})
test('Foto · rettifica prospettica del quadrilatero, angoli e centro',()=>{
  const q=[{x:120,y:20},{x:400,y:50},{x:490,y:380},{x:40,y:370}]
  const {direct,inverse}=prospettiva(q)
  for(const [j,{x,y}] of rect(1,1).entries()){
    const p=proietta(direct,x,y)
    near(p.x,q[j].x);near(p.y,q[j].y)
  }
  for(const p of [{x:.5,y:.5},{x:0,y:.66},{x:.9,y:.98}]){
    const t=proietta(direct,p.x,p.y),r=proietta(inverse,t.x,t.y)
    near(r.x,p.x);near(r.y,p.y)
  }
  assert.throws(()=>prospettiva([q[0],q[2],q[1],q[3]]),/orario/)
  assert.throws(()=>prospettiva([q[0],q[0],q[1],q[2]]))
})
test('Foto · rapporto da due punti di fuga con focale ignota su un piano 4 × 3 m',()=>{
  const a=.31,b=.52,c=Math.cos(a),s=Math.sin(a),C=Math.cos(b),S=Math.sin(b)
  const q=rect(4,3).map(({x,y})=>{
    const f=750/(7-s*x+c*S*y)
    return {x:500+f*(x*c+s*S*y),y:400+f*C*y}
  })
  const calc=proporzione(q,1000,800)
  assert(calc.auto);near(calc.ratio,.75);near(calc.focale,27)
  const plain=proporzione(rect(300,120),600,400)
  assert(!plain.auto);near(plain.ratio,.4)
})
test('Foto · selezione connessa, margini a trapezio e rifiuto della superficie uniforme',()=>{
  const photo=image(100,80,(x,y)=>y>=25&&y<=65&&Math.abs(x-50)<=y*.6?[190,120,40]:[18,140,110])
  const result=angoliFoto(photo,{x:52,y:37},20)
  assert.equal(result.found,true)
  assert.equal(result.points[0].y,25)
  assert.equal(result.points[2].y,65)
  assert(Math.abs(result.points[0].x-35)<1);assert(Math.abs(result.points[3].x-11)<1)
  assert.equal(result.mask[0],0);assert.equal(result.mask[45*100+50],1)
  const uniform=image(150,90,()=>[155,150,145])
  assert.equal(angoliFoto(uniform,{x:75,y:41},25).found,false)
})
test('Foto · campione diviso da una barriera e pennello per includere o escludere',()=>{
  const photo=image(30,40,x=>x===15?[0,0,0]:[210,180,160])
  const {mask}=superficieFoto(photo,{x:3,y:9},24)
  assert.equal(mask[7],1);assert.equal(mask[28],0)
  pennello(mask,30,40,{x:4,y:3},{x:22,y:3},2,1)
  assert.equal(mask[30*3+16],1);assert.equal(mask[30*3+22],1)
  pennello(mask,30,40,{x:4,y:3},{x:22,y:3},1,0)
  assert.equal(mask[30*3+8],0)
  assert.equal(mask[30*8+8],1)
})
test('Foto · il materiale conserva ombre, pixel protetti e dati originali',()=>{
  const photo=image(10,8,x=>x<5?[70,72,74]:[180,182,185])
  const texture=image(8,8,()=>[100,70,30])
  const mask=new Uint8Array(80).fill(1);mask[9]=0
  const backup=photo.data.slice()
  const out=simulaFoto(photo,texture,rect(10,8),mask,1)
  assert.deepEqual(out.slice(36,40),backup.slice(36,40))
  assert(out[0]<out[32]&&out[1]<out[33]&&out[2]<out[34])
  assert.deepEqual(photo.data,backup)
  assert.deepEqual(simulaFoto(photo,texture,rect(10,8),mask,0),backup)
  assert.throws(()=>simulaFoto(photo,texture,rect(10,8),mask.fill(0)),/vuota/)
})
test('Foto · il reticolo proiettato rispetta i bordi e la prospettiva della foto',()=>{
  const original=image(100,100,()=>[100,100,100])
  const texture=image(2,2,(x,y)=>[255,128*x,128*y])
  const mask=new Uint8Array(10000).fill(1)
  const out=simulaFoto(original,texture,[{x:25,y:10},{x:75,y:10},{x:90,y:90},{x:10,y:90}],mask,1)
  function rgb(x,y){const i=4*(100*y+x);return [...out.slice(i,i+3)]}
  assert.deepEqual(rgb(16,12),[100,100,100])
  assert.deepEqual(rgb(16,88),[255,0,128])
  assert.deepEqual(rgb(70,13),[255,128,0])
})
test('Foto · stanza aggiunta sul piano attivo e dati fotografici esclusi dal modello',()=>{
  const scene={...blank(),meta:{groups:[],parts:[],scenes:[],marks:[],tags:[],prices:{},activeStorey:'p',
    storeys:[{id:'p',name:'Piano',z:3,ids:[],hidden:false}]}}
  const coating={color:finishes.pietra[1],material:'pietra'}
  const {next,ids}=stanzaFoto(scene,{...misura,coating,image:'escludere',mask:'escludere'})
  assert.equal(next.items.length,5);assert.equal(scene.items.length,0)
  assert.deepEqual(next.meta.storeys[0].ids,ids)
  assert.equal(next.items[0].material,'pietra')
  assert(!JSON.stringify(next).includes('escludere'))
  assert.equal(compute(next).stats.floors,12)
  const pos=posizioneFoto(next);assert(pos.x>4)
  const second=stanzaFoto(next,{...misura,...pos,wall:true,coating})
  assert.equal(second.next.items.length,10)
  assert.deepEqual(second.next.items[6].coatings['side+'],coating)
  assert.equal(check(JSON.parse(JSON.stringify(second.next))),'')
})
test('Foto · nessuna stanza da misure impossibili o fuori disegno',()=>{
  for(const bad of [{width:0},{depth:Infinity},{height:NaN},{thickness:.02},{x:199},{angle:999}])
    assert.throws(()=>stanzaFoto(blank(),{...misura,...bad}))
})
test('Foto · apprendimento supervisionato dai ritocchi e ripristino senza mutare l’originale',async()=>{
  const {imparaMaschera,esempiSufficienti}=await import('../../../public/quaderno-3d/v1/editor/foto-rilievo-calcolo.js')
  const photo=image(100,50,(x,y)=>x<50?[180+y,160+y,130+y]:[110+y,155+y,181+y])
  const labels=new Int8Array(5000),mask=new Uint8Array(5000)
  assert.throws(()=>imparaMaschera(photo,labels,mask),/Aggiungi/)
  pennello(labels,100,50,{x:10,y:15},{x:10,y:35},3,1)
  assert.equal(esempiSufficienti(labels),false)
  pennello(labels,100,50,{x:70,y:15},{x:70,y:35},3,-1)
  assert.equal(esempiSufficienti(labels),true)
  mask[90]=1
  const old=mask.slice()
  const result=imparaMaschera(photo,labels,mask)
  assert(result.changed>2000);assert.equal(result.mask[90],0)
  assert.equal(result.mask[30],1)
  assert.deepEqual(mask,old)
  assert.throws(()=>imparaMaschera(image(100,50,()=>[100,100,100]),labels,mask),/troppo simili/)
})
test('Foto · contrasto di trama tra due zone grigie ed esempi sempre prevalenti',async()=>{
  const {imparaMaschera}=await import('../../../public/quaderno-3d/v1/editor/foto-rilievo-calcolo.js')
  const photo=image(100,50,(x,y)=>{
    const l=x<50?128:((x+y)%2?96:160)
    return [l,l,l]
  })
  const labels=new Int8Array(5000),mask=new Uint8Array(5000)
  pennello(labels,100,50,{x:12,y:12},{x:12,y:44},5,1)
  pennello(labels,100,50,{x:70,y:12},{x:70,y:44},5,-1)
  labels[20]=-1;labels[90]=1
  const result=imparaMaschera(photo,labels,mask)
  assert.equal(result.mask[20],0);assert.equal(result.mask[90],1)
  assert.equal(result.mask[2530],1);assert.equal(result.mask[2580],0)
})
