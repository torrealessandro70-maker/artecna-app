import {planeArea} from './kernel.js'
import {createExternal,layout} from './oggetto-esterno.js'
import {distance3} from './project.js'

// Ricostruisci una sola faccia modificabile solo per la triangolazione di
// un poligono semplice. Un foro, una piega o un vertice interno restano tali.
function contorno(vertices,faces,edges,used,area){
  if(edges.size>256||edges.size!==used.size||faces.length!==edges.size-2)return
  const next=new Map(edges.values())
  if(next.size!==edges.size)return
  const start=next.keys().next().value,loop=[]
  let k=start
  while(next.has(k)){
    loop.push(k)
    const b=next.get(k)
    next.delete(k)
    k=b
  }
  if(k!==start||next.size)return
  try{
    const totale=planeArea(loop.map(i=>vertices[i]))
    if(Math.abs(totale-area)<=1e-10*area)return loop
  }catch{ /* Contorno non piano o non semplice. Conserva le singole facce. */ }
}

// La chiave distingue anche materiali con lo stesso colore e retro diverso.
// onFaces riceve gli indici di origine e i cambi di verso in ordine di uscita.
export function partiSKP({name,vertices=[],faces=[],colors=[],paths=[],materialKeys=[]},onFaces){
  const label=String(name||'').replace(/\p{Cc}/gu,' ').trim().slice(0,70)||'SketchUp'
  const ranges=[],edges=new Map(),used=new Set(),byPoint=new Map()
  // La tolleranza coincide con quella del lettore dei solidi esterni. Gli
  // indici servono per i confronti, le coordinate restano in metri originali.
  const ids=vertices.map(({x,y,z},i)=>{
    const key=[x,y,z].map(v=>Math.round(v*1e8)).join(',')
    if(!byPoint.has(key))byPoint.set(key,i)
    return byPoint.get(key)
  })
  for(const ps of paths){
    if(ps.length<2||ps.some((p,i)=>i&&distance3(ps[i-1],p)<1e-6))
      throw Error('Il file SketchUp contiene una linea di lunghezza nulla o troppo corta.')
  }
  if(paths.length)ranges.push({name:label,f:0,end:0,t:0,stop:paths.length})
  let f=0,area=0
  let sheet=!paths.length&&faces.length>1&&faces.length<=254
  for(const [j,face] of faces.entries()){
    const loop=face.map(i=>ids[i])
    if(loop.length>256||loop.includes(undefined)||new Set(loop).size!==loop.length)
      throw Error('Il file SketchUp contiene una faccia non valida o troppo complessa.')
    area+=planeArea(face.map(i=>vertices[i]))
    if(face.length!==3||colors[j]!==colors[0]||materialKeys[j]!==materialKeys[0])sheet=false
    for(let i=0;i<loop.length;i++){
      const a=loop[i],b=loop[(i+1)%loop.length],key=a<b?a+':'+b:b+':'+a
      used.add(a)
      if(edges.get(key)?.[0]===a)sheet=false
      if(!edges.delete(key))edges.set(key,[a,b])
    }
    // Un architrave può condividere uno spigolo con due spalle. Non saldare
    // insieme i gusci consecutivi una volta accoppiati tutti i loro lati.
    if(!edges.size||j===faces.length-1){
      ranges.push({name:label,f,end:j+1,t:0,stop:0})
      f=j+1
    }
  }
  if(sheet&&ranges.length===1){
    const loop=contorno(vertices,faces,edges,used,area)
    if(loop){
      faces=[loop]
      ranges[0].end=1
    }
  }
  const source=layout({vertices,faces,colors,paths,ranges},'m','Z')
  // Tutte le istanze condividono l'origine SketchUp, anche in altezza.
  const faceMap=typeof onFaces==='function'?[]:null
  const result=createExternal({...source,origin:{x:0,y:0,z:0},faceMap})
  if(faceMap)for(const {item,indices,reversed} of faceMap)onFaces(item,indices,reversed)
  return result
}
