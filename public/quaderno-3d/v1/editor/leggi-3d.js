// Lettori locali. Le coordinate restano nel sistema del file, con le
// trasformazioni della scena già applicate. L'editor sceglie unità e asse.
const bytesLimit=12*1024*1024,vertexLimit=50000,indexLimit=50000,faceLimit=12000
const complex='Modello troppo complesso. Esporta al massimo 12.000 facce, 50.000 vertici e 50.000 indici.'
const broken='Geometria non valida o file incompleto.'
function ensure(value,message=broken){
  if(!value)throw Error(message)
}
function vertex(x,y,z){
  ensure([x,y,z].every(Number.isFinite),'Coordinata del modello non valida.')
  return {x,y,z}
}
function result(vertices,faces,warnings,unit='m',up='Y'){
  ensure(faces.length,'Non ho trovato superfici. Esporta il modello con le facce.')
  return {vertices,faces,unit,up,warnings:[...warnings]}
}
function* lines(source){
  // Leggi una riga per volta, senza creare un array per l'intero documento.
  let count=0
  for(const [raw] of source.matchAll(/[^\n\r]+/g)){
    ensure(++count<=400000&&raw.length<=65536,complex)
    const line=raw.split('#',1)[0].trim()
    if(line)yield line.split(/\s+/)
  }
}
function decimal(value){
  ensure(typeof value==='string'&&value.length<=64&&/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/.test(value),
    'Coordinata del modello non valida.')
  return Number(value)
}

function obj(buffer){
  const vertices=[],faces=[],warnings=new Set()
  let indices=0
  const source=new TextDecoder().decode(buffer).replace(/\\\r?\n/g,' ')
  for(const [op,...values] of lines(source)){
    if(op==='v'){
      ensure(vertices.length<vertexLimit,complex)
      vertices.push(vertex(decimal(values[0]),decimal(values[1]),decimal(values[2])))
      if(values.length>=6)warnings.add('I colori per vertice del file OBJ sono ignorati.')
    }else if(op==='f'){
      indices+=values.length
      ensure(indices<=indexLimit&&faces.length<faceLimit,complex)
      ensure(values.length<=256,'Suddividi le facce OBJ con più di 256 lati.')
      const face=values.map(token=>{
        // Il primo indice identifica la posizione. Gli altri sono UV e normali.
        ensure(/^[+-]?\d+(?:\/[+-]?\d+|\/(?:[+-]?\d+)?\/[+-]?\d+)?$/.test(token),'Indice OBJ non valido.')
        const n=Number(token.split('/',1)[0]),i=n<0?vertices.length+n:n-1
        ensure(i>=0&&i<vertices.length,'Una faccia OBJ usa un vertice inesistente.')
        return i
      })
      if(face[0]===face.at(-1))face.pop()
      ensure(face.length>=3&&new Set(face).size===face.length,'Contorno OBJ non valido.')
      faces.push(face)
    }else if(op==='mtllib'||op==='usemtl'){
      warnings.add('I file MTL e le texture esterne non vengono caricati.')
    }else if(['p','l','curv','curv2','surf'].includes(op)){
      warnings.add('Sono importate soltanto le facce poligonali OBJ.')
    }
  }
  return result(vertices,faces,warnings)
}

function stl(buffer){
  const vertices=[],faces=[],warnings=new Set()
  const view=new DataView(buffer)
  const n=buffer.byteLength>=84?view.getUint32(80,true):-1
  // Anche un file binario può avere un'intestazione che inizia con "solid".
  if(n>=0&&84+n*50===buffer.byteLength){
    ensure(n<=faceLimit,complex)
    for(let i=0;i<n;i++){
      const start=84+i*50+12,base=vertices.length
      for(let j=start;j<start+36;j+=12){
        vertices.push(vertex(view.getFloat32(j,true),view.getFloat32(j+4,true),view.getFloat32(j+8,true)))
      }
      if(view.getUint16(start+36,true))warnings.add('Gli attributi opzionali del file STL sono ignorati.')
      faces.push([base,base+1,base+2])
    }
  }else{
    const message='STL non valido o incompleto. Verifica il numero di triangoli.'
    ensure(/^\s*solid\b/i.test(new TextDecoder().decode(buffer.slice(0,512))),message)
    let state='solid'
    for(const [word,...values] of lines(new TextDecoder().decode(buffer))){
      const op=word.toLowerCase()
      if(state==='solid'&&op==='solid')state='facet'
      else if(state==='facet'&&op==='endsolid')state='solid'
      else if(state==='facet'&&op==='facet'){
        ensure(faces.length<faceLimit,complex)
        state='outer'
      }else if(state==='outer'&&op==='outer'&&values[0]?.toLowerCase()==='loop')state='vertex'
      else if(state==='vertex'&&op==='vertex'){
        ensure(values.length===3,message)
        vertices.push(vertex(...values.map(decimal)))
        if(vertices.length%3===0)state='endloop'
      }else if(state==='endloop'&&op==='endloop')state='endfacet'
      else if(state==='endfacet'&&op==='endfacet'){
        const base=vertices.length-3
        faces.push([base,base+1,base+2])
        state='facet'
      }else throw Error(message)
    }
    ensure(state==='solid',message)
  }
  return result(vertices,faces,warnings,'mm','Z')
}

const external='Risorsa esterna non ammessa. Esporta un unico GLB o un glTF con i dati incorporati.'
const invalid='Struttura glTF non valida.'
const uint=n=>Number.isSafeInteger(n)&&n>=0
const tuple=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite)
function array(a,limit=50000){
  ensure(Array.isArray(a),invalid)
  ensure(a.length<=limit,complex)
  return a
}
function get(a,i){
  ensure(Array.isArray(a)&&uint(i)&&i<a.length&&a[i]&&typeof a[i]==='object',invalid)
  return a[i]
}
function glb(buffer){
  const v=new DataView(buffer),size=buffer.byteLength
  const u32=offset=>v.getUint32(offset,true)
  ensure(size>=20&&u32(0)===0x46546c67&&u32(4)===2&&u32(8)===size,'Contenitore GLB 2.0 non valido o troncato.')
  let json,bin
  for(let offset=12;offset<size;){
    ensure(offset+8<=size,invalid)
    const length=u32(offset),type=u32(offset+4)
    offset+=8
    ensure(length%4===0&&offset+length<=size,invalid)
    if(type===0x4e4f534a){
      ensure(!json&&offset===20,invalid)
      json=new Uint8Array(buffer,offset,length)
    }else if(type===0x004e4942){
      ensure(json&&!bin,invalid)
      bin=new Uint8Array(buffer,offset,length)
    }
    offset+=length
  }
  ensure(json,invalid)
  return {json,bin}
}

// Gli unici dati letti sono i buffer interni. Nomi, riferimenti esterni,
// immagini e shader non vengono aperti né inseriti nella pagina.
function bufferViews(doc,bin){
  const buffers=array(doc.buffers,4096).map((b,i)=>{
    ensure(b&&uint(b.byteLength)&&b.byteLength<=bytesLimit,invalid)
    if(b.uri===undefined){
      ensure(i===0&&bin&&b.byteLength<=bin.length&&bin.length-b.byteLength<=3,invalid)
      return bin.subarray(0,b.byteLength)
    }
    ensure(typeof b.uri==='string'&&/^data:application\/(octet-stream|gltf-buffer);base64,/i.test(b.uri),external)
    let raw
    try{raw=atob(b.uri.slice(b.uri.indexOf(',')+1))}catch{throw Error('Dati base64 del glTF non validi.')}
    ensure(raw.length===b.byteLength,invalid)
    const bytes=new Uint8Array(raw.length)
    for(let k=0;k<bytes.length;k++)bytes[k]=raw.charCodeAt(k)
    return bytes
  })
  return array(doc.bufferViews).map(v=>{
    ensure(v&&!v.extensions?.EXT_meshopt_compression,'Esporta un glTF senza compressione Meshopt.')
    const b=get(buffers,v.buffer),start=v.byteOffset??0
    ensure(uint(start)&&uint(v.byteLength)&&start+v.byteLength<=b.length,invalid)
    return {start,view:new DataView(b.buffer,b.byteOffset+start,v.byteLength),stride:v.byteStride}
  })
}
function accessor(doc,views,index,positions){
  const a=get(doc.accessors,index)
  ensure(!a.sparse,'Esporta un glTF senza accessori sparsi.')
  ensure(uint(a.count)&&a.count>0&&!a.normalized,invalid)
  ensure(a.count<=(positions?vertexLimit:indexLimit),complex)
  const t=a.componentType
  if(positions)ensure(a.type==='VEC3'&&t===5126,'Salva i vertici glTF in virgola mobile, senza quantizzazione.')
  else ensure(a.type==='SCALAR'&&[5121,5123,5125].includes(t),'Formato degli indici glTF non valido.')
  const {start,view,stride}=get(views,a.bufferView)
  const unit=t===5121?1:t===5123?2:4,size=positions?12:unit
  const off=a.byteOffset??0,step=stride??size
  ensure(stride===undefined||(positions&&uint(step)&&step%4===0&&step>=size&&step<=252),invalid)
  ensure(uint(off)&&off%unit===0&&(start+off)%unit===0&&off+(a.count-1)*step+size<=view.byteLength,
    'I dati dei vertici o degli indici glTF sono incompleti.')
  const read=i=>{
    const p=off+i*step
    if(positions)return [view.getFloat32(p,true),view.getFloat32(p+4,true),view.getFloat32(p+8,true)]
    return unit===4?view.getUint32(p,true):unit===2?view.getUint16(p,true):view.getUint8(p)
  }
  return {count:a.count,read}
}

// Matrici glTF per colonne. Un nodo può avere una matrice oppure una
// traslazione, un quaternione di rotazione e tre fattori di scala.
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
function localMatrix(node){
  if(node.matrix!==undefined){
    const m=node.matrix
    ensure(tuple(m,16)&&m[3]===0&&m[7]===0&&m[11]===0&&m[15]===1&&
      !node.translation&&!node.rotation&&!node.scale,invalid)
    return m
  }
  const t=node.translation??[0,0,0],s=node.scale??[1,1,1],q=node.rotation??[0,0,0,1]
  ensure(tuple(t,3)&&tuple(s,3)&&tuple(q,4),invalid)
  const norm=Math.hypot(...q)
  ensure(Math.abs(norm-1)<.01,'Rotazione glTF non valida.')
  const [x,y,z,w]=q.map(i=>i/norm)
  return [
    (1-2*(y*y+z*z))*s[0],2*(x*y+w*z)*s[0],2*(x*z-w*y)*s[0],0,
    2*(x*y-w*z)*s[1],(1-2*(x*x+z*z))*s[1],2*(y*z+w*x)*s[1],0,
    2*(x*z+w*y)*s[2],2*(y*z-w*x)*s[2],(1-2*(x*x+y*y))*s[2],0,
    ...t,1
  ]
}
function compose(a,b){
  return identity.map((_,i)=>{
    const row=i%4,c=i-row
    return a[row]*b[c]+a[row+4]*b[c+1]+a[row+8]*b[c+2]+a[row+12]*b[c+3]
  })
}
function baseColor(material,warnings){
  const pbr=material?.pbrMetallicRoughness
  const value=pbr?.baseColorFactor
  if(pbr?.baseColorTexture)warnings.add('Le texture non vengono importate.')
  if(value===undefined)return '#a1bbd3'
  ensure(tuple(value,4)&&value.every(x=>x>=0&&x<=1),invalid)
  if(value[3]<1)warnings.add('La trasparenza dei materiali glTF è ignorata.')
  // Converti il colore lineare del materiale in sRGB.
  return '#'+value.slice(0,3).map(n=>{
    const v=n<=.0031308?n*12.92:1.055*n**(1/2.4)-.055
    return Math.round(v*255).toString(16).padStart(2,'0')
  }).join('')
}
function gltf(input){
  let doc
  try{doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(input.json))}
  catch{throw Error('Documento glTF non leggibile.')}
  ensure(doc?.asset?.version==='2.0','Usa un modello glTF o GLB versione 2.0.')
  const vertices=[],faces=[],colors=[],warnings=new Set()
  for(const img of array(doc.images??[],4096)){
    ensure(img&&(img.uri===undefined||typeof img.uri==='string'&&/^data:image\/[a-z0-9.+-]+;base64,/i.test(img.uri)),external)
    warnings.add('Le texture non vengono importate.')
  }
  ensure(array(doc.extensionsRequired??[]).every(ext=>['KHR_materials_unlit','KHR_texture_transform'].includes(ext)),
    'Il modello richiede estensioni non supportate. Esporta un glTF standard senza compressione.')
  ensure(!array(doc.animations??[]).length&&!array(doc.skins??[]).length,'Esporta un modello statico senza animazioni o scheletri.')
  const views=bufferViews(doc,input.bin)
  const meshes=array(doc.meshes,faceLimit),nodes=array(doc.nodes??[],vertexLimit)
  let indexCount=0,primitives=0
  function draw(index,m){
    const mesh=get(meshes,index)
    const det=m[0]*(m[5]*m[10]-m[6]*m[9])-m[4]*(m[1]*m[10]-m[2]*m[9])+m[8]*(m[1]*m[6]-m[2]*m[5])
    ensure(Number.isFinite(det)&&det!==0,'La trasformazione glTF annulla una dimensione.')
    for(const p of array(mesh.primitives,faceLimit)){
      ensure(++primitives<=faceLimit,complex)
      ensure(p&&!p.extensions?.KHR_draco_mesh_compression&&!p.targets,'Esporta un glTF statico senza compressione Draco o deformazioni.')
      const mode=p.mode??4
      ensure(uint(mode)&&mode<=6,invalid)
      if(mode<4){warnings.add('Punti e linee glTF sono ignorati.');continue}
      const position=accessor(doc,views,p.attributes?.POSITION,true)
      const idx=p.indices===undefined?null:accessor(doc,views,p.indices,false)
      const start=vertices.length,count=idx?.count??position.count
      indexCount+=count
      ensure(start+position.count<=vertexLimit&&indexCount<=indexLimit,complex)
      ensure(count>=3&&(mode!==4||count%3===0),'Triangoli glTF incompleti.')
      const color=baseColor(p.material===undefined?null:get(doc.materials,p.material),warnings)
      if(p.attributes.COLOR_0!==undefined)warnings.add('I colori per vertice del glTF sono ignorati.')
      for(let j=0;j<position.count;j++){
        const [x,y,z]=position.read(j)
        vertices.push(vertex(m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]))
      }
      const at=j=>{
        const i=idx?idx.read(j):j
        ensure(i<position.count,'Un indice glTF punta a un vertice inesistente.')
        return start+i
      }
      for(let k=2;k<count;k+=mode===4?3:1){
        const a=at(mode===6?0:k-2),b=at(k-1),c=at(k)
        if(mode!==4&&(a===b||b===c||a===c))continue
        ensure(faces.length<faceLimit,complex)
        const flip=(det<0)!==(mode===5&&k%2===1)
        faces.push(flip?[a,c,b]:[a,b,c])
        colors.push(color)
      }
    }
  }
  const visited=new Set()
  function visit(i,parent,depth){
    const node=get(nodes,i)
    ensure(!visited.has(i)&&depth<=128,'Gerarchia glTF ciclica, ripetuta o troppo profonda.')
    visited.add(i)
    ensure(node.skin===undefined&&!node.extensions?.EXT_mesh_gpu_instancing,'Esporta un modello statico senza istanze GPU.')
    const matrix=compose(parent,localMatrix(node))
    if(node.mesh!==undefined)draw(node.mesh,matrix)
    for(const child of array(node.children??[]))visit(child,matrix,depth+1)
  }
  if(doc.scenes!==undefined){
    const scene=get(doc.scenes,doc.scene??0)
    if(doc.scenes.length>1)warnings.add('È stata importata solo la scena predefinita del glTF.')
    for(const root of array(scene.nodes??[]))visit(root,identity,0)
  }else if(nodes.length){
    const children=new Set()
    for(const node of nodes)for(const child of array(node?.children??[]))children.add(child)
    for(let i=0;i<nodes.length;i++)if(!children.has(i))visit(i,identity,0)
    ensure(visited.size===nodes.length,invalid)
  }else meshes.forEach((_,i)=>draw(i,identity))
  return {...result(vertices,faces,warnings),colors}
}

export function leggi3D(ext,buffer){
  ensure(buffer instanceof ArrayBuffer&&buffer.byteLength>0,'Il file è vuoto o non leggibile.')
  ensure(buffer.byteLength<=bytesLimit,'Scegli un file 3D di massimo 12 MiB.')
  switch(String(ext).toLowerCase()){
    case 'obj':return obj(buffer)
    case 'stl':return stl(buffer)
    case 'glb':return gltf(glb(buffer))
    case 'gltf':return gltf({json:buffer})
    default:throw Error('Formato 3D non supportato. Usa OBJ, STL, GLB o glTF.')
  }
}
