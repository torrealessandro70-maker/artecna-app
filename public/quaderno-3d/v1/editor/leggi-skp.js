import {parseSkp,looseEdgeRuns,unzipSync} from '../vendor/lettori/skp-reader.js'
import {poligoni} from './poligoni-skp.js'
import {ricomponi} from './contorni-skp.js'
import {catalogoSKP,memorizzaLati,assegnaLati,organizzaSKP,nome,tag} from './importa-attributi-skp.js'
import {check,visible,maxElementi} from './project.js'
import {partiSKP} from './parti-skp.js'

const invalid='File SketchUp non valido o incompleto. Verifica il file .skp originale.'
const complex='Modello SketchUp troppo complesso. Salva solo una parte del modello in SketchUp e riprova.'
const empty='Il file SketchUp non contiene geometrie visibili modificabili.'
const axes=['x','y','z']
function verifica(ok,message=invalid){
  if(!ok)throw Error(message)
}
// Verifica il contenitore prima di decomprimere i dati della versione moderna.
// I file classici sono archivi binari privi di ZIP.
function modello(buffer){
  const bytes=new Uint8Array(buffer)
  verifica(bytes.length<=32*1024*1024,'Il file SketchUp supera 32 MB.')
  verifica(bytes.length>=64&&new TextDecoder('utf-16le').decode(bytes.subarray(4,32))==='SketchUp Model')
  const header=new TextDecoder('latin1').decode(bytes.subarray(0,512))
  const pk=header.slice(0,256).indexOf('PK\x03\x04')
  let grande=false
  try{
    if(pk>=0){
      let totale=0,numero=0
      unzipSync(bytes.subarray(pk),{filter:entry=>{
        totale+=entry.originalSize
        grande=!Number.isSafeInteger(totale)||totale>96*1024*1024||++numero>10000
        verifica(!grande,complex)
        return false
      }})
    }else verifica(header.includes('CVersionMap'))
    return parseSkp(bytes)
  }catch{throw Error(grande?complex:invalid)}
}

// OpenSKP espone le trasformazioni locali in pollici. Applica anche la
// traslazione del componente prima della trasformazione del suo genitore.
function posizione(matrix,parent){
  verifica([12,13,16].includes(matrix.length)&&matrix.every(Number.isFinite))
  const m=matrix.length===16?[0,4,8,1,5,9,2,6,10,12,13,14].map(i=>matrix[i]):matrix
  const s=m[12]??1
  return ({x,y,z})=>parent({
    x:(m[0]*x+m[1]*y+m[2]*z+m[9])*s,
    y:(m[3]*x+m[4]*y+m[5]*z+m[10])*s,
    z:(m[6]*x+m[7]*y+m[8]*z+m[11])*s
  })
}
function metri({x,y,z}){
  verifica([x,y,z].every(Number.isFinite))
  return {x:x*.0254,y:y*.0254,z:z*.0254}
}
function specchio(m){
  const [a,b,c,d,e,f,g,h,i]=m.length===16?[0,4,8,1,5,9,2,6,10].map(i=>m[i]):m
  return (a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g))*(m[12]&&m.length===13?m[12]:1)<0
}
function partiModello(model,cat){
  const parts=[],active=new Set()
  let count=0,cost=0
  function visita(def,transform,label,layer,material,hidden,node=-1,mirrored=false,attributes=null){
    verifica(def&&!active.has(def))
    verifica(++count<=maxElementi*2&&active.size<64,complex)
    active.add(def)
    cost+=def.vertices.length+def.edges.length+def.faces.length
    verifica(cost<=160000,complex)
    const byId=new Map(def.vertices.map(p=>[p.id,p]))
    const edges=new Map(def.edges.map(e=>[e.id,e]))
    const bins=new Map()
    function parte(raw,nascosta,oggetto){
      const livello=tag(raw)||layer
      const hide=hidden||nascosta
      const indice=Number.isInteger(oggetto)&&oggetto>0&&oggetto<=maxElementi?oggetto:0
      const k=JSON.stringify([hide,livello,indice])
      if(!bins.has(k)){
        const part={name:nome(label||livello),layer:livello,hidden:hide,node,mirrored,attributes,material,
          elemento:attributes?.elemento===1,vertices:[],local:[],faces:[],colors:[],sides:[],materialKeys:[],paths:[]}
        const index=new Map()
        function punto(key){
          verifica(byId.has(key))
          if(!index.has(key)){
            part.local[part.vertices.length]=byId.get(key)
            index.set(key,part.vertices.push(transform(byId.get(key)))-1)
          }
          return index.get(key)
        }
        bins.set(k,{part,punto})
        parts.push(part)
      }
      return bins.get(k)
    }
    for(const f of def.faces){
      const {part,punto}=parte(f.layer,f.hidden,f.attributeDictionaries?.ARTECNA?.oggetto)
      verifica(f.loops.length>0)
      const loops=f.loops.map(loop=>{
        cost+=loop.length
        verifica(loop.length>=3&&loop.length<=4096&&cost<=320000,complex)
        let end
        const ids=loop.map(c=>{
          const e=edges.get(c.edgeId)
          verifica(e)
          const a=punto(c.orientation===1?e.v1Id:e.v2Id)
          verifica(end===undefined||end===a)
          end=punto(c.orientation===1?e.v2Id:e.v1Id)
          return a
        })
        verifica(ids[0]===end)
        return ids
      })
      const color=cat.dati.materials[cat.indice(f.materialId??material??f.backMaterialId)]?.color??cat.dati.baseColor
      const facce=poligoni(loops,part.vertices)
      for(const face of ricomponi(facce,part.vertices)){
        part.faces.push(face)
        part.colors.push(color)
        memorizzaLati(model,cat,part,f,face)
      }
    }
    for(const run of looseEdgeRuns(def)){
      const e=edges.get(run.edgeIds[0])
      verifica(e)
      const {part,punto}=parte(e.layer,e.hidden)
      const points=run.vertexIds.map(i=>part.vertices[punto(i)])
      if(run.closed&&points[0]!==points.at(-1))points.push(points[0])
      for(let j=0;j<points.length-1;j+=511)part.paths.push(points.slice(j,j+512))
    }
    for(const i of def.instances){
      const child=model.definitions.get(i.refIdx)
      verifica(child,'Il file SketchUp richiama un componente mancante.')
      const attrs=i.attributeDictionaries?.ARTECNA
      const nomeNodo=i.name||child.name||label
      const next=attrs?.elemento===1?node:cat.nodo(i,node,nomeNodo)
      visita(child,posizione(i.matrix,transform),nomeNodo,tag(i.layer)||layer,i.materialId??material,
        hidden||i.hidden,next,mirrored!==specchio(i.matrix),attrs)
    }
    active.delete(def)
  }
  visita(model.root,metri,'','',null,false)
  return parts
}

// Un unico spostamento, solo sugli assi fuori dal piano di lavoro. Le distanze
// relative di gruppi e istanze non devono cambiare, neppure per file georiferiti.
function centraSeNecessario(parts){
  let spostato=false
  for(const k of axes){
    let min=Infinity,max=-Infinity
    for(const part of parts)for(const p of part.vertices){
      min=Math.min(min,p[k]);max=Math.max(max,p[k])
    }
    if(min>=-200&&max<=200)continue
    verifica(max-min<=400,'Il modello supera i 400 m del piano di lavoro. Apri una porzione più piccola.')
    const centro=(min+max)/2
    for(const part of parts)for(const p of part.vertices)p[k]-=centro
    spostato=true
  }
  return spostato
}

export function leggiSKP(buffer,fileName){
  const model=modello(buffer)
  verifica(!model.unreadRootEntities,'Lettura SketchUp incompleta. Per conservare tutti gli elementi, salva una nuova copia .skp da SketchUp e riprova.')
  const cat=catalogoSKP(model),parts=partiModello(model,cat)
  verifica(parts.length,empty)
  const spostato=centraSeNecessario(parts)
  const scene={name:nome(fileName.replace(/\.skp$/i,''),90),items:[]}
  for(const part of parts){
    const {items}=partiSKP(part,(item,indices,reversed)=>assegnaLati(cat,part,item,indices,reversed))
    verifica(scene.items.length+items.length<=maxElementi,complex)
    part.items=items
    scene.items.push(...items)
  }
  organizzaSKP(scene,cat,parts)
  const issue=check(scene)
  verifica(!issue,issue)
  verifica(visible(scene).items.length,empty)
  verifica(new Blob([JSON.stringify(scene)]).size<16e6-128,complex)
  return {scene,spostato}
}
