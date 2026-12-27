import {degenerate} from './leggi-ifc.js'

export const maxCAD=32*1024*1024
export const isCAD=ext=>['dwg','ifc','ifczip','bim'].includes(ext)
function check(ok){
  if(!ok)throw Error('Modello .bim non valido. È supportato il formato dotbim 1.0 e 1.1.')
}
const title=(t,alt)=>typeof t==='string'&&t.trim()?t.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,70)||alt:alt
function color(r,g,b){
  check([r,g,b].every(v=>Number.isInteger(v)&&v>=0&&v<=255))
  return '#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('')
}
export function leggiBIM(buffer){
  check(buffer.byteLength&&buffer.byteLength<=maxCAD)
  let doc
  try{doc=JSON.parse(new TextDecoder().decode(buffer))}catch{check(false)}
  check(/^1\.[01]\.\d+$/.test(doc?.schema_version)&&Array.isArray(doc.meshes)&&Array.isArray(doc.elements)&&doc.elements.length)
  const meshes=new Map()
  for(const m of doc.meshes){
    check(Number.isSafeInteger(m?.mesh_id)&&!meshes.has(m.mesh_id))
    check(Array.isArray(m.coordinates)&&m.coordinates.length>=9&&m.coordinates.length%3===0&&m.coordinates.every(Number.isFinite))
    check(Array.isArray(m.indices)&&m.indices.length>=3&&m.indices.length%3===0&&
      m.indices.every(i=>Number.isInteger(i)&&i>=0&&i<m.coordinates.length/3))
    meshes.set(m.mesh_id,m)
  }
  let n=0,f=0
  return doc.elements.map((e,j)=>{
    check(meshes.has(e?.mesh_id))
    const {coordinates:c,indices:idx}=meshes.get(e.mesh_id)
    n+=c.length/3;f+=idx.length/3
    if(doc.elements.length>4000||n>1500000||f>500000)throw Error('Modello .bim troppo complesso.')
    const {x,y,z}=e.vector||{}, {qx,qy,qz,qw}=e.rotation||{}
    check([x,y,z,qx,qy,qz,qw].every(Number.isFinite))
    const len=Math.hypot(qx,qy,qz,qw)
    check(len>0&&Number.isFinite(len))
    const [a,b,d,w]=[qx,qy,qz,qw].map(v=>v/len)
    const vertices=[],faces=[],colors=[],warnings=[]
    for(let i=0;i<c.length;i+=3){
      // v' = v + 2 w (q × v) + 2 q × (q × v), poi traslazione dell'istanza.
      const u=c[i],v=c[i+1],s=c[i+2],h=2*(b*s-d*v),k=2*(d*u-a*s),l=2*(a*v-b*u)
      const p={x:x+u+w*h+b*l-d*k,y:y+v+w*k+d*h-a*l,z:z+s+w*l+a*k-b*h}
      check([p.x,p.y,p.z].every(Number.isFinite))
      vertices.push(p)
    }
    const fc=e.face_colors
    if(fc!=null)check(Array.isArray(fc)&&(!fc.length||fc.length===4*idx.length/3))
    const base=fc?.length||!e.color?null:color(e.color.r,e.color.g,e.color.b)
    for(let i=0;i<idx.length;i+=3){
      const face=idx.slice(i,i+3)
      if(degenerate(vertices[face[0]],vertices[face[1]],vertices[face[2]])){
        if(!warnings.length)warnings.push('Triangoli con vertici coincidenti o allineati esclusi.')
        continue
      }
      faces.push(face)
      const q=4*i/3
      colors.push(fc?.length?color(fc[q],fc[q+1],fc[q+2]):base)
    }
    const category=title(e.type,'Altri elementi')
    return {name:title(e.info?.Name,category+' #'+(j+1)),category,vertices,faces,colors,unit:'m',up:'Z',warnings}
  })
}

// Usa un unico riferimento per mantenere le distanze fra oggetti distinti.
// Non saldare le superfici di due elementi solo perché condividono un bordo.
export function assembleParts(parts){
  if(!parts.length)throw Error('Nessun elemento da inserire.')
  const {unit,up}=parts[0],warnings=new Set(),vertices=[],faces=[],colors=[],paths=[],ranges=[]
  let cost=0
  for(const p of parts){
    const shift=vertices.length,f=faces.length,t=paths.length
    cost+=p.vertices.length+p.faces.reduce((sum,item)=>sum+item.length,0)+(p.paths||[]).reduce((sum,path)=>sum+path.length,0)
    if(cost>160000||t+(p.paths?.length||0)>640||parts.length>640)
      throw Error('Troppi elementi per un solo inserimento. Scegli un layer, una categoria o un singolo elemento.')
    for(const v of p.vertices)vertices.push(v)
    for(const [i,face] of p.faces.entries()){
      faces.push(face.map(k=>shift+k))
      colors.push(p.colors?.[i])
    }
    for(const path of p.paths||[])paths.push(path)
    ranges.push({name:title(p.name,'Elemento'),f,end:faces.length,t,stop:paths.length})
    for(const w of p.warnings||[])warnings.add(w)
  }
  return {vertices,faces,paths,colors,ranges,unit,up,warnings:[...warnings]}
}
