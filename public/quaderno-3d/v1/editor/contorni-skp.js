import {planeArea} from './kernel.js'

// I triangoli di UNA faccia forata hanno lo stesso materiale e piano.
// Rimuovi solo diagonali interne tra pezzi adiacenti, senza saldare gli
// oggetti separati né chiudere un foro. Mantieni i vertici del contorno.
export function ricomponi(faces,vertices){
  if(faces.length<8||faces.some(f=>f.length!==3))return faces
  const lati=new Map(),vicini=[]
  for(const [j,f] of faces.entries())for(let i=0;i<3;i++){
    const a=f[i],b=f[(i+1)%3]
    const prev=lati.get(b+':'+a)
    if(prev!==undefined)vicini.push([prev,j,b,a])
    else lati.set(a+':'+b,j)
  }
  const blocchi=faces.map((loop,i)=>({loop,ids:[i]}))
  for(const [i,j,a,b] of vicini){
    const l=blocchi[i],r=blocchi[j]
    if(l===r||l.loop.length+r.loop.length-2>128)continue
    const u=l.loop.indexOf(a),v=r.loop.indexOf(b)
    if(u<0||v<0||l.loop[(u+1)%l.loop.length]!==b||r.loop[(v+1)%r.loop.length]!==a)continue
    const loop=[...l.loop.slice(u+1),...l.loop.slice(0,u),...r.loop.slice(v+1),...r.loop.slice(0,v)]
    if(new Set(loop).size!==loop.length)continue
    const unione={loop,ids:l.ids.concat(r.ids)}
    for(const k of unione.ids)blocchi[k]=unione
  }
  const out=[],area=loop=>planeArea(loop.map(i=>vertices[i]))
  for(const {loop,ids} of new Set(blocchi)){
    if(ids.length>1){
      try{
        const attesa=ids.reduce((sum,k)=>sum+area(faces[k]),0)
        if(Math.abs(area(loop)-attesa)<=attesa*1e-8){out.push(loop);continue}
      }catch{ /* In caso di pieghe o contorni non semplici mantieni i triangoli. */ }
    }
    for(const k of ids)out.push(faces[k])
  }
  return out
}
