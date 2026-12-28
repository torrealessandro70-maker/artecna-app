import {campioni,creaSuperficie,modelliSuperfici} from './superfici.js'
import {cleanup,copy} from './project.js'

const modelli=new Map(modelliSuperfici.map(m=>[m.name,m]))
const riferimenti=new Map()
const vicino=(a,b)=>Math.abs(a-b)<1e-7
const vertici=i=>i.kind==='mesh'?i.vertices:
  [i.z??0,(i.z??0)+i.h].flatMap(z=>i.points.map(p=>({...p,z})))

// La geometria di ogni tessera è deterministica. Un riferimento sottile
// dà sempre facce e vertici espliciti, anche quando il modulo posato contiene
// prismi descritti con contorno e altezza.
function riferimento(m){
  if(!riferimenti.has(m.key)){
    const spessore=m.cat==='Rivestimenti'?'d':'h'
    const misure=Object.fromEntries(m.fields.map(([k,,value])=>[k,k===spessore?.004:value]))
    const {items}=creaSuperficie(m.key,misure)
    riferimenti.set(m.key,{...misure,items})
  }
  return riferimenti.get(m.key)
}

function corpo(m,pezzi,scala=1){
  const rif=riferimento(m),base=pezzi[0],verticale=m.cat==='Rivestimenti'
  if(rif.items.length!==pezzi.length||pezzi.some(i=>i.kind!=='mesh'&&(i.kind!=='solid'||verticale)))return
  const punti=pezzi.map(vertici)
  const [a,b,,c,e]=punti[0]
  if(punti[0].length!==8)return
  const w=Math.hypot(b.x-a.x,b.y-a.y)
  if(w<1e-7)return
  const cos=(b.x-a.x)/w,sin=(b.y-a.y)/w
  const y=p=>(p.y-a.y)*cos-(p.x-a.x)*sin
  // Il primo decoro arriva sempre a filo del modulo, anche nel rilievo.
  const fine=punti[1]?.at(-1)??e
  const d=y(verticale?fine:c),h=(verticale?c:fine).z-a.z
  if(d<1e-7||h<1e-7||base.kind==='solid'&&h>20)return
  const spessore=verticale?d:h
  const {color,pattern}=campioni.get(m.key)
  const intarsio=['vein','travertino','terrazzo'].includes(pattern)
  const quota=1-Math.min(.035,.00035*scala/spessore)
  for(const [j,i] of pezzi.entries()){
    const originale=rif.items[j]
    if(i.label!==m.name||punti[j].length!==originale.vertices.length)return
    if(i.kind==='mesh'&&JSON.stringify(i.faces)!==JSON.stringify(originale.faces))return
    for(const [k,p] of punti[j].entries()){
      const q=originale.vertices[k]
      const x0=w*(q.x/rif.w+.5),y0=d*(q.y/rif.d+.5)
      const z=q.z/rif.h,z0=h*(intarsio&&z>0&&z<1?quota:z)
      if(!vicino((p.x-a.x)*cos+(p.y-a.y)*sin,x0)||!vicino(y(p),y0)||!vicino(p.z-a.z,z0))return
    }
  }
  const unico=copy(base)
  if(unico.kind==='solid')unico.h=h
  else for(let j=0;j<4;j++){
    const p=unico.vertices[j]
    unico.vertices[j+4]=verticale?{x:p.x-sin*d,y:p.y+cos*d,z:p.z}:{...p,z:a.z+h}
  }
  unico.material=m.key.replaceAll('-','_')
  unico.color=pezzi.length===1||pezzi.slice(1).every(i=>i.color===base.color)?base.color:color
  return unico
}

// Da usare sul campione appena creato, prima della personalizzazione.
export function compattaModulo(object){
  const m=modelli.get(object.items[0]?.label)
  const item=m&&corpo(m,object.items)
  return item?{...object,items:[item]}:copy(object)
}

function* moduli(scene,ids){
  const scelti=new Set(ids),indice=new Map(scene.items.map(i=>[i.id,i]))
  for(const g of scene.meta?.groups||[]){
    if(g.component||!g.ids.every(id=>scelti.has(id)))continue
    const base=indice.get(g.ids[0]),m=modelli.get(base?.label)
    if(!m||base.finish||g.ids.length===1&&base.material?.startsWith('pv_'))continue
    const pezzi=g.ids.map(id=>indice.get(id)),rif=riferimento(m)
    if(pezzi.length!==rif.items.length)continue
    if(pezzi.some(i=>!i||i.finish||i.hidden!==base.hidden||i.phase!==base.phase||
        i.display?.mode!==base.display?.mode||i.display?.opacity!==base.display?.opacity))continue
    // Un intervento su un solo pezzo o una categoria propria devono restare
    // indipendenti. Il catalogo permette anche una tinta uniforme per banda.
    const bande=new Map()
    let modificato=false
    pezzi.forEach((i,j)=>{
      const r=rif.items[j],b=bande.get(r.material)??{color:i.color,mat:i.material,originale:true,uniforme:true}
      b.originale&&=r.color===i.color
      b.uniforme&&=b.color===i.color
      if(i.material!==b.mat||!b.originale&&!b.uniforme)modificato=true
      bande.set(r.material,b)
    })
    if(modificato)continue
    const supporto=bande.get(rif.items[0].material)
    if(bande.size>1&&(!supporto.originale||supporto.mat!==rif.items[0].material)&&
       pezzi.some(i=>i.color!==base.color))continue
    const appartenenze=[...(scene.meta.tags||[]),...(scene.meta.storeys||[])]
    if(appartenenze.some(t=>{
      const presenti=new Set(t.ids)
      return g.ids.some(id=>presenti.has(id)!==presenti.has(base.id))
    }))continue
    const item=corpo(m,pezzi,g.scale)
    if(!item)continue
    const tinta=bande.get(campioni.get(m.key).material)
    if(tinta?.uniforme&&!tinta.originale)item.color=tinta.color
    if(base.material?.startsWith('pv_')&&pezzi.every(i=>i.material===base.material))item.material=base.material
    yield {item,ids:g.ids.slice()}
  }
}

export function pannelliFinitura(scene,ids){
  return Array.from(moduli(scene,ids),({item,ids})=>({key:item.material,color:item.color,id:item.id,ids}))
}

// Ricontrollo sulla copia da modificare. Nessuna rimozione sulla sola base
// degli id raccolti all'apertura della finestra.
export function unisciPannelli(scene,panels){
  if(!panels.length)return scene
  const attesi=new Map(panels.map(p=>[p.id,p]))
  const rimossi=new Set()
  for(const {item,ids} of moduli(scene,panels.flatMap(p=>p.ids))){
    const p=attesi.get(item.id)
    if(!p||p.key!==item.material||p.ids.length!==ids.length||!ids.every((id,j)=>id===p.ids[j]))continue
    Object.assign(scene.items.find(i=>i.id===item.id),item)
    for(const id of ids.slice(1))rimossi.add(id)
  }
  scene.items=scene.items.filter(i=>!rimossi.has(i.id))
  return cleanup(scene)
}
