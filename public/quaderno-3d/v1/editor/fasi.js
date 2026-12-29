import {along,dist,projectWall} from './geometry.js'

export const viste={compare:'Confronto',before:'Stato di fatto',demo:'Demolizioni',new:'Nuove costruzioni',after:'Progetto'}
export const fasi={existing:'Esistente',demo:'Da demolire',new:'Nuova costruzione'}
export function inVista(item,view){
  if(view==='before')return item.phase!=='new'
  if(view==='after')return item.phase!=='demo'
  return view==='compare'||item.phase===view
}
export function vistaFasi(scene,view){
  if(view==='compare')return scene
  return {...scene,items:scene.items.filter(i=>inVista(i,view))}
}
// Il confronto è solo una copia di visualizzazione. I materiali originali
// restano disponibili per computo, modifiche, copia e salvataggio.
export function coloriFasi(scene,view){
  if(view!=='compare'||!scene.items.some(i=>i.phase))return scene
  return {...scene,items:scene.items.map(item=>{
    if(!item.phase)return item
    const i={...item,color:item.phase==='demo'?'#ffbf13':'#eb3835'}
    delete i.material
    delete i.finish
    delete i.coatings
    delete i.strata
    delete i.display
    return i
  })}
}
export function assegnaFase(scene,ids,phase){
  if(!Object.hasOwn(fasi,phase))throw Error('Fase non valida.')
  const selected=new Set(ids)
  return {...scene,items:scene.items.map(item=>{
    if(!selected.has(item.id)||(item.phase||'existing')===phase)return item
    const i={...item}
    if(phase==='existing')delete i.phase
    else i.phase=phase
    return i
  })}
}
export function nuoviElementi(scene,next,mode){
  if(mode!=='new')return next
  const old=new Set(scene.items.map(i=>i.id))
  const ids=next.items.filter(i=>!old.has(i.id)).map(i=>i.id)
  return ids.length?assegnaFase(next,ids,mode):next
}

// L'ascissa segue la mezzeria. Gli stipiti sono agganci più utili della
// griglia per un taglio. Alt lascia scegliere il punto preciso.
export function puntoTratto(wall,cam,p,snap){
  const pos=cam.ground(p),q=projectWall(wall,pos)
  if(dist(pos,q)>wall.t/2+18/cam.unit)return null
  let at=q.at
  if(snap){
    const len=dist(wall.a,wall.b)
    let best=9/cam.unit
    for(const n of [0,len,len/2,...wall.openings.flatMap(o=>[o.at-o.w/2,o.at+o.w/2])]){
      const delta=Math.abs(n-q.at)
      if(delta<best){best=delta;at=n}
    }
  }
  return at
}
export function disegnaTratto(ctx,cam,wall,{length,from,at,split,lineStart,end}){
  const point=s=>{const p=along(wall,s);return cam.project(p.x,p.y)}
  const a=point(0),b=point(length)
  ctx.save()
  function line(a,b,color,width,dash=[]){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash)
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()
  }
  function mark(p,label,color){
    ctx.fillStyle=color;ctx.strokeStyle='white';ctx.lineWidth=2;ctx.setLineDash([])
    ctx.beginPath();ctx.arc(p.x,p.y,label?11:6,0,Math.PI*2);ctx.fill();ctx.stroke()
    ctx.fillStyle='#fff';ctx.fillText(label,p.x,p.y)
  }
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 13px sans-serif'
  line(a,b,'#174689',2,[6,3])
  if(split&&lineStart&&end)line(cam.project(lineStart.x,lineStart.y),cam.project(end.x,end.y),'#105cac',2,[7,4])
  if(split&&at!=null){
    const p=point(at),r=wall.t*cam.unit/2+13
    const dx=(b.y-a.y)*r/(length*cam.unit),dy=(a.x-b.x)*r/(length*cam.unit)
    line({x:p.x-dx,y:p.y-dy},{x:p.x+dx,y:p.y+dy},'#d95404',3)
  }
  if(from!=null&&at!=null){
    line(point(from),point(at),'#ffc019bd',Math.max(7,wall.t*cam.unit))
    line(point(from),point(at),'#8f4200',2,[6,3])
  }
  mark(a,'A','#153e71');mark(b,'B','#153e71')
  if(from!=null)mark(point(from),'1','#884200')
  if(at!=null)mark(point(at),'','#ca5300')
  ctx.restore()
}
