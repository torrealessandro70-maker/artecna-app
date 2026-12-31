import {id} from './geometry.js'
import {meta,group,finishes,validFinish} from './project.js'
import {uvFaccia} from './uv-skp.js'

export const nome=(value,max=70)=>String(value||'').replace(/\p{Cc}/gu,' ').trim().slice(0,max).trim()||'SketchUp'
export const tag=s=>s&&s!=='Layer0'?s:''
const rgb=({r,g,b})=>'#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join('')

function codifica(bytes){
  let base64=''
  for(let j=0;j<bytes.length;j+=24576)base64+=btoa(String.fromCharCode(...bytes.subarray(j,j+24576)))
  return base64
}

// Una sola tavolozza per disegno. La chiave è l'indice, non il colore:
// finiture omonime o dello stesso colore possono avere immagini diverse.
export function catalogoSKP(model){
  const salvato=model.attributeDictionaries?.ARTECNA?.fondo
  const [r,g,b]=model.faceFrontColor||[215,225,233]
  const baseColor=typeof salvato==='string'&&/^#[a-f\d]{6}$/i.test(salvato)?salvato:rgb({r,g,b})
  const dati={id:id(),materials:[],layers:[],nodes:[],baseColor}
  const indici=new Map(),tags=new Map()
  let peso=0
  for(const m of model.materials){
    const t=m.texture,material={name:nome(m.name,512),color:rgb(m.color),opacity:m.transparency}
    if(t?.data?.length){
      peso+=t.data.length
      if(peso>12e6)throw Error('Le immagini dei materiali superano lo spazio disponibile nel Quaderno. Riducile in una copia del file.')
      const filename=nome(t.filename?.split(/[\\/]/).at(-1)||'texture',255)
      material.texture={data:codifica(t.data),filename,width:t.width||1,height:t.height||1,
        colorized:!!m.colorized,type:m.colorizeType===1?1:0}
    }
    const index=dati.materials.push(material)-1
    if(m.id!=null)indici.set(m.id,index)
  }
  function categoria(raw){
    const name=tag(raw)
    if(!name)return ''
    if(!tags.has(name)){
      const layer=model.layers.find(l=>l.name===name)
      const entry={id:id(),name:nome(name),hidden:!!layer?.hidden,ids:[]}
      tags.set(name,entry)
      dati.layers.push({id:entry.id,name:nome(name,512),color:layer?rgb(layer.color):'#787878'})
    }
    if(tags.size>80)throw Error('Il file supera le 80 categorie del Quaderno. Riduci i tag in SketchUp e riprova.')
    return tags.get(name).id
  }
  for(const l of model.layers)categoria(l.name)
  const indice=k=>indici.get(k)??-1
  function nodo(i,parent,name){
    return dati.nodes.push({parent,name:nome(name,512),group:!!(i.isGroup||model.definitions.get(i.refIdx)?.isGroup),tag:categoria(i.layer),
      material:indice(i.materialId),bound:false})-1
  }
  return {dati,tags,indice,categoria,nodo}
}

export function memorizzaLati(model,cat,part,face,loop){
  const sides=[cat.indice(face.materialId),cat.indice(face.backMaterialId)]
  const tex=sides.map(k=>model.materials[k<0?cat.indice(part.material):k]?.texture)
  const ps=loop.map(i=>part.local[i])
  if(tex.some(Boolean)&&ps.every(Boolean)){
    const pins=tex.map((t,j)=>t?uvFaccia(face,ps,t,j===1):null)
    if(pins.some(Boolean))sides.push(...pins)
  }
  part.sides.push(sides)
  part.materialKeys.push(tex.some(Boolean)?part.faces.length:sides.join(':'))
}

function inverti(uv,n){
  return uv?.map((v,i)=>i%3?v:n-1-v)??null
}
export function assegnaLati(cat,part,item,indices=[],reversed=[]){
  const sides=indices.map((j,k)=>{
    const f=part.sides[j],swap=reversed[k]!==part.mirrored
    const a=swap?1:0,b=1-a
    if(f.length===2)return [f[a],f[b]]
    const pin=uv=>reversed[k]?inverti(uv,part.faces[j].length):uv
    return [f[a],f[b],pin(f[2+a]),pin(f[2+b])]
  })
  item.skp={catalog:cat.dati.id,node:part.node,color:item.color,inherited:cat.indice(part.material),sides}
}

// I gruppi interni del Quaderno sono disgiunti. Conserviamo anche gli
// antenati del gruppo nel catalogo per riscrivere la gerarchia nativa.
export function organizzaSKP(scene,cat,parts){
  const {dati,tags}=cat,m=meta(scene),insiemi=new Map()
  m.skp=dati
  for(const part of parts){
    const ids=part.items.map(i=>i.id),attributi=part.attributes
    const livelli=new Set([cat.categoria(part.layer)])
    for(let n=part.node;n!==-1;n=dati.nodes[n].parent)livelli.add(dati.nodes[n].tag)
    if(typeof attributi?.categorie==='string'&&attributi.categorie.length<=45000){
      try{
        const extra=JSON.parse(attributi.categorie)
        if(Array.isArray(extra)&&extra.length<=80)for(const name of extra)if(tags.has(name))livelli.add(tags.get(name).id)
      }catch{ /* I tag nativi restano utilizzabili. */ }
    }
    for(const t of tags.values())if(livelli.has(t.id))t.ids.push(...ids)
    for(const i of part.items){
      if(!i.skp){
        const linea=dati.materials[cat.indice(part.material)]
        if(linea)i.color=linea.color
        assegnaLati(cat,part,i)
      }
      if(part.hidden)i.hidden=true
      if(typeof attributi?.materiale==='string'&&Object.hasOwn(finishes,attributi.materiale)&&i.kind!=='path'){
        i.material=attributi.materiale
        if(typeof attributi.posa==='string'&&attributi.posa.length<512){
          try{
            const f=JSON.parse(attributi.posa)
            if(validFinish(f))i.finish=f
          }catch{ /* La finitura resta valida senza lo schema di posa. */ }
        }
      }
    }
    const n=dati.nodes[part.node]
    if(!n&&(part.elemento||!part.layer||ids.length<2))continue
    const key=n?part.node:part
    if(!insiemi.has(key))insiemi.set(key,{n,ids:[],name:nome(n?.name||part.name)})
    insiemi.get(key).ids.push(...ids)
  }
  m.tags=[...tags.values()]
  const gruppi=[...insiemi.values()].filter(g=>g.ids.length>1||g.n?.group)
  // Prima gli insiemi di più oggetti. Per istanze singole oltre il limite
  // del pannello il nome e la collocazione rimangono nel file.
  for(const {n,ids,name} of gruppi.sort((a,b)=>(a.ids.length===1)-(b.ids.length===1))){
    if(m.groups.length===320)break
    group(scene,ids,name)
    if(n)n.bound=true
  }
}
