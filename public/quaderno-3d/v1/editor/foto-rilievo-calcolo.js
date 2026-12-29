import {makeRoom} from './geometry.js'
import {check,pointsOf,transform} from './project.js'
import {syncStoreys} from './livelli.js'

const fail=message=>{throw Error(message)}
const clamp=(x,low,high)=>Math.min(high,Math.max(low,x))
const valid=(x,low,high)=>Number.isFinite(x)&&x>=low&&x<=high
const cross=(p,q,r)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x)

// Omografia dal rettangolo unitario alla foto. I lati opposti sul piano
// reale sono paralleli anche quando nella foto convergono.
export function prospettiva(quad){
  if(quad.length!==4||quad.some((p,i)=>!(cross(p,quad[(i+1)%4],quad[(i+2)%4])>.01)))
    fail('Disponi A, B, C e D in senso orario, senza incrociare i lati.')
  const [A,B,C,D]=quad
  const x1=B.x-C.x,x2=D.x-C.x,x3=A.x-B.x+C.x-D.x
  const y1=B.y-C.y,y2=D.y-C.y,y3=A.y-B.y+C.y-D.y
  const den=x1*y2-x2*y1
  const g=(x3*y2-x2*y3)/den,h=(x1*y3-x3*y1)/den
  const a=B.x*(1+g)-A.x,b=D.x*(1+h)-A.x,c=A.x
  const d=B.y*(1+g)-A.y,e=D.y*(1+h)-A.y,f=A.y
  const direct=[a,b,c,d,e,f,g,h,1]
  const inverse=[e-f*h,c*h-b,b*f-c*e,f*g-d,a-c*g,c*d-a*f,d*h-e*g,b*g-a*h,a*e-b*d]
  if(![...direct,...inverse].every(Number.isFinite))fail('Controlla i quattro angoli della superficie.')
  return {direct,inverse}
}
export function proietta([a,b,c,d,e,f,g,h,k],x,y){
  const u=g*x+h*y+k
  return {x:(a*x+b*y+c)/u,y:(d*x+e*y+f)/u}
}

// Le colonne dell'omografia, depurate dai parametri interni della camera,
// danno il rapporto dei due lati. La misura assoluta arriva sempre dal
// rilievo. Centro ottico e focale sono ipotesi, non dati EXIF affidabili.
export function proporzione(quad,width,height,focale=26){
  const [a,b,,d,e,,g,h]=prospettiva(quad).direct
  const x=a-g*width/2,y=d-g*height/2,X=b-h*width/2,Y=e-h*height/2
  const size=Math.max(width,height),ff=-(x*X+y*Y)/(g*h)
  const auto=Math.abs(g*h)>1e-5&&valid(ff,.04*size*size,9*size*size)
  if(!auto&&!valid(focale,10,140))fail('Indica la focale equivalente tra 10 e 140 mm.')
  const f=auto?Math.sqrt(ff):size*focale/36
  const l=Math.hypot(x,y,f*g),p=Math.hypot(X,Y,f*h)
  const cos=Math.abs((x*X+y*Y+f*f*g*h)/(l*p))
  if(cos>.25||!valid(p/l,.01,100))fail('Prospettiva incerta. Correggi gli angoli oppure digita le misure rilevate.')
  return {ratio:p/l,auto,focale:f*36/size}
}

const brightness=(data,k)=>(data[k]*3+data[k+1]*6+data[k+2])*.1
// Segmentazione locale per colore e discontinuità di luce. La coda contiene
// ogni pixel al massimo una volta. I pixel estranei al quadrilatero saranno
// esclusi dall'omografia anche se connessi alla superficie campionata.
export function superficieFoto({width:W,height:H,data},point,soglia=42){
  if(!data||data.length!==4*W*H||W*H>4000000||!valid(soglia,1,160))fail('Controlla dimensione della foto e tolleranza.')
  const x=clamp(Math.round(point.x),0,W-1),y=clamp(Math.round(point.y),0,H-1)
  const seed=W*y+x,N=W*H
  const mask=new Uint8Array(N),queue=new Int32Array(N)
  let r=0,g=0,b=0,count=0
  for(let j=Math.max(0,y-1);j<=Math.min(H-1,y+1);j++)
    for(let i=Math.max(0,x-1);i<=Math.min(W-1,x+1);i++){
      const k=(i+j*W)*4
      r+=data[k];g+=data[k+1];b+=data[k+2];count++
    }
  r/=count;g/=count;b/=count
  let read=0,end=1
  queue[0]=seed;mask[seed]=1
  const threshold=3*soglia*soglia
  function visita(i,lum){
    if(mask[i])return
    const j=i*4,dr=data[j]-r,dg=data[j+1]-g,db=data[j+2]-b
    const gray=(dr+dg+db)/3
    if(dr*dr+dg*dg+db*db-2*gray*gray>threshold||
      Math.abs(brightness(data,j)-lum)>soglia*1.6)return
    queue[end++]=i;mask[i]=1
  }
  while(read<end){
    const i=queue[read++],lum=brightness(data,i*4),u=i%W
    if(u)visita(i-1,lum)
    if(u<W-1)visita(i+1,lum)
    if(i>=W)visita(i-W,lum)
    if(i<N-W)visita(i+W,lum)
  }
  return {mask,fraction:end/N}
}
export function rettangoloBase(W,H,parete=false){
  return (parete?[[.18,.13],[.82,.13],[.82,.78],[.18,.78]]:
    [[.26,.55],[.74,.55],[.94,.94],[.06,.94]]).map(([x,y])=>({x:x*W,y:y*H}))
}
// Regressione sui due margini della zona trovata. Escludiamo le righe
// troppo corte e i pochi pixel estremi che possono essere ombre o fughe.
export function angoliFoto(image,seed,tolerance,wall=false){
  const {width:W,height:H}=image
  const {mask,fraction}=superficieFoto(image,seed,tolerance)
  const fallback={points:rettangoloBase(W,H,wall),mask,found:false}
  if(fraction<.02||fraction>.91)return fallback
  const rows=[]
  for(let y=0;y<H;y++){
    let left=0,right=W-1
    while(left<W&&!mask[y*W+left])left++
    while(right>=0&&!mask[y*W+right])right--
    if(right-left>W*.09)rows.push({y,left,right})
  }
  if(rows.length<Math.max(4,H*.08))return fallback
  const a=rows[0].y,b=rows.at(-1).y
  const Y=rows.reduce((s,r)=>s+r.y,0)/rows.length
  const variance=rows.reduce((s,r)=>s+(r.y-Y)**2,0)
  function side(k,y){
    const X=rows.reduce((s,r)=>s+r[k],0)/rows.length
    const m=rows.reduce((s,r)=>s+(r.y-Y)*(r[k]-X),0)/variance
    return {x:clamp(X+m*(y-Y),0,W-1),y}
  }
  const points=[side('left',a),side('right',a),side('right',b),side('left',b)]
  if(points[1].x-points[0].x<W*.05||points[2].x-points[3].x<W*.05)return fallback
  return {mask,points,found:true}
}

export function pennello(mask,W,H,start,end,radius,value){
  const n=Math.max(1,Math.ceil(Math.hypot(end.x-start.x,end.y-start.y)/Math.max(1,radius*.45)))
  for(let j=0;j<=n;j++){
    const x=start.x+(end.x-start.x)*j/n,y=start.y+(end.y-start.y)*j/n
    for(let v=Math.max(0,Math.ceil(y-radius));v<=Math.min(H-1,y+radius);v++){
      const d=Math.sqrt(Math.max(0,radius*radius-(v-y)**2))
      const a=Math.max(0,Math.ceil(x-d)),b=Math.min(W-1,Math.floor(x+d))
      mask.fill(value,v*W+a,v*W+b+1)
    }
  }
}

export function simulaFoto(image,texture,quad,mask,opacity=.92){
  const {width:W,height:H,data}=image
  const {width:w,height:h,data:pixels}=texture
  if(mask.length!==W*H||!valid(opacity,0,1)||!w||!h)fail('Controlla la superficie della simulazione.')
  const out=new Uint8ClampedArray(data)
  const [a,b,c,d,e,f,g,j,k]=prospettiva(quad).inverse
  const minX=Math.max(0,Math.floor(Math.min(...quad.map(p=>p.x))))
  const minY=Math.max(0,Math.floor(Math.min(...quad.map(p=>p.y))))
  const maxX=Math.min(W,Math.ceil(Math.max(...quad.map(p=>p.x))))
  const maxY=Math.min(H,Math.ceil(Math.max(...quad.map(p=>p.y))))
  const ids=new Int32Array(W*H)
  let count=0,total=0
  for(let y=minY;y<maxY;y++)for(let x=minX;x<maxX;x++){
    const i=y*W+x
    if(!mask[i])continue
    const t=g*(x+.5)+j*(y+.5)+k
    const u=(a*(x+.5)+b*(y+.5)+c)/t,v=(d*(x+.5)+e*(y+.5)+f)/t
    if(!(u>=0&&u<1&&v>=0&&v<1))continue
    ids[i]=1+4*(Math.floor(u*w)+w*Math.floor(v*h))
    count++;total+=brightness(data,4*i)
  }
  if(!count)fail('La maschera è vuota. Tocca Riempi o aggiungi una zona col pennello.')
  const mean=total/count
  for(let i=0;i<ids.length;i++)if(ids[i]){
    const p=i*4,q=ids[i]-1
    const light=clamp((brightness(data,p)+12)/(mean+12),.14,2)
    for(let n=0;n<3;n++)out[p+n]=data[p+n]*(1-opacity)+pixels[q+n]*light*opacity
  }
  return out
}

export function posizioneFoto(scene){
  let x=-Infinity
  for(const item of scene.items)for(const p of pointsOf(item))x=Math.max(x,p.x+(item.t||0)/2)
  return {x:Number.isFinite(x)?Math.ceil(x+1):0,y:0}
}
export function stanzaFoto(scene,{width,depth,height,thickness,x=0,y=0,angle=0,wall=false,coating}){
  if(!valid(width,.3,100)||!valid(depth,.3,100)||!valid(height,.3,20)||!valid(thickness,.04,.8))
    fail('Verifica larghezza, profondità e altezza. Lo spessore dev’essere tra 4 e 80 cm.')
  if(!valid(angle,-360,360)||!valid(x,-200,200)||!valid(y,-200,200))fail('Verifica la posizione e la rotazione della stanza.')
  const items=makeRoom({x:0,y:0},{x:width,y:depth},height,thickness)
  transform(items,{x,y,angle:angle*Math.PI/180,origin:{x:0,y:0}})
  if(coating){
    const {color,material,finish}=coating
    const value={color,material,...(finish?{finish:{...finish}}:{})}
    if(wall)items[1].coatings={'side+':value}
    else Object.assign(items[0],value)
  }
  const next=syncStoreys({...scene,items:[...scene.items,...items]})
  const problem=check(next)
  if(problem)fail(problem)
  return {next,ids:items.map(i=>i.id)}
}

// I soli esempi etichettati sono le pennellate Aggiungi (+1) ed Escludi
// (-1). Il modello viene stimato a ogni richiesta e vive per una foto.
export function esempiSufficienti(labels){
  let positive=0,negative=0
  for(let i=0;i<labels.length;i++){
    if(labels[i]===1)positive++
    else if(labels[i]===-1)negative++
    if(positive>=8&&negative>=8)return true
  }
  return false
}
export function imparaMaschera({width:W,height:H,data},labels,mask){
  const n=W*H
  if(n>4000000||data.length!==n*4||labels.length!==n||mask.length!==n||!esempiSufficienti(labels))
    fail('Traccia almeno una pennellata con Aggiungi e una con Escludi.')
  const features=new Float64Array(4)
  function descrivi(i){
    const j=i*4,x=i%W
    const l=brightness(data,j)
    features[0]=l
    features[1]=data[j]-data[j+1]
    features[2]=data[j+2]-data[j+1]
    const dx=Math.abs(l-brightness(data,x===0?j:j-4))+Math.abs(l-brightness(data,x===W-1?j:j+4))
    const dy=Math.abs(l-brightness(data,i<W?j:j-W*4))+Math.abs(l-brightness(data,i>=n-W?j:j+W*4))
    features[3]=(dx+dy)/4
  }
  // Naive Bayes gaussiano a priori bilanciati. Una pennellata più lunga
  // non deve far prevalere una classe solo perché contiene più pixel.
  const classe=()=>({count:0,mean:new Float64Array(4),variance:new Float64Array(4)})
  const yes=classe(),no=classe()
  for(let i=0;i<n;i++)if(labels[i]){
    descrivi(i)
    const s=labels[i]===1?yes:no
    s.count++
    for(let k=0;k<4;k++){
      s.mean[k]+=features[k]
      s.variance[k]+=features[k]**2
    }
  }
  const floor=[225,81,81,36]
  for(const s of [yes,no]){
    s.bias=0
    for(let k=0;k<4;k++){
      s.mean[k]/=s.count
      const variance=Math.max(floor[k],s.variance[k]/s.count-s.mean[k]**2)
      s.bias+=Math.log(variance)
      s.variance[k]=variance
    }
  }
  let separation=0
  for(let k=0;k<4;k++){
    const a=yes.variance[k],b=no.variance[k]
    separation+=(yes.mean[k]-no.mean[k])**2/(a+b)+(a-b)**2/(a*b)
  }
  if(separation<.18)fail('I campioni sono troppo simili. Ripassa colori o trame più distinti con i due pennelli.')
  function distanza(s){
    let d=0
    for(let k=0;k<4;k++)d+=(features[k]-s.mean[k])**2/s.variance[k]
    return d
  }
  const result=mask.slice()
  let changed=0
  for(let i=0;i<n;i++){
    if(labels[i])result[i]=labels[i]===1?1:0
    else{
      descrivi(i)
      const a=distanza(yes),b=distanza(no),diff=b+no.bias-a-yes.bias
      // Conserva i pixel incerti o distanti da entrambe le classi.
      if(Math.min(a,b)<36&&Math.abs(diff)>2.2)result[i]=diff>0?1:0
    }
    if(result[i]!==mask[i])changed++
  }
  return {mask:result,changed}
}
