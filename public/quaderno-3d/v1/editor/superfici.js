import {id} from './geometry.js'

// Misure iniziali in centimetri. Il formato del singolo modulo è distinto
// dall'ingombro del pannello, ridimensionabile senza moltiplicare i pezzi.
export const campioni=new Map()
export const modelliSuperfici=[]
const layouts=new Map()
function add(cat,code,name,color,material,width,height,pattern,cols,rows,thickness,layout='grid',accent){
  const key='pv-'+code,vertical=cat==='Rivestimenti'
  const w=width*cols/100,l=height*rows/100,t=thickness/100
  const side=(k,title,size)=>[k,title,size,Math.max(.05,Math.floor(size*30)/100),Math.min(16,Math.ceil(size*400)/100)]
  const gauge=k=>[k,'Spessore',t,.004,.2]
  const fields=[side('w','Larghezza',w),
    vertical?gauge('d'):side('d','Profondità',l),
    vertical?side('h','Altezza',l):gauge('h'),
    ['z','Quota di base',0,0,15]]
  modelliSuperfici.push({key,name,cat,fields})
  campioni.set(key,{name,color,material,width:width/100,height:height/100,pattern})
  layouts.set(key,{fields,vertical,cols,rows,layout,accent})
}
const floor=(...args)=>add('Pavimenti',...args)
const wall=(...args)=>add('Rivestimenti',...args)
const marble=(...args)=>add('Marmi',...args)

floor('gres-sabbia','Gres porcellanato sabbia · 120 × 120','#dbcdb9','pietra',120,120,'tile',2,2,1)
floor('gres-ceppo','Gres effetto Ceppo di Gré · 60 × 120','#a7a5a0','pietra',120,60,'tile',2,3,1)
floor('gres-pietra','Gres pietra di Borgogna · 90 × 90','#c7bca9','pietra',90,90,'tile',3,3,1)
floor('gres-ardesia','Gres ardesia antracite · 40 × 80','#55595c','pietra',80,40,'tile',3,4,2,'stagger')
floor('gres-cemento','Gres effetto cemento perla · 100 × 100','#bdbbb6','cemento',100,100,'tile',2,2,.95)
floor('cotto','Cotto toscano a correre · 15 × 30','#bf7452','mattone',30,15,'tile',4,6,2,'stagger')
floor('cotto-esagono','Cotto esagonale rosato · 23 × 20','#ce866e','mattone',23,20,'tile',4,5,1.8,'hex')
floor('microcemento','Microcemento continuo greige','#c0b5a7','cemento',100,100,'cement',2,2,.5)
floor('terrazzo','Terrazzo veneziano avorio','#e6decf','marmo',100,100,'terrazzo',1,1,2,'chips')
floor('graniglia','Graniglia di marmo salvia','#91a79b','marmo',60,60,'terrazzo',1,1,1.6,'chips')
floor('graniglia-nera','Graniglia nera e ottone','#353739','marmo',80,80,'terrazzo',1,1,1.8,'chips')
floor('parquet-rovere','Parquet rovere naturale a listoni · 180 × 20','#d2a471','rovere',180,20,'wood',2,9,1.5,'stagger')
floor('parquet-noce','Parquet noce scuro a correre · 120 × 15','#835739','noce',120,15,'wood',2,8,1.4,'stagger')
floor('spina-rovere','Parquet rovere a spina italiana · 64 × 16','#c69560','rovere',64,16,'herringbone',2,6,1.5,'spine')
floor('spina-noce','Parquet noce a spina italiana · 48 × 12','#94664c','noce',48,12,'herringbone',2,6,1.5,'spine')

wall('lastra-avorio','Lastra grande formato avorio · 120 × 280','#e4ded2','pietra',120,280,'tile',2,1,.6)
wall('lastra-fumo','Lastra gres fumo · 120 × 240','#777876','pietra',120,240,'tile',2,1,.65)
wall('zellige','Zellige verde giada · 10 × 10','#32786d','intonaco',10,10,'mosaic',6,6,1.2)
wall('zellige-blu','Zellige blu petrolio · 5 × 15','#2e6679','intonaco',5,15,'mosaic',7,4,1.1)
wall('zellige-latte','Zellige latte lucido · 10 × 10','#ede7da','intonaco',10,10,'mosaic',5,5,1)
wall('metro','Ceramica metro bianca · 15 × 7,5','#f1eee8','intonaco',15,7.5,'tile',4,6,.9,'stagger')
wall('mosaico','Mosaico laguna · 5 × 5','#5ba8ac','pietra',5,5,'mosaic',6,6,.8)
wall('mosaico-stick','Mosaico a bacchette antracite · 2,5 × 12','#393f44','pietra',2.5,12,'mosaic',12,3,.8)
wall('mosaico-rosa','Mosaico esagonale rosa antico · 6 × 5,2','#c09285','pietra',6,5.2,'mosaic',4,5,.9,'hex')
wall('rigato','Rivestimento rigato 3D gesso','#e8e4de','intonaco',5,240,'ribbed',20,1,3,'flute')
wall('cannettato','Cannettato rovere naturale 3D','#bc905f','rovere',4,270,'ribbed',24,1,3,'flute')
wall('listelli','Listelli in noce su fondo scuro','#895639','noce',6,240,'ribbed',18,1,4,'slats')
wall('pietra-spacco','Pietra a spacco vaniglia · 40 × 10','#d1c5ae','pietra',40,10,'tile',3,8,3.5,'stagger')
wall('mattoncini','Mattoncini a vista bruciati · 25 × 6','#9f5541','mattone',25,6,'tile',4,8,2,'stagger')

marble('calacatta-oro','Marmo Calacatta Oro','#eeeae2','marmo',240,120,'vein',1,1,2,'veins','#ad8550')
marble('carrara','Marmo Bianco Carrara','#e0e1df','marmo',240,120,'vein',1,1,2,'veins','#939ba1')
marble('marquina','Marmo Nero Marquina','#272b2f','marmo',240,120,'vein',1,1,2,'veins','#d4d7d4')
marble('verde-alpi','Marmo Verde Alpi','#255246','marmo',240,120,'vein',1,1,2,'veins','#c7d6bc')
marble('rosso-levanto','Marmo Rosso Levanto','#6d3034','marmo',240,120,'vein',1,1,2,'veins','#ecd6c7')
marble('travertino','Travertino romano classico','#d3bda1','pietra',240,120,'travertino',1,1,3,'veins','#a4896c')
marble('travertino-argento','Travertino Silver','#aaa49a','pietra',240,120,'travertino',1,1,2,'veins','#78746e')
marble('emperador','Marmo Emperador Dark','#624638','marmo',240,120,'vein',1,1,2,'veins','#cbac8a')
marble('onice','Onice miele','#d6a165','marmo',240,120,'vein',1,1,2,'veins','#f4e3b2')

const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
const tone=(color,delta)=>color.replace(/[a-f0-9]{2}/gi,s=>
  Math.min(255,Math.max(0,parseInt(s,16)+Math.round(delta))).toString(16).padStart(2,'0'))
// Ritaglio delle tessere a filo del campione, anche su spina ed esagoni.
function trim(polygon){
  for(const [axis,limit,dir] of [[0,0,1],[0,1,-1],[1,0,1],[1,1,-1]]){
    const out=[]
    polygon.forEach((p,i)=>{
      const q=polygon[(i+1)%polygon.length],a=dir*(p[axis]-limit),b=dir*(q[axis]-limit)
      if(a>=0)out.push(p)
      if(a*b<0)out.push(p.map((v,k)=>k===axis?limit:v+(q[k]-v)*a/(a-b)))
    })
    polygon=out
  }
  return polygon.filter(([x,y],i)=>{
    const [u,v]=polygon[(i+1)%polygon.length]
    return Math.hypot(u-x,v-y)>1e-8
  })
}

export function creaSuperficie(key,params={}){
  const settings=layouts.get(key)
  if(!settings)throw Error('Superficie sconosciuta.')
  const {fields,vertical,cols,rows,layout,accent}=settings
  const {name,color,material,pattern}=campioni.get(key)
  const dimensions={}
  for(const [field,title,initial,min,max] of fields){
    const value=params[field]===undefined?initial:params[field]
    if(!Number.isFinite(value)||value<min||value>max)throw Error('Verifica '+title.toLowerCase()+' del modulo.')
    dimensions[field]=value
  }
  const {w,d,h,z}=dimensions
  const thickness=vertical?d:h,items=[]
  const point=([u,v],t)=>vertical?{x:(u-.5)*w,y:d*(t-.5),z:z+v*h}:{x:(u-.5)*w,y:(v-.5)*d,z:z+t*h}
  // La tessitura del campione resta la stessa tra anteprima, copia e posa.
  let seed=Array.from(key).reduce((a,c)=>a*31+c.charCodeAt(0)>>>0,1)
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function piece(polygon,a,b,shade,finish=material,cap=polygon){
    const n=polygon.length
    if(n<3)return
    const part={id:id(),label:name,color:shade,material:finish}
    if(!vertical&&thickness*(b-a)>=.02&&cap===polygon){
      const points=polygon.map(([u,v])=>({x:(u-.5)*w,y:(v-.5)*d}))
      items.push({...part,kind:'solid',points,h:thickness*(b-a),z:z+thickness*a})
      return
    }
    const vertices=[...polygon.map(p=>point(p,a)),...cap.map(p=>point(p,b))]
    const ring=seq(n,i=>i)
    const faces=[ring.slice().reverse(),ring.map(i=>i+n),...ring.map(i=>{
      const j=(i+1)%n
      return [i,j,j+n,i+n]
    })]
    if(vertical)for(const f of faces)f.reverse()
    items.push({...part,kind:'mesh',vertices,faces})
  }
  const panel=rect(0,0,1,1)
  if(pattern==='cement')piece(panel,0,1,color)
  else if(layout==='veins'||layout==='chips'){
    const base=1-Math.min(.035,.00035/thickness)
    piece(panel,0,base,color)
    if(layout==='veins'){
      const banded=pattern==='travertino',count=banded?12:5,reverse=random()>.5
      for(let i=0;i<count;i++){
        const start=(i+.28+random()*.28)/count
        const line=seq(10,j=>{
          const u=j/9,v=banded?start+(random()-.5)*.022:start*.69+.29*(reverse?u:1-u)+(random()-.5)*.052
          return [u,v]
        })
        const width=(banded?.009:.004)+random()*.008
        const edge=line.map(([u,v])=>[u,v+width*(.23+random())])
        piece([...line,...edge.reverse()],base,1,tone(accent,random()*24-12))
      }
    }else{
      const palette=['#e9d8bd','#a86d55','#43474a','#f6f1e7','#bc9973','#748479']
      for(let i=0;i<36;i++){
        const u=(i%6+.35+random()*.3)/6,v=(Math.floor(i/6)+.35+random()*.3)/6
        const sides=3+Math.floor(random()*4),direction=random()*Math.PI
        const chip=seq(sides,j=>{
          const angle=direction+2*Math.PI*j/sides,r=.019+random()*.037
          return [u+r*Math.cos(angle),v+r*Math.sin(angle)]
        })
        piece(chip,base,1,palette[Math.floor(random()*palette.length)])
      }
    }
  }else{
    const wood=pattern==='wood'||pattern==='herringbone',mosaic=pattern==='mosaic'
    const base=.46,grout=wood||layout==='slats'?tone(color,-65):'#b2aca3'
    piece(panel,0,base,grout,wood||pattern==='ribbed'?material:'cemento')
    const tile=poly=>{
      const clipped=trim(poly)
      if(clipped.length<3)return
      const variation=mosaic?54:wood||material==='mattone'?34:18
      const relief=key==='pv-pietra-spacco'?.25:mosaic?.04:0
      const top=items.length===1?1:1-random()*relief
      piece(clipped,base,top,tone(color,variation*(random()-.5)))
    }
    if(pattern==='ribbed'){
      const inset=layout==='flute'?.27:.1
      for(let i=0;i<cols;i++){
        const foot=rect((i+.1)/cols,0,.8/cols,1)
        const cap=rect((i+inset)/cols,0,(1-2*inset)/cols,1)
        piece(foot,base,1,tone(color,14*(random()-.5)),material,cap)
      }
    }else if(layout==='spine'){
      // Due listoni per cella, traslati su diagonali ortogonali.
      const rotate=([x,y])=>[.5+(x+y)*Math.SQRT1_2/8,.5+(y-x)*Math.SQRT1_2/6]
      for(let i=-6;i<=6;i++)for(let j=-2;j<=2;j++){
        const x=i+4*j+.006,y=-i+4*j+.006
        tile(rect(x,y,3.988,.988).map(rotate))
        tile(rect(x+4,y,.988,3.988).map(rotate))
      }
    }else if(layout==='hex'){
      for(let i=0;i<=Math.ceil(cols/.75);i++)for(let j=0;j<=rows;j++){
        const x=i*.75,y=j+(i%2)*.5
        tile(seq(6,k=>[(x+.486*Math.cos(k*Math.PI/3))/cols,(y+.56*Math.sin(k*Math.PI/3))/rows]))
      }
    }else{
      for(let j=0;j<rows;j++){
        const offset=layout==='stagger'&&j%2?.5:0
        const gap=mosaic?.025:wood?.005:.012
        for(let i=0;i<cols+offset;i++){
          const dx=Math.min(.025,gap*campioni.get(key).height/campioni.get(key).width)
          tile(rect((i-offset+dx)/cols,(j+gap)/rows,(1-2*dx)/cols,(1-2*gap)/rows))
        }
      }
    }
  }
  return {name,items}
}
