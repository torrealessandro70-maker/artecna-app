import {geometriaScambio} from './esporta-cad.js'

// Le coordinate interne di SketchUp sono in pollici, anche con quote in metri.
// La geometria di scambio è già in quota e usa lo stesso asse verticale Z.
const pollici=m=>m/.0254
const rgb=hex=>hex.slice(1).match(/../g).map(c=>parseInt(c,16))

export function esportaSKP(scene,create){
  const piani=geometriaScambio(scene,{conservaFacce:true})
  if(!piani.some(p=>p.oggetti.length))throw Error('Inserisci prima una geometria.')
  const modello=create()
  modello.setDocumentOptions({lengthUnit:4,lengthPrecision:3})

  // SKP classico richiede prima tutti i materiali, poi i tag e infine i gruppi.
  const materiali=new Map()
  for(const p of piani)for(const {colore} of p.oggetti){
    if(!materiali.has(colore))materiali.set(colore,modello.addMaterial('ARTECNA '+colore,rgb(colore)))
  }
  const livelli=piani.map((p,j)=>{
    const nome='P'+(j+1)+' · '+p.nome
    const tag=new Map()
    if(!p.oggetti.length)modello.addLayer(nome)
    for(const {fase} of p.oggetti)if(!tag.has(fase))tag.set(fase,modello.addLayer(nome+' · '+fase))
    return tag
  })

  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  for(const [j,p] of piani.entries())for(const o of p.oggetti){
    const punti=o.vertici.map(({x,y,z})=>{
      const punto=[pollici(x),pollici(y),pollici(z)]
      for(let k=0;k<3;k++){
        min[k]=Math.min(min[k],punto[k])
        max[k]=Math.max(max[k],punto[k])
      }
      return punto
    })
    const material=materiali.get(o.colore)
    modello.addGroup(gruppo=>{
      // I poligoni planari evitano le diagonali sulle superfici rettangolari.
      for(const f of o.facce??o.triangoli){
        gruppo.addFace(f.map(k=>punti[k]),{material,backMaterial:material,autoTriangulate:true})
      }
      if(o.linee.length){
        // Ogni tracciato del Quaderno è una singola catena ordinata.
        const ids=[o.linee[0][0],...o.linee.map(([,b])=>b)]
        const closed=ids.length>3&&ids[0]===ids.at(-1)
        if(closed)ids.pop()
        gruppo.addPolyline(ids.map(k=>punti[k]),{closed})
      }
    },{name:o.nome,layer:livelli[j].get(o.fase),material})
  }
  // Scena richiamabile anche quando la vista iniziale del lettore è diversa.
  const centro=min.map((v,k)=>(v+max[k])/2)
  const diagonale=Math.hypot(...max.map((v,k)=>v-min[k]))
  const occhio=centro.map((v,k)=>v+[1.2,-1.5,1.1][k]*diagonale)
  modello.addScene('Vista generale',occhio,centro,{fov:35})
  return new Blob([modello.toBytes()],{type:'application/vnd.sketchup.skp'})
}
