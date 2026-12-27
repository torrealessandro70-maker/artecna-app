// Eseguito nel worker di importazione. Un prodotto IFC resta un elemento
// selezionabile anche quando la sua rappresentazione contiene più pezzi.
const mb=1024*1024
const invalid='Il modello IFC non è leggibile. Controlla il formato e la completezza del file.'
const complex='Modello IFC troppo complesso. Apri un file con meno elementi o una porzione dell’edificio.'
class IfcError extends Error{}
function requireValid(condition,message=invalid){
  if(!condition)throw new IfcError(message)
}

function category(type){
  if(/^Ifc(?:Wall|CurtainWall)/.test(type))return 'Muri'
  if(/^IfcDoor/.test(type))return 'Porte'
  if(/^IfcWindow/.test(type))return 'Finestre'
  if(/^IfcRoof/.test(type))return 'Coperture'
  if(/^IfcSlab/.test(type))return 'Solai'
  if(/^IfcCovering/.test(type))return 'Rivestimenti'
  if(/^Ifc(?:Stair|Ramp|Railing)/.test(type))return 'Scale e parapetti'
  if(/^Ifc(?:Beam|Column|Plate|Member|Pile|Footing|Reinforcing|Tendon|Bearing)/.test(type))return 'Strutture'
  if(/^Ifc(?:Furnishing|Furniture|SystemFurniture)/.test(type))return 'Arredi'
  if(/^Ifc(?:Sanitary|WasteTerminal)/.test(type))return 'Sanitari'
  if(/^Ifc(?:Space|SpatialZone)/.test(type))return 'Spazi'
  if(/^Ifc(?:Site|Earthworks|Geographic|Pavement|Road)/.test(type))return 'Esterni'
  if(/^Ifc(?:Air|Valve|Flow|Duct|Fan|Pipe|Cable|Distribution|Electric|Light|Outlet|Pump|Tank|Boiler|Unitary|Heat|Filter|Chiller|Sensor|Switch|Fire|Tube|Transport)/.test(type))return 'Impianti'
  return 'Altri elementi'
}

function describe(api,model,expressID){
  const ifcType=api.GetNameFromTypeCode(api.GetLineType(model,expressID))||'IfcProduct'
  let title
  try{
    const row=api.GetLine(model,expressID,false)
    title=row?.Name?.value||row?.ObjectType?.value||row?.Tag?.value
  }catch{ /* I campi descrittivi sono opzionali. */ }
  const suffix=' #'+expressID
  const clean=String(title||'').replace(/[\u0000-\u001f]/g,' ').trim()
  const name=(clean||ifcType).slice(0,70-suffix.length)+suffix
  return {name,category:category(ifcType),expressID,ifcType}
}

function colorOf(piece){
  const c=piece.color
  if(piece.hasColor===false||![c?.x,c?.y,c?.z].every(Number.isFinite))return '#91afc8'
  const rgb=v=>Math.round(Math.max(0,Math.min(1,v))*255).toString(16).padStart(2,'0')
  return '#'+rgb(c.x)+rgb(c.y)+rgb(c.z)
}

// Le sottrazioni booleane IFC possono lasciare triangoli su una sola
// retta. Non diventano superfici e impedirebbero l'inserimento del pezzo.
export function degenerate(a,b,c){
  const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z,u=c.x-a.x,v=c.y-a.y,w=c.z-a.z
  const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
  return nx*nx+ny*ny+nz*nz<=1e-20*Math.max(x*x+y*y+z*z,u*u+v*v+w*w)
}

function readPiece(api,model,piece,out,budget){
  if(piece.geomType)return
  const geometry=api.GetGeometry(model,piece.geometryExpressID)
  let data,indices
  try{
    // GetVertexData materializza il buffer prima della lettura della misura.
    const v=geometry.GetVertexData(),nv=geometry.GetVertexDataSize()
    const t=geometry.GetIndexData(),nt=geometry.GetIndexDataSize()
    if(!nv||!nt)return
    requireValid(nv%6===0&&nt%3===0)
    budget.positions-=nv/6
    budget.triangles-=nt/3
    requireValid(budget.positions>=0&&budget.triangles>=0,complex)
    data=api.GetVertexArray(v,nv)
    indices=api.GetIndexArray(t,nt)
    requireValid(data.length===nv&&indices.length===nt)
  }finally{geometry.delete()}

  const m=piece.flatTransformation,paint=colorOf(piece)
  requireValid(m?.length===16&&m.every(Number.isFinite))
  const mapped=new Map(),vertexMap=new Map()
  function index(k){
    if(mapped.has(k))return mapped.get(k)
    const off=k*6,x=data[off],y=data[off+1],z=data[off+2]
    // web-ifc usa Y verso l’alto. Applica la trasformazione della singola
    // istanza e riporta il modello nel sistema X,Y,Z del Quaderno.
    const p={
      x:m[0]*x+m[4]*y+m[8]*z+m[12],
      y:-(m[2]*x+m[6]*y+m[10]*z+m[14]),
      z:m[1]*x+m[5]*y+m[9]*z+m[13]
    }
    requireValid([p.x,p.y,p.z].every(Number.isFinite))
    // Gli spigoli possono avere normali diverse per ogni triangolo. Unisci
    // solo i vertici dello stesso pezzo, mai quelli di due oggetti a contatto.
    const key=[p.x,p.y,p.z].map(v=>Math.round(v*1e7)).join(',')
    if(!vertexMap.has(key))vertexMap.set(key,out.vertices.push(p)-1)
    const id=vertexMap.get(key)
    mapped.set(k,id)
    return id
  }
  for(let i=0;i<indices.length;i+=3){
    const a=index(indices[i]),b=index(indices[i+1]),c=index(indices[i+2])
    if(degenerate(out.vertices[a],out.vertices[b],out.vertices[c])){
      if(!out.warnings.length)out.warnings.push('Triangoli con vertici coincidenti o allineati esclusi.')
      continue
    }
    out.faces.push([a,b,c])
    out.colors.push(paint)
  }
}

export async function leggiIFC(buffer,apiModule,baseUrl){
  requireValid(buffer instanceof ArrayBuffer&&buffer.byteLength>0)
  requireValid(buffer.byteLength<=32*mb,'Il modello IFC supera 32 MB.')
  const decoder=new TextDecoder(),bytes=new Uint8Array(buffer)
  const header=decoder.decode(bytes.subarray(0,65536))
  requireValid(/^\s*ISO-10303-21\s*;/i.test(header)&&/\bFILE_SCHEMA\s*\(/i.test(header))
  requireValid(/END-ISO-10303-21\s*;/i.test(decoder.decode(bytes.subarray(-65536))))
  const api=new apiModule.IfcAPI()
  try{
    api.SetWasmPath(baseUrl,true)
    await api.Init(undefined,true)
    api.SetLogLevel(apiModule.LogLevel.LOG_LEVEL_OFF)
  }catch{throw new IfcError('Impossibile avviare il lettore IFC. Ricarica il Quaderno e riprova.')}
  let model
  try{
    model=api.OpenModel(bytes,{COORDINATE_TO_ORIGIN:true,CIRCLE_SEGMENTS:16,MEMORY_LIMIT:256*mb})
    requireValid(Number.isInteger(model)&&model>=0)
    const parts=[],budget={pieces:30000,triangles:500000,positions:1500000}
    api.StreamAllMeshes(model,mesh=>{
      const count=mesh.geometries.size()
      budget.pieces-=count
      requireValid(budget.pieces>=0,complex)
      const item={vertices:[],faces:[],colors:[],unit:'m',up:'Z',warnings:[]}
      for(let i=0;i<count;i++)readPiece(api,model,mesh.geometries.get(i),item,budget)
      if(item.faces.length){
        requireValid(parts.length<4000,complex)
        parts.push({...describe(api,model,mesh.expressID),...item})
      }
    },true) // Applica il fattore di scala IFC una sola volta, in metri.
    requireValid(parts.length,'Il file IFC non contiene elementi tridimensionali leggibili.')
    return parts
  }catch(e){
    if(e instanceof IfcError)throw e
    throw new IfcError(invalid)
  }finally{
    try{if(model>=0)api.CloseModel(model)}finally{api.Dispose()}
  }
}
