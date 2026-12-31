import {geometriaScambio} from './esporta-cad.js'
import {finishes} from './project.js'
import {originale} from './dati-skp.js'
import {uvScrittura} from './uv-skp.js'

// Le coordinate interne di SketchUp sono in pollici, anche con quote in metri.
const pollici=m=>m/.0254
const rgb=hex=>hex.slice(1).match(/../g).map(c=>parseInt(c,16))
const opzioni=attributes=>({attributeDictName:'ARTECNA',attributes})

function registraMateriali(modello,catalogo,oggetti){
  const nomi=new Set(),nuovi=new Map()
  function distinto(name){
    let label=name,n=2
    while(nomi.has(label))label=name+' ('+(n++)+')'
    nomi.add(label)
    return label
  }
  const slots=(catalogo?.materials||[]).map(m=>{
    const name=distinto(m.name),t=m.texture
    if(!t)return modello.addMaterial(name,rgb(m.color),m.opacity)
    const bytes=Uint8Array.from(atob(t.data),c=>c.charCodeAt(0))
    return modello.addTextureMaterialBytes(name,bytes,{filename:t.filename,appliedWidth:t.width,
      appliedHeight:t.height,opacity:m.opacity,skpColor:[...rgb(m.color),255],
      skpColorized:t.colorized,skpColorizeType:t.type})
  })
  for(const o of oggetti){
    const i=o.source
    o.original=originale(i,catalogo)
    if(o.original)continue
    const key=i.material||i.frameFinish
    const name=finishes[key]?.[0]||'ARTECNA '+o.colore
    const code=name+' '+o.colore
    if(!nuovi.has(code)){
      const found=catalogo?.materials.findIndex(m=>m.name===name&&m.color===o.colore&&!m.texture&&m.opacity===1)
      nuovi.set(code,slots[found]??modello.addMaterial(distinto(name),rgb(o.colore)))
    }
    o.material=nuovi.get(code)
  }
  return slots
}

function registraTag(modello,piani,meta){
  const tags=new Map(),layers=new Map(),assegnati=new Map()
  function layer(name,options){
    if(!layers.has(name))layers.set(name,modello.addLayer(name,options))
    return layers.get(name)
  }
  for(const t of meta?.tags||[]){
    const old=meta.skp?.layers.find(l=>l.id===t.id)
    const name=old&&old.name.slice(0,70).trim()===t.name?old.name:t.name
    tags.set(t.id,{name,slot:layer(name,{hidden:t.hidden,color:old?rgb(old.color):undefined})})
    for(const id of t.ids){
      if(!assegnati.has(id))assegnati.set(id,[])
      assegnati.get(id).push(t.id)
    }
  }
  for(const [j,p] of piani.entries()){
    const name='P'+(j+1)+' · '+p.nome
    if(!p.oggetti.length&&!meta?.skp)layer(name)
    for(const o of p.oggetti){
      o.tags=assegnati.get(o.owner)||[]
      if(!o.tags.length&&(!meta?.skp||o.source.skp?.catalog!==meta.skp.id))
        o.defaultLayer=layer(name+' · '+o.fase)
    }
  }
  return tags
}

// Il dato nativo è una gerarchia di gruppi e istanze. Le coordinate del
// Quaderno incorporano già le trasformazioni, anche dopo uno spostamento.
function organizza(oggetti,meta){
  const catalog=meta?.skp,gruppi=new Map()
  for(const g of meta?.groups||[])for(const k of g.ids)gruppi.set(k,g)
  const root={children:new Map(),objects:[]}
  // Il nodo padre può possedere sia facce proprie sia altri gruppi.
  // Una copia fatta nel Quaderno deve invece avere una nuova istanza.
  const assegnazioni=new Map()
  for(const o of oggetti){
    const g=gruppi.get(o.owner),a=o.source.skp
    if(g&&catalog&&a?.catalog===catalog.id&&catalog.nodes[a.node]?.bound&&!assegnazioni.has(a.node))
      assegnazioni.set(a.node,g)
  }
  function ramo(parent,key,name,group=true,tag='',material=-1){
    if(!parent.children.has(key))parent.children.set(key,{name,group,tag,material,children:new Map(),objects:[]})
    return parent.children.get(key)
  }
  for(const o of oggetti){
    const i=o.source,g=gruppi.get(o.owner)
    const path=[]
    let k=catalog&&i.skp?.catalog===catalog.id?i.skp.node:-1
    while(k!==-1){
      const n=catalog.nodes[k]
      if(!n||path.length>=64)throw Error('Gerarchia SketchUp non valida.')
      path.unshift(k)
      k=n.parent
    }
    let parent=root
    const leaf=catalog?.nodes[path.at(-1)]
    if(g&&!leaf?.bound)parent=ramo(parent,g.id,g.name)
    for(const j of path){
      const n=catalog.nodes[j],bound=n===leaf&&n.bound
      if(bound&&!g)continue
      const membro=bound?g:assegnazioni.get(j)
      const name=membro&&n.name.slice(0,70).trim()!==membro.name?membro.name:n.name
      parent=ramo(parent,membro?.id??j,name,n.group,n.tag,n.material)
    }
    if(parent===root&&!(o.original&&!g&&!o.tags.length&&!o.linee.length&&o.original.inherited===-1)){
      parent=ramo(parent,o,o.nome)
      parent.wrapper=true
    }
    parent.objects.push(o)
  }
  return root
}

export function esportaSKP(scene,create){
  const piani=geometriaScambio(scene,{conservaFacce:true}),oggetti=piani.flatMap(p=>p.oggetti)
  if(!oggetti.length)throw Error('Inserisci prima una geometria.')
  const catalog=scene.meta?.skp
  const modello=create(catalog?opzioni({fondo:catalog.baseColor}):undefined)
  modello.setDocumentOptions({lengthUnit:4,lengthPrecision:3})
  const slots=registraMateriali(modello,catalog,oggetti)
  const tags=registraTag(modello,piani,scene.meta)
  const root=organizza(oggetti,scene.meta)
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  let numero=0
  function scrivi(gruppo,o,layer,separa=false){
    const attributi=separa?opzioni({oggetto:++numero}):null
    const punti=o.vertici.map(({x,y,z})=>{
      const punto=[pollici(x),pollici(y),pollici(z)]
      for(let k=0;k<3;k++){
        min[k]=Math.min(min[k],punto[k])
        max[k]=Math.max(max[k],punto[k])
      }
      return punto
    })
    for(const [j,f] of o.facce.entries()){
      const ps=f.map(k=>punti[k]),s=o.original?.sides[j]
      const tex=side=>catalog?.materials[s[side]===-1?o.original.inherited:s[side]]?.texture
      const frontUv=s?.[2]?uvScrittura(s[2],ps,tex(0),s[0]===-1):undefined
      const backUv=s?.[3]?uvScrittura(s[3],ps,tex(1),s[1]===-1):undefined
      const props={...attributi,layer,hidden:!!o.source.hidden,material:s?slots[s[0]]:o.material,backMaterial:s?slots[s[1]]:o.material}
      try{
        gruppo.addFace(ps,{...props,frontUv,backUv,autoTriangulate:!(frontUv||backUv)})
      }catch(e){
        if(!frontUv&&!backUv||!/coplanar|planar|degenerate UV/i.test(e.message))throw e
        gruppo.addFace(ps,{...props,autoTriangulate:true})
      }
    }
    if(o.linee.length){
      const ids=[o.linee[0][0],...o.linee.map(([,b])=>b)]
      const closed=ids.length>3&&ids[0]===ids.at(-1)
      if(closed)ids.pop()
      gruppo.addPolyline(ids.map(k=>punti[k]),{closed,layer,hiddenEdges:!!o.source.hidden})
    }
  }

  function posiziona(parent,{def,group,props}){
    if(group)parent.addGroupInstance(def,props)
    else parent.addInstance(def,props)
  }
  // Il formato classico richiede che ogni definizione figlia preceda
  // la definizione padre e che le istanze principali vengano per ultime.
  function definisci(n){
    const children=Array.from(n.children.values(),definisci)
    const props={name:n.name,material:slots[n.material]}
    const direct=n.objects.length===1&&!children.length?n.objects[0]:null
    const common=new Set(n.objects[0]?.tags||children[0]?.common)
    for(const k of common)if(!n.objects.every(o=>o.tags.includes(k))||!children.every(c=>c.common.has(k)))common.delete(k)
    const shared=common.has(n.tag)?n.tag:common.values().next().value
    if(shared)props.layer=tags.get(shared).slot
    const raw=[],punti=new Set(),condivisi=new Set()
    const chiave=p=>[p.x,p.y,p.z].map(x=>Math.round(x*1e8)).join(',')
    if(!direct&&n.objects.some(o=>o.linee.length))for(const o of n.objects)for(const p of o.vertici){
      const k=chiave(p)
      if(punti.has(k))condivisi.add(k)
      punti.add(k)
    }
    for(const o of n.objects){
      const i=o.source
      if(direct){
        const attrs={}
        if(n.wrapper)attrs.elemento=1
        if(i.material)attrs.materiale=i.material
        if(i.finish)attrs.posa=JSON.stringify(i.finish)
        if(o.tags.length>1)attrs.categorie=JSON.stringify(o.tags.map(k=>tags.get(k).name))
        if(Object.keys(attrs).length)Object.assign(props,opzioni(attrs))
        props.layer??=o.defaultLayer
        props.hidden=!!i.hidden
        props.material=o.material??slots[o.original?.inherited]??props.material
      // SketchUp salda i bordi coincidenti: isola le tracce che
      // altrimenti si unirebbero a un'altra linea o a una superficie.
      }else if(o.tags.length>1||i.material||i.finish||
        o.linee.length&&(!o.original||i.hidden||o.vertici.some(p=>condivisi.has(chiave(p))))||
        o.original&&o.original.inherited!==n.material&&o.original.inherited>=0){
        children.push(definisci({name:o.nome,group:true,wrapper:true,material:-1,children:new Map(),objects:[o]}))
        continue
      }
      raw.push(o)
    }
    const def=modello.addComponentDefinition(n.name,g=>{
      for(const child of children)posiziona(g,child)
      for(const o of raw)scrivi(g,o,shared?undefined:tags.get(o.tags[0])?.slot??o.defaultLayer,!direct)
    },{isGroup:n.group})
    return {def,props,group:n.group,common}
  }
  const gruppi=Array.from(root.children.values(),n=>definisci(n))
  for(const g of gruppi)posiziona(modello,g)
  for(const o of root.objects)scrivi(modello,o,undefined,true)
  const centro=min.map((v,k)=>(v+max[k])/2)
  const diagonale=Math.hypot(...max.map((v,k)=>v-min[k]))
  const occhio=centro.map((v,k)=>v+[1.2,-1.5,1.1][k]*diagonale)
  modello.addScene('Vista generale',occhio,centro,{fov:35})
  return new Blob([modello.toBytes()],{type:'application/vnd.sketchup.skp'})
}
