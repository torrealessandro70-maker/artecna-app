import {id} from './geometry.js'

// Modelli illustrativi. Le tre dimensioni indicano sempre l'ingombro
// esterno completo, con il centro della pianta nell'origine e il fronte a +Y.
export const modelliCoperture=[]
const builders=new Map()
const roof='Coperture',tiles='Tegole e coppi'
function add(cat,code,name,w,d,h,build,repeat,thickness,z=0){
  const key='cp-'+code
  const dimension=(k,label,v)=>[k,label,v,Math.max(.01,Math.floor(v*40)/100),Math.min(30,Math.ceil(v*350)/100)]
  const fields=[dimension('w','Larghezza',w),dimension('d','Profondità',d),dimension('h','Altezza totale',h)]
  if(thickness)fields.push(['s','Spessore soletta',thickness,.04,Math.min(.32,fields[2][3]-.03)])
  if(repeat)fields.push(['n',...repeat])
  fields.push(['z','Quota di base',z,0,15])
  modelliCoperture.push({key,name,cat,fields})
  builders.set(key,build)
}

const palette={
  legno:['rovere','#c09264'],zinco:['metallo','#84949c'],scuro:['metallo','#445667'],
  telaio:['metallo','#36434f'],acciaio:['metallo','#bec9d0'],vetro:['vetro','#97d4e4'],
  cotto:['tegole','#c86540'],ombra:['tegole','#a84d31'],terra:['tegole','#dc8054'],
  cemento:['cemento','#adb5bc'],pietra:['pietra','#cfc5b6'],bianco:['intonaco','#f3eee6'],
  prato:['erba','#799961'],verde:['erba','#8da768']
}
const terra=i=>['cotto','terra','cotto','ombra'][i%4]
const each=(n,fn)=>{for(let i=0;i<n;i++)fn(i)}
const rect=(x,y,w,d)=>[[x,y],[x+w,y],[x+w,y+d],[x,y+d]]

export function creaCopertura(key,params={}){
  const model=modelliCoperture.find(m=>m.key===key)
  if(!model)throw Error('Copertura sconosciuta.')
  const values={}
  for(const [k,label,def,lo,hi] of model.fields){
    const value=params[k]===undefined?def:params[k]
    if(!Number.isFinite(value)||value<lo||value>hi||(k==='n'&&!Number.isInteger(value)))
      throw Error('Verifica il valore di «'+label+'».')
    values[k]=value
  }
  const {w,d,h,z}=values,items=[]
  // Due anelli corrispondenti. L'ordine della seconda sezione determina
  // la normale uscente, anche sulle lastre sottili e sui coppi rastremati.
  function shell(lower,upper,finish){
    const [material,color]=palette[finish]
    const vertices=[...lower,...upper].map(([u,v,t])=>({x:(u-.5)*w,y:(v-.5)*d,z:z+t*h}))
    const n=lower.length,ring=lower.map((_,i)=>i)
    const faces=[ring.slice().reverse(),ring.map(i=>n+i),...ring.map(i=>{
      const j=(i+1)%n
      return [i,j,j+n,i+n]
    })]
    items.push({id:id(),label:model.name,kind:'mesh',vertices,faces,material,color})
  }
  const layer=(base,t,m)=>shell(base,base.map(([x,y,a])=>[x,y,a+t]),m)
  const box=(x,y,a,l,p,t,m)=>layer(rect(x,y,l,p).map(v=>[...v,a]),t,m)
  const side=(poly,x,width,m)=>shell(poly.map(([y,a])=>[x,y,a]),poly.map(([y,a])=>[x+width,y,a]),m)
  function strip(poly,x,width,y0,y1,z0,z1,depth,m,back=1,front=1){
    const section=(y,base,k)=>poly.map(([u,t])=>[x+width*(.5+(u-.5)*k),y,base+depth*t*k])
    shell(section(y1,z1,front),section(y0,z0,back),m)
  }
  builders.get(key)({...values,box,layer,side,strip})
  return {name:model.name,items}
}

// Sezioni nel piano XZ. Il canale resta vuoto sia nel coppo singolo
// sia nel manto completo. La luce interna segue la rastremazione esterna.
function arc(radius,height,steps){
  return Array.from({length:steps+1},(_,i)=>{
    const a=Math.PI*i/steps
    return [.5-radius*Math.cos(a),height*Math.sin(a)]
  })
}
const coppo=(steps=12)=>[...arc(.42,.82,steps),...arc(.5,1,steps).reverse()]
const channel=poly=>poly.map(([x,t])=>[x,1-t]).reverse()
const portoghese=[[0,0],[.5,0],[.59,.48],[.7,.73],[.8,.73],[.91,.48],[.97,0],[1,0],
  [1,.25],[.96,.68],[.85,.94],[.75,1],[.63,.93],[.54,.72],[.46,.22],[.07,.22],[.07,.36],[0,.36]]
const marsigliese=[[0,0],[1,0],[1,.85],[.91,.85],[.86,.33],[.6,.33],[.54,1],[.46,1],[.4,.33],[.14,.33],[.09,.85],[0,.85]]
const romana=[[0,0],[1,0],[1,1],[.92,1],[.88,.18],[.12,.18],[.08,1],[0,1]]
const lamiera=[[0,0],[1,0],[1,1],[.93,1],[.93,.84],[.96,.84],[.96,.15],[0,.15]]

// Una o due falde. Il colmo occupa una fascia propria e non si somma
// alle estremità delle lastre nel computo dei volumi.
function falde({d,h,s,n,strip,side,layer},capanna,clay){
  const soletta=s/h,manto=Math.min((1-soletta)*.24,(clay ? .085 : .05)/h)
  const rise=1-soletta-manto
  const ridge=capanna?Math.min(.06,.12/d):0
  const base=y=>rise*(capanna?1-2*Math.abs(.5-y):1-y)
  const cover=y=>base(y)+soletta
  for(const [a,b] of capanna?[[0,.5],[.5,1]]:[[0,1]]){
    layer(rect(0,a,1,b-a).map(([x,y])=>[x,y,base(y)]),soletta,'legno')
    const lo=a===0?0:a+ridge,hi=b===1?1:b-ridge
    const pad=clay?manto*.16:0
    if(clay)layer(rect(0,lo,1,hi-lo).map(([x,y])=>[x,y,cover(y)]),pad,'ombra')
    each(n,i=>{
      const mat=clay?terra(i):i%2?'zinco':'scuro'
      strip(clay?coppo(6):lamiera,i/n,1/n,lo,hi,cover(lo)+pad,cover(hi)+pad,manto-pad,mat)
    })
  }
  if(capanna){
    const a=.5-ridge,b=.5+ridge
    const lower=[[a,cover(a)],[.5,cover(.5)],[b,cover(b)]]
    const upper=clay?arc(.5,1,8).map(([u,t])=>[a+2*ridge*u,cover(a)+manto+t*(cover(.5)-cover(a))]):
      lower.map(([y,t])=>[y,t+manto])
    side([...lower,...upper.reverse()],0,1,clay?'ombra':'scuro')
  }
}
add(roof,'monofalda','Tetto a falda singola in lamiera aggraffata',5,3.8,1.15,
  p=>falde(p,false,false),['Lastre',8,2,24],.14,2.8)
add(roof,'capanna-lastre','Tetto a capanna con lastre metalliche',6.6,4.8,1.55,
  p=>falde(p,true,false),['Lastre per falda',9,2,24],.16,2.8)
add(roof,'capanna-coppi','Tetto a capanna con coppi e colmo',5.4,4.2,1.4,
  p=>falde(p,true,true),['Coppi per falda',20,4,28],.16,2.8)

add(roof,'padiglione','Tetto a padiglione con quattro falde in cotto',7.4,5,1.65,({w,d,h,s,n,layer})=>{
  const t=s/h,m=Math.min(.06/h,(1-t)*.2),rise=1-t-m
  // Pendenza uguale sulle quattro falde. Il colmo segue il lato lungo,
  // oppure diventa un vertice unico se la pianta è quadrata.
  const eaves=rect(0,0,1,1)
  const dx=w>d+1e-6?1-d/w:0,dy=d>w+1e-6?1-w/d:0
  function point(i,r,lift){
    const [x,y]=eaves[i]
    return [x+(.5-x)*(1-dx)*r,y+(.5-y)*(1-dy)*r,lift+r*rise]
  }
  each(4,i=>{
    const j=(i+1)%4
    function band(lo,hi,lift){
      const a=point(i,hi,lift),b=point(j,hi,lift)
      const polygon=[point(i,lo,lift),point(j,lo,lift),b]
      if(a[0]!==b[0]||a[1]!==b[1])polygon.push(a)
      return polygon
    }
    layer(band(0,1,0),t,'legno')
    each(n,k=>layer(band(k/n,(k+1)/n,t),m,terra(k)))
  })
},['Corsi per falda',6,2,12],.16,2.8)

function frame(box,x,y,a,dx,dy,t,finish){
  for(const side of [0,1]){
    box(x,y+side*(1-2*y-dy),a,1-2*x,dy,t,finish)
    box(x+side*(1-2*x-dx),y+dy,a,dx,1-2*y-2*dy,t,finish)
  }
}
add(roof,'piano','Tetto piano con parapetto e copertina',6,4,1.3,({w,d,h,s,box})=>{
  const slab=s/h,cap=Math.min(.055/h,(1-slab)*.2)
  box(0,0,0,1,1,slab,'cemento')
  frame(box,.02/w,.02/d,slab,.16/w,.16/d,1-slab-cap,'bianco')
  frame(box,0,0,1-cap,.2/w,.2/d,cap,'pietra')
},null,.2,2.8)
add(roof,'verde','Tetto verde con fascia perimetrale in ghiaia',5,4,.56,({w,d,n,box})=>{
  const x=.25/w,y=.25/d
  box(0,0,0,1,1,.43,'cemento')
  frame(box,0,0,.43,.06/w,.06/d,.57,'scuro')
  frame(box,.06/w,.06/d,.43,.19/w,.19/d,.44,'pietra')
  each(n,i=>box(x+i*(1-2*x)/n,y,.43,(1-2*x)/n,1-2*y,.52,i%2?'prato':'verde'))
},['Fasce di verde',5,2,12],null,2.8)

add(roof,'pensilina-vetro','Pensilina vetrata con tiranti in acciaio',2.4,1.25,.78,({w,d,h,n,box,side})=>{
  const mount=.036/d,t=Math.min(.15,.06/h),r=Math.min(.04/w,.4/(n+1))
  const pitch=y=>.22*(1-y)
  const pane=(1-(n+1)*r)/n
  box(0,0,0,1,mount,1,'telaio')
  function rail(x,width,start,height,mat){
    side([[mount,pitch(mount)+start],[1,start],[1,start+height],[mount,pitch(mount)+start+height]],x,width,mat)
  }
  each(n+1,i=>{
    const x=i*(pane+r)
    rail(x,r,0,t,'telaio')
    if(i<n)rail(x+r,pane,.35*t,.3*t,'vetro')
    if(i!==0&&i!==n)return
    const a=.86,b=.9,p=pitch(a)+t
    side([[a,p],[b,pitch(b)+t],[b,p+.07],[a,p+.07]],x,r,'acciaio')
    side([[mount,.89],[a,p+.02],[a,p+.05],[mount,.92]],x+.3*r,.4*r,'acciaio')
  })
},['Pannelli in vetro',3,1,8],null,2.35)

add(tiles,'coppo','Coppo conico di coperta',.19,.45,.085,({strip})=>{
  strip(coppo(),0,1,0,1,0,0,1,'cotto',.76)
})
add(tiles,'coppo-canale','Coppo di canale rovesciato',.2,.46,.085,({strip})=>{
  strip(channel(coppo()),0,1,0,1,0,0,1,'ombra',1,.76)
})
add(tiles,'coppo-colmo','Coppo di colmo con sormonto',.27,.45,.13,({strip})=>{
  strip(coppo(),.05,.9,0,.84,0,0,.9,'cotto')
  strip(coppo(),0,1,.84,1,0,0,1,'terra')
})
add(tiles,'embrice','Tegola romana a embrice',.32,.46,.055,({strip})=>{
  strip(romana,0,1,0,1,0,0,1,'terra',.84)
})
add(tiles,'coda-castoro','Tegola piana a coda di castoro',.18,.38,.018,({layer})=>{
  const nose=arc(.5,.23,12).map(([x,y])=>[x,.77+y,0])
  layer([[0,0,0],[1,0,0],...nose.reverse()],1,'cotto')
})
for(const [key,name,profile,h] of [
  ['portoghese','portoghese',portoghese,.07],
  ['marsigliese','marsigliese',marsigliese,.045]
]){
  add(tiles,'tegola-'+key,'Tegola '+name,.25,.42,h,({strip})=>{
    strip(profile,0,1,0,1,0,0,1,'cotto')
  })
  add(tiles,'modulo-'+key,'Modulo di tegole a profilo '+name,1.25,.84,h,({strip,n})=>{
    each(2,j=>each(n,i=>strip(profile,i/n,1/n,j/2,(j+1)/2,0,0,1,terra(i+j))))
  },['Tegole per fila',5,2,12])
}
add(tiles,'modulo-coppi','Modulo di coppi a canale e coperta',1.44,.9,.16,({strip,n})=>{
  const top=coppo(8),bottom=channel(top)
  // Le coperte cavalcano i giunti fra due canali. Il bordo interno
  // di ciascuna coperta appoggia sulla curva del pezzo sottostante.
  const [offset,z]=bottom.at(-3),span=offset/.42
  each(2,j=>each(n,i=>{
    strip(bottom,i/n,1/n,j/2,(j+1)/2,0,0,.5,'ombra')
    if(i>0)strip(top,(i-span/2)/n,span/n,j/2,(j+1)/2,z/2,z/2,1-z/2,terra(i+j))
  }))
},['Canali per fila',6,2,10])
