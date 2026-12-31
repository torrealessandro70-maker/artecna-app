import {Vector2,ShapeUtils} from '../vendor/three.triangulation.min.js'
import {boolean,faceNormal,meshStats,planeArea} from './kernel.js'

const axes=['x','y','z']
const area=ps=>Math.abs(ShapeUtils.area(ps))
const coincide=(a,b)=>a>0&&Math.abs(a-b)<Math.max(1e-12,a*1e-6)
function errore(){
  throw Error('Non riesco a ricostruire il contorno o i fori di una superficie SketchUp.')
}

function triangola(flat,loops){
  const netta=area(flat[0])-flat.slice(1).reduce((a,r)=>a+area(r),0)
  const ids=loops.flat(),ps=flat.flat()
  // Earcut può emettere un triangolo nullo fra tre punti allineati.
  const triangles=ShapeUtils.triangulateShape(flat[0],flat.slice(1)).filter(t=>area(t.map(i=>ps[i]))>1e-14)
  const somma=triangles.reduce((s,t)=>s+area(t.map(i=>ps[i])),0)
  if(!triangles.length||!coincide(netta,somma))return null
  const inverti=ShapeUtils.area(flat[0])<0
  return triangles.map(t=>(inverti?t.reverse():t).map(i=>ids[i]))
}

// Se un vertice di una lamiera tocca il lato opposto, il contorno passa
// due volte per lo stesso punto. Isola i cicli semplici senza spostare i bordi.
function separaContatti(loop,vertices){
  const coda=[loop],parti=[]
  while(coda.length){
    const f=coda.pop()
    let divisa=false
    for(let i=0;i<f.length&&!divisa;i++){
      const a=vertices[f[i]],b=vertices[f[(i+1)%f.length]]
      const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z
      for(let j=3;j<f.length-1;j++){
        const q=vertices[f[(i+j)%f.length]]
        const t=((q.x-a.x)*x+(q.y-a.y)*y+(q.z-a.z)*z)/(x*x+y*y+z*z)
        if(t>0&&t<1&&Math.hypot(q.x-a.x-t*x,q.y-a.y-t*y,q.z-a.z-t*z)<1e-9){
          const g=f.slice(i).concat(f.slice(0,i))
          coda.push(g.slice(1,j+1),[g[0],...g.slice(j)])
          divisa=true
          break
        }
      }
    }
    if(!divisa)parti.push(f)
  }
  return parti
}

// Due aperture possono sovrapporsi. Unisci i loro profili estrusi di
// un'unità. Le basi superiori devono avere area pari al volume dell'unione.
function unisciFori(flat,loops,vertices,origin,n,[u,v,w]){
  const fori=flat.slice(1)
  if(fori.length<2||fori.length>64||fori.flat().length>1024)errore()
  const solidi=fori.map(points=>({kind:'solid',h:1,points}))
  const unione=solidi.reduce((a,b)=>boolean(a,b,'union'))
  const basi=unione.faces.map(f=>f.map(i=>unione.vertices[i]))
    .filter(f=>f.every(p=>Math.abs(p.z-1)<1e-8)).map(f=>f.map(p=>new Vector2(p.x,p.y)))
  const totale=basi.reduce((s,r)=>s+area(r),0)
  if(!coincide(totale,meshStats(unione).volume))errore()

  // Recupera gli indici esistenti e riporta nel piano 3D i nuovi incroci.
  const indici=loops.slice(1).flat(),ps=fori.flat(),nuovi=[]
  const indice=({x,y})=>{
    const j=ps.findIndex(p=>Math.hypot(p.x-x,p.y-y)<1e-8)
    if(j>=0)return indici[j]
    const p={[u]:origin[u]+x,[v]:origin[v]+y,[w]:origin[w]-(n[u]*x+n[v]*y)/n[w]}
    ps.push(new Vector2(x,y))
    const id=vertices.length+nuovi.push(p)-1
    indici.push(id)
    return id
  }
  const faces=triangola([flat[0],...basi],[loops[0],...basi.map(r=>r.map(indice))])
  if(faces)vertices.push(...nuovi)
  return faces
}

// Conserva i poligoni nativi per poter modificare le facce senza diagonali.
// Proietta vicino all'origine del contorno, anche per modelli georiferiti.
export function poligoni(loops,vertices){
  const punti=loop=>loop.map(i=>vertices[i])
  if(loops.length===1&&loops[0].length<=256){
    try{planeArea(punti(loops[0]));return loops}catch{ /* superfici lievemente fuori piano */ }
  }
  const rings=loops.map(punti),origin=rings[0][0]
  const n=faceNormal(rings[0])
  const assi=axes.slice().sort((a,b)=>Math.abs(n[a])-Math.abs(n[b]))
  const [u,v]=assi
  const flat=rings.map(ps=>ps.map(p=>new Vector2(p[u]-origin[u],p[v]-origin[v])))
  if(loops.length===1&&loops[0].length<=256){
    const parti=separaContatti(loops[0],vertices)
    if(parti.length>1){
      // Una piega può invertire il verso. Verifica ciascuna area reale e
      // confronta la somma orientata con il contorno iniziale.
      let somma=0
      for(const f of parti){
        const ps=punti(f)
        const a=ShapeUtils.area(ps.map(p=>new Vector2(p[u]-origin[u],p[v]-origin[v])))
        if(!coincide(Math.abs(a),planeArea(ps)*Math.abs(n[assi[2]])))errore()
        somma+=a
      }
      if(!coincide(area(flat[0]),Math.abs(somma)))errore()
      return parti
    }
  }
  const result=triangola(flat,loops)
  if(result)return result
  try{
    const uniti=unisciFori(flat,loops,vertices,origin,n,assi)
    if(uniti)return uniti
  }catch{ /* Nessun risultato parziale se la ricostruzione fallisce. */ }
  errore()
}
