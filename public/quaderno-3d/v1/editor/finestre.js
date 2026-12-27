// Un modello di libreria e un vano nel muro condividono la stessa geometria.
// Nel file del disegno bastano la chiave e le misure, senza solidi separati.
const steel='metallo',oak='rovere',wood='noce',white='intonaco',glass='vetro'
export const coloriInfissi={
  metallo:'#536775',rovere:'#d6aa73',noce:'#975f39',intonaco:'#efece5',
  vetro:'#98cbd9',grafite:'#293842'
}
export const finestre=new Map()
for(const [code,name,cols,rows,mat,w,h] of [
  ['anta','Finestra a un battente',1,1,wood,.75,1.3],
  ['due','Finestra a due battenti',2,1,white,1.3,1.35],
  ['tre','Finestra a tre battenti',3,1,oak,1.8,1.4],
  ['inglese','Finestra inglesina',4,3,white,1.5,1.4],
  ['luce','Finestra con sopraluce',2,2,wood,1.3,1.7],
  ['nastro','Finestra a nastro',5,1,steel,4,.72],
  ['officina','Vetrata industriale',6,4,steel,5.4,3.8],
  ['facciata','Facciata continua a montanti',4,2,'grafite',5.6,5.8],
  ['vasistas','Vasistas con bracci laterali',1,1,white,.85,.58]
]){
  const key='ed-finestra-'+code,d=code==='vasistas'?.36:.14
  const z=['officina','facciata'].includes(code)?0:.9
  finestre.set(key,{key,name,cols,rows,mat,w,d,h,z})
}

export function finestraNelMuro(key,{w,h,d,z}){
  if(!finestre.has(key))throw Error('Scegli una finestra rettangolare.')
  return {w,h,sill:z,windowType:key,depth:d}
}

const each=(n,fn)=>{for(let i=0;i<n;i++)fn(i)}
const both=fn=>{fn(0);fn(1)}
export function frame(box,t,s,bottom,mat){
  both(i=>box(i*(1-t),0,0,t,.8,1,mat))
  box(t,0,1-s,1-2*t,.8,s,mat)
  if(bottom)box(t,0,0,1-2*t,.8,s,mat)
}
export function handle(box,x,base,dir){
  box(x-.012,.8,base-.024,.024,.13,.048,steel)
  box(x-(dir<0?.102:.012),.93,base-.008,.114,.07,.016,'grafite')
}
// Coordinate in frazioni di larghezza, profondità e altezza, dal basso.
export function partiFinestra(key,{box,side}){
  const {cols,rows,mat}=finestre.get(key)
  const t=.065/cols,s=.057/rows,span=(1-t)/cols
  frame(box,t,s,true,mat)
  each(cols,i=>{
    const x=t+span*i
    if(i)box(x-t,0,s,t,.8,1-2*s,mat)
    if(key==='ed-finestra-vasistas'){
      side([[0,s],[.075,s],[.99,1-s],[.915,1-s]],x,span-t,glass)
      both(j=>box(.067+j*.84,0,.66,.026,.81,.04,steel))
      box(.39,.91,.89,.22,.09,.04,steel)
      return
    }
    const step=key==='ed-finestra-luce'?.69:(1-s)/rows
    each(rows,j=>{
      if(j)box(x,.05,j*step,span-t,.75,s,mat)
      box(x,.22,j*step+s,span-t,.31,j===rows-1?1-2*s-j*step:step-s,glass)
    })
  })
  if(cols<=3)handle(box,cols===2?.5:1-Math.max(.013,t/2),.45,-1)
  else box(0,.8,0,1,.2,s,steel)
}

// Coordinate locali in metri lungo l'asse del muro, rispetto alla sua base.
// Il vetro è una superficie a due facce: un solo passaggio dei raggi di luce.
export function sezioniFinestra(o,H,block,pane){
  const X=u=>o.at+(u-.5)*o.w,Y=v=>(v-.5)*o.depth,Z=w=>o.sill+w*o.h
  function lastra(x,l,b,h,y,Ytop=y){
    const top=Math.min(H,h)
    if(top<=b+1e-7)return
    pane(X(x),X(x+l),b,top,Y(y),Y(y+(Ytop-y)*(top-b)/(h-b)))
  }
  partiFinestra(o.windowType,{
    box(x,y,z,l,p,s,mat){
      const b=Z(z),h=Z(z+s)
      if(mat===glass)return lastra(x,l,b,h,y+p/2)
      if(b+1e-7<Math.min(H,h))block(X(x),X(x+l),b,Math.min(H,h),Y(y),Y(y+p),mat)
    },
    // Vasistas: interpola l'inclinazione fino al piano di sezione.
    side([a,b,c,d],x,l){
      lastra(x,l,Z(a[1]),Z(c[1]),(a[0]+b[0])/2,(c[0]+d[0])/2)
    }
  })
}
