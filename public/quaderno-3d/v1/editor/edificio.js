import {storeys} from './livelli.js'
import {camera,fit,overlays,clamp} from './view.js'
import {render} from './render.js'

// Le quote locali rimangono nel documento. Solo la copia di visualizzazione
// ha pareti in quota e vertici nello stesso sistema di riferimento.
export function buildingScene(scene){
  const levels=new Map()
  for(const level of storeys(scene))for(const id of level.ids)levels.set(id,level)
  const result=structuredClone(scene)
  result.items=result.items.filter(i=>!levels.get(i.id)?.hidden)
  for(const item of result.items){
    const z=levels.get(item.id)?.z??0
    const lift=p=>({...p,z:(p.z??0)+z})
    if(item.kind==='mesh')item.vertices=item.vertices.map(lift)
    else if(item.kind==='path'||item.kind==='face')item.points=item.points.map(lift)
    else if(['wall','floor','solid'].includes(item.kind))item.z=(item.z??0)+z
  }
  return result
}

const quota=z=>z.toLocaleString('it-IT',{minimumFractionDigits:2,maximumFractionDigits:5,signDisplay:'exceptZero'})+' m'
const markup=`
<style>
#edificio3d{width:min(1360px,96vw);height:92dvh;max-height:96dvh;max-width:98vw;margin:auto;padding:0;overflow:hidden}
#edificio3d[open]{display:grid;grid-template-columns:minmax(0,1fr) clamp(220px,22vw,294px);grid-template-rows:auto minmax(0,1fr)}
#edificio3d header{grid-column:1/-1;padding:12px 18px}
#edificio3d h2{flex:none}
#edificio3d header span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--muted);font-size:14px}
#edificio3d .ed-stage{position:relative;min-width:0;min-height:0;background:#f1f5f8}
#edificio3d canvas{display:block;width:100%;height:100%;touch-action:none;cursor:grab;outline-offset:-3px}
#edificio3d canvas:active{cursor:grabbing}
#edificio3d .ed-zoom{position:absolute;bottom:14px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:3px;padding:4px;background:white;border:1px solid #d5dfe9;border-radius:10px;box-shadow:0 2px 6px #19344f14}
#edificio3d .ed-zoom button{min-width:36px;min-height:36px;font-size:20px}
#edificio3d .ed-zoom button:last-child{padding:0 11px;font-size:14px}
#edificio3d output{width:53px;text-align:center;font-size:13px;font-weight:600}
#edificio3d aside{background:white;min-height:0;overflow:auto;overscroll-behavior:contain;border-left:1px solid var(--line);padding:18px}
#edificio3d aside p{color:var(--muted);font-size:13px;line-height:1.55;margin-top:16px}
#edificio3d .ed-list{margin-top:13px;display:grid;gap:6px}
#edificio3d .ed-list button{justify-content:space-between;padding:10px;text-align:left;border:1px solid var(--line);min-width:0}
#edificio3d .ed-list span{overflow-wrap:anywhere}
#edificio3d .ed-list b{font-size:13px;font-weight:550;white-space:nowrap;font-variant-numeric:tabular-nums}
#edificio3d .ed-list [aria-pressed=true]{color:#1158a8;background:#edf5ff;border-color:#94bce9}
#edificio3d .ed-empty{position:absolute;inset:30% 14px auto;text-align:center;color:var(--muted)}
@media(max-width:740px){
 #edificio3d[open]{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto}
 #edificio3d header{padding:8px 12px}
 #edificio3d h2{font-size:17px}
 #edificio3d aside{border:0;border-top:1px solid var(--line);padding:10px 12px}
 #edificio3d h3{font-size:14px}
 #edificio3d .ed-list{display:flex;overflow:auto;margin-top:6px;padding:2px}
 #edificio3d .ed-list button{flex:none;flex-direction:column;justify-content:center;align-items:start;gap:2px;padding:6px 12px;max-width:185px}
 #edificio3d .ed-list span{max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
 #edificio3d aside p{display:none}
 #edificio3d .ed-zoom{bottom:8px}
}
</style>
<header><h2 id="ed-title">Edificio 3D</h2><span></span><button class="plain" data-close>Chiudi</button></header>
<div class="ed-stage">
 <canvas tabindex="0" aria-label="Edificio in 3D. Ruota con le frecce e regola lo zoom con più e meno."></canvas>
 <p class="ed-empty" hidden>Nessun elemento visibile.</p>
 <div class="ed-zoom">
  <button data-out aria-label="Riduci zoom">−</button><output></output>
  <button data-in aria-label="Aumenta zoom">+</button><button data-fit>Inquadra</button>
 </div>
</div>
<aside><h3>Piani e quote</h3><div class="ed-list"></div>
 <p>Seleziona un piano per vederlo da solo. Il disegno resta invariato.</p>
 <p>Trascina per ruotare. Usa la rotella o due dita per lo zoom. Per spostare la vista, trascina tenendo premuto Maiusc.</p>
</aside>`

export function apriEdificio(scene){
  const opened=document.querySelector('#edificio3d[open]')
  if(opened)return opened
  const dialog=document.createElement('dialog')
  dialog.id='edificio3d'
  dialog.setAttribute('aria-labelledby','ed-title')
  dialog.innerHTML=markup
  const q=selector=>dialog.querySelector(selector)
  q('header span').textContent=scene.name||''
  const canvas=q('canvas'),ctx=canvas.getContext('2d')
  if(!ctx)throw Error('Anteprima 3D non disponibile.')
  const {items}=buildingScene(scene)
  const levels=storeys(scene).filter(s=>!s.hidden).sort((a,b)=>b.z-a.z)
  const pointers=new Map()
  const initial=()=>({plan:false,az:.59,el:.43,zoom:1,panX:0,panY:0})
  let world={items},view=initial(),frame=0,refit=true
  function paint(){
    frame=0
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h||!dialog.open)return
    const scale=Math.min(devicePixelRatio||1,2,3000/Math.max(w,h))
    const width=Math.round(w*scale),height=Math.round(h*scale)
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;canvas.height=height
    }
    if(refit){fit(view,world,w,h);refit=false}
    const cam=camera(w,h,{...view,unit:view.unit*view.zoom,dx:view.dx*view.zoom+view.panX,dy:view.dy*view.zoom+view.panY})
    ctx.setTransform(width/w,0,0,height/h,0,0)
    render(ctx,world,cam,{grid:false,cut:false,shadows:false,building:true})
    overlays(ctx,cam,{draft:[],scene:world,dims:false,showAxis:false})
    q('output').textContent=Math.round(100*view.zoom)+'%'
    q('.ed-empty').hidden=!!world.items.length
  }
  function draw(){if(!frame)frame=requestAnimationFrame(paint)}
  function reset(){view=initial();refit=true;draw()}
  function zoom(k){view.zoom=clamp(view.zoom*k,.2,16);draw()}
  function orbit(x,y){view.az-=x*.008;view.el=clamp(view.el+y*.007,.045,1.52);draw()}
  function pan(x,y){view.panX+=x;view.panY+=y;draw()}
  const list=q('.ed-list')
  for(const level of [null,...levels]){
    const button=document.createElement('button')
    button.dataset.storey=level?.id??''
    button.setAttribute('aria-pressed',String(!level))
    const label=document.createElement('span')
    label.textContent=level?.name??'Tutti i piani'
    button.append(label)
    const ids=new Set(level?.ids)
    if(level){
      const elevation=document.createElement('b')
      elevation.textContent=quota(level.z)
      button.append(elevation)
      button.disabled=!items.some(i=>ids.has(i.id))
    }
    button.onclick=()=>{
      for(const row of list.children)row.setAttribute('aria-pressed',String(row===button))
      world={items:level?items.filter(i=>ids.has(i.id)):items}
      view.zoom=1;view.panX=view.panY=0;refit=true;draw()
    }
    list.append(button)
  }
  q('[data-close]').onclick=()=>dialog.close()
  q('[data-fit]').onclick=reset
  q('[data-in]').onclick=()=>zoom(1.2)
  q('[data-out]').onclick=()=>zoom(1/1.2)
  canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-240,240)*.002))}
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onpointerdown=e=>{
    if(pointers.size>=2)return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.shiftKey||e.button!==0})
  }
  canvas.onpointermove=e=>{
    const a=pointers.get(e.pointerId)
    if(!a)return
    const dx=e.clientX-a.x,dy=e.clientY-a.y
    if(pointers.size===2){
      const b=[...pointers.values()].find(p=>p!==a)
      zoom(Math.max(1,Math.hypot(e.clientX-b.x,e.clientY-b.y))/Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)))
      pan(dx/2,dy/2)
    }else if(a.pan)pan(dx,dy)
    else orbit(dx,dy)
    a.x=e.clientX;a.y=e.clientY
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId)
  canvas.onkeydown=e=>{
    const commands={ArrowLeft:()=>orbit(-12,0),ArrowRight:()=>orbit(12,0),ArrowUp:()=>orbit(0,12),
      ArrowDown:()=>orbit(0,-12),'+':()=>zoom(1.2),'-':()=>zoom(1/1.2),Home:reset}
    if(Object.hasOwn(commands,e.key)){e.preventDefault();commands[e.key]()}
  }
  const resize=new ResizeObserver(()=>{refit=true;draw()})
  dialog.onclose=()=>{resize.disconnect();cancelAnimationFrame(frame);dialog.remove()}
  document.body.append(dialog)
  dialog.showModal()
  resize.observe(canvas)
  draw()
  return dialog
}
