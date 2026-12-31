import {latoSKP,originale} from './dati-skp.js'

// Decodifica solo immagini incorporate nel disegno. La chiave sopravvive
// ai cloni del modello durante le modifiche, senza mantenere intere scene.
let catalogo
const immagini=new Map()
function carica(t,id,aggiorna){
  if(typeof Image==='undefined'||typeof DOMMatrix==='undefined')return
  if(catalogo!==id){immagini.clear();catalogo=id}
  if(!immagini.has(t.data)){
    const tipo=t.data.startsWith('/9j/')?'jpeg':t.data.startsWith('iVBOR')?'png':''
    if(!tipo||immagini.size>=128)return
    const img=new Image()
    img.onload=()=>{if(catalogo===id)aggiorna?.()}
    img.src='data:image/'+tipo+';base64,'+t.data
    immagini.set(t.data,img)
  }
  const img=immagini.get(t.data)
  if(img.complete&&img.naturalWidth&&img.naturalHeight)return img
}

export function aspettoFaccia(s,a,ix,retro,loop){
  const m=latoSKP(s,a,ix,retro)
  if(!m)return
  const side=a.sides[ix],pins=side[retro?3:2]||side[retro?2:3]
  if(!m.texture||!pins)return {color:m.color,opacity:m.opacity}
  return {color:m.color,opacity:m.opacity,immagine:{texture:m.texture,pins,loop,id:s.id}}
}

// Il Quaderno usa una vista ortografica. Tre punti di posa bastano per
// ricavare la trasformazione della trama anche su una faccia inclinata.
export function tramaSKP(ctx,c,{texture,pins,loop,id},aggiorna){
  const img=carica(texture,id,aggiorna)
  if(!img)return
  const points=[]
  for(let k=0;k<9;k+=3){
    const p=loop[pins[k]]
    if(!p)return
    const {x,y}=c.project(p.x,p.y,p.z)
    points.push({x,y,u:pins[k+1]*img.naturalWidth,v:-pins[k+2]*img.naturalHeight})
  }
  const [p,q,r]=points,U=q.u-p.u,V=q.v-p.v,S=r.u-p.u,T=r.v-p.v
  const det=U*T-V*S
  if(Math.abs(det)<1e-10)return
  const x=q.x-p.x,y=q.y-p.y,z=r.x-p.x,w=r.y-p.y
  const a=(x*T-z*V)/det,b=(y*T-w*V)/det,d=(w*U-y*S)/det,h=(z*U-x*S)/det
  if(Math.abs(a*d-b*h)<1e-10)return
  const pattern=ctx.createPattern(img,'repeat')
  if(!pattern?.setTransform)return
  pattern.setTransform(new DOMMatrix([a,b,h,d,p.x-a*p.u-h*p.v,p.y-b*p.u-d*p.v]))
  ctx.fillStyle=pattern
  ctx.fill()
}

export function descrizioneSKP(items,s){
  if(!s)return ''
  const nomi=new Set()
  for(const item of items){
    const a=originale(item,s)
    if(!a)return ''
    for(const f of a.sides){
      for(const k of f.slice(0,2)){
        const m=s.materials[k]??s.materials[a.inherited]
        if(m)nomi.add(m.name)
      }
    }
  }
  if(nomi.size>2)return nomi.size+' materiali SketchUp'
  return [...nomi].join(' · ')
}
