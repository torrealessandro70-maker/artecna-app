import {id} from './geometry.js'

// Dislivello = quota dell'ultima pedata meno quota di partenza.
// Il corrimano è sopra la quota di arrivo. Un pianerottolo conta come pedata.
export const modelliScale=[
  ['rettilinea','Scala rettilinea moderna in legno e vetro',1.1,4.35,16,.55,2],
  ['l','Scala a L con pianerottolo e vetro',3.1,3.35,17,1.4,1.4],
  ['u','Scala a U con pianerottolo',2.2,3.35,17,1.3,1.7],
  ['fazzoletti','Scala a U con gradini a fazzoletto',2.2,2.7,18,1.3,1.7],
  ['chiocciola','Scala a chiocciola in legno e acciaio',1.9,1.9,16,1,1]
].map(([key,name,w,d,n,minW,minD])=>({
  key:'sc-'+key,name,cat:'Scale',fields:[
    ['w','Larghezza',w,minW,key==='rettilinea'?4:6],
    ['d','Profondità',d,minD,key==='chiocciola'?6:12],
    ['h','Dislivello',2.85,1,6],
    ['n','Gradini',n,key==='fazzoletti'?10:8,28],
    ['z','Quota di base',0,0,15]
  ]
}))
const swatches={rovere:'#ce9c63',noce:'#956347',metallo:'#374856',vetro:'#9dcdd5',cemento:'#adb5bc'}
const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const rect=(x,y,w,d)=>[[x,y],[x+w,y],[x+w,y+d],[x,y+d]]
const steel='metallo',glass='vetro'
const sign=points=>points.reduce((s,[x,y],i)=>{
  const [u,v]=points[(i+1)%points.length]
  return s+x*v-y*u
},0)

export function creaScala(key,params={}){
  const model=modelliScale.find(m=>m.key===key)
  if(!model)throw Error('Modello di scala sconosciuto.')
  const dimensions={}
  for(const [field,title,initial,min,max] of model.fields){
    const value=params[field]===undefined?initial:params[field]
    if(!Number.isFinite(value)||value<min||value>max||field==='n'&&!Number.isInteger(value))
      throw Error('Verifica '+title.toLowerCase()+' della scala.')
    dimensions[field]=value
  }
  const {w,d,h,n,z}=dimensions
  const items=[],name=model.name,flip=params.mirror===true
  const rise=h/n,thick=Math.min(.063,rise*.6),rail=.96
  const wood=key==='sc-chiocciola'?'noce':'rovere'
  const xy=([x,y])=>({x:(x-w/2)*(flip?-1:1),y:y-d/2})
  const xyz=([x,y,a])=>({...xy([x,y]),z:z+a})
  function part(shape,material){
    const item={id:id(),label:name,color:swatches[material],material,...shape}
    if(material===glass)item.display={mode:'transparent',opacity:38}
    items.push(item)
  }
  function mesh(vertices,faces,material){
    if(flip)for(const f of faces)f.reverse()
    part({kind:'mesh',vertices:vertices.map(xyz),faces},material)
  }
  // Estrusione di un contorno orientato in un piano locale.
  function profile(poly,lower,upper,material){
    if(sign(poly)<0)poly=poly.slice().reverse()
    const size=poly.length,indices=seq(size,i=>i)
    mesh([...poly.map(lower),...poly.map(upper)],[
      indices.slice().reverse(),indices.map(i=>i+size),
      ...indices.map(i=>{const j=(i+1)%size;return [i,j,j+size,i+size]})
    ],material)
  }
  function slab(poly,base,height,material){
    const layer=t=>p=>[...p,t]
    if(height<.02)return profile(poly,layer(base),layer(base+height),material)
    const points=poly.map(xy)
    if((sign(poly)<0)!==flip)points.reverse()
    part({kind:'solid',points,h:height,z:z+base},material)
  }
  const tread=(poly,level)=>slab(poly,level*rise-thick,thick,wood)
  // Ascissa lungo la rampa, ordinata verso l'interno del parapetto.
  const frame=(x,y,ux,uy)=>(s,t)=>[x+ux*s-uy*t,y+uy*s+ux*t]
  function side(pos,poly,offset,depth,material){
    const layer=t=>([s,a])=>[...pos(s,t),a]
    profile(poly,layer(offset+depth),layer(offset),material)
  }
  // Il bordo inferiore del vetro segue le pedate. Quello superiore e
  // il corrimano seguono invece la retta tra i due estremi della rampa.
  function guard(pos,bottom,a,b){
    const length=bottom.at(-1)[0],lo=a+rail,hi=b+rail
    side(pos,[...bottom,[length,hi],[0,lo]],.012,.014,glass)
    side(pos,[[0,lo],[length,hi],[length,hi+.04],[0,lo+.04]],0,.038,steel)
  }
  function flight(pos,width,length,first,count){
    const pitch=length/count
    const steps=[]
    for(let i=0;i<count;i++){
      const left=i*pitch,right=(i+1)*pitch,level=first+i+1
      tread([pos(left,0),pos(right,0),pos(right,width),pos(left,width)],level)
      steps.push([left,level*rise],[right,level*rise])
    }
    const start=first*rise,end=(first+count)*rise
    const beam=Math.min(.075,width*.075)
    const top=steps.map(([s,a])=>[s,a-thick])
    const stringer=[[0,start],[pitch,start],[length,end-rise],...top.reverse()]
    for(const offset of [width*.15,width*.85-beam])side(pos,stringer,offset,beam,steel)
    guard(pos,steps,start,end)
  }
  function landing(width,depth,level){
    const a=level*rise
    tread(rect(0,0,width,depth),level)
    const cap=Math.min(.12,rise-thick)
    slab(rect(0,0,width,depth),a-thick-cap,cap,steel)
    for(const x of [.05,width-.12])slab(rect(x,.05,.07,.07),0,a-thick-cap,steel)
    const edge=(pos,len,base,finish)=>guard(pos,[[0,a],[len,a]],base,finish)
    edge(frame(0,depth,0,-1),depth-.038,a-rise,a)
    edge(frame(0,0,1,0),key==='sc-l'?width:width-.038,a,a)
    if(key!=='sc-l')edge(frame(width,0,0,1),depth,a,a)
  }
  function winders(depth,first){
    // Sei settori da 30° in una curva di 180°. I raggi incontrano
    // il rettangolo esterno, includendo i due spigoli nelle pedate.
    const ray=(i,inner=false)=>{
      const theta=i*Math.PI/6,dx=-Math.cos(theta),dy=-Math.sin(theta)
      const r=inner?.1:1/Math.max(Math.abs(dx),Math.abs(dy))
      return [w/2*(1+r*dx),depth*(1+r*dy)]
    }
    for(let i=0;i<6;i++){
      const level=first+i+1
      const corner=i===1||i===4?[ray(i+.5)]:[]
      const poly=[ray(i,true),ray(i),...corner,ray(i+1),ray(i+1,true)]
      slab(poly,0,level*rise-thick,'cemento')
      tread(poly,level)
    }
    const cut=1/Math.sqrt(3),a=first*rise
    const segment=(pos,len,pivots,levels,start,end)=>{
      const splits=[0,...pivots,len]
      const bottom=levels.flatMap((k,i)=>[[splits[i],a+k*rise],[splits[i+1],a+k*rise]])
      guard(pos,bottom,a+start*rise,a+end*rise)
    }
    segment(frame(0,depth,0,-1),depth-.038,[cut*depth],[1,2],0,1.5)
    segment(frame(0,0,1,0),w-.038,[(1-cut)*w/2,w/2,(1+cut)*w/2],[2,3,4,5],1.5,4.5)
    segment(frame(w,0,0,1),depth,[(1-cut)*depth],[5,6],4.5,6)
  }
  function spiral(){
    const theta=i=>Math.PI*2*i/n
    const center=Math.min(w,d)*.05
    const core=i=>[w/2+center*Math.cos(theta(i)),d/2+center*Math.sin(theta(i))]
    const ellipse=(i,r=1)=>[w/2*(1+r*Math.cos(theta(i))),d/2*(1+r*Math.sin(theta(i)))]
    slab(seq(n,core),0,h+rail+.04,steel)
    for(let i=0;i<n;i++){
      // I punti cardinali garantiscono l'ingombro esatto anche con n dispari.
      const arc=new Set([i,i+.5,i+1])
      for(const k of [1,2,3])if(i<k*n/4&&k*n/4<i+1)arc.add(k*n/4)
      tread([core(i),...Array.from(arc).sort((a,b)=>a-b).map(k=>ellipse(k)),core(i+1)],i+1)
      const [x,y]=ellipse(i+.5,.9)
      slab(rect(x-.012,y-.012,.024,.024),(i+1)*rise,rail-rise/2,steel)
    }
    // Corrimano elicoidale continuo. Le fasce curve sono triangolate
    // perché quattro punti consecutivi non sono necessariamente complanari.
    const vertices=[],faces=[[3,2,1,0]]
    for(let i=0;i<=2*n;i++){
      const a=i/2*rise+rail,inner=ellipse(i/2,.87),outer=ellipse(i/2,.93)
      vertices.push([...inner,a],[...inner,a+.04],[...outer,a+.04],[...outer,a])
      if(i)for(let k=0;k<4;k++){
        const s=(i-1)*4,p=s+k,q=s+(k+1)%4
        faces.push([p,q,q+4],[p,q+4,p+4])
      }
    }
    faces.push(seq(4,k=>8*n+k))
    mesh(vertices,faces,steel)
  }
  if(key==='sc-chiocciola')spiral()
  else if(key==='sc-rettilinea')flight(frame(0,d,0,-1),w,d,0,n)
  else{
    const elbow=key==='sc-l',fan=key==='sc-fazzoletti'
    const width=elbow?Math.min(w,d)*.33:w*.45
    const depth=elbow?width:Math.min(w/2,d*.44)
    const run1=d-depth,run2=elbow?w-width:run1
    const count=n-(fan?6:1)
    const first=Math.max(2,Math.min(count-2,Math.round(count*run1/(run1+run2))))
    const last=count-first
    flight(frame(0,d,0,-1),width,run1,0,first)
    if(fan)winders(depth,first)
    else landing(elbow?width:w,depth,first+1)
    flight(elbow?frame(width,0,1,0):frame(w,depth,0,1),width,run2,n-last,last)
  }
  return {name,items}
}
