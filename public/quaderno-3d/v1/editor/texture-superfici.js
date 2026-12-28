import {campioni} from './superfici.js'
export const rivestimenti=new Map([...campioni].map(([key,value])=>[key.replaceAll('-','_'),value]))
export const tinte=Object.fromEntries([...rivestimenti].map(([key,{name,color}])=>[key,[name,color]]))

// Reticolo in metri reali, ancorato al mondo. Le venature proseguono
// oltre il bordo della singola faccia e l'anteprima non scrive sul modello.
export function disegnaFinitura(ctx,unit,mat,left,right,bottom,top){
  if(mat.layout==='plain')return
  if(mat.layout){
    if(mat.pattern==='terrazzo')disegnaFinitura(ctx,unit,{pattern:'terrazzo'},left,right,bottom,top)
    return posa(ctx,unit,mat,left,right,bottom,top)
  }
  const {pattern,width,height}=mat
  if(pattern==='cement')return
  const dx=Math.max(width,(right-left)/44),dy=Math.max(height,(top-bottom)/44)
  const joint=Math.max(.65/unit,.0025)
  const mark=(x,y,w,h,fill)=>{ctx.fillStyle=fill;ctx.fillRect(x,y,w,h)}
  const dark='#34271940',light='#fffbec50'
  if(pattern==='herringbone'){
    const a=dy*Math.SQRT2,b=dx*Math.SQRT2
    ctx.save()
    const step=Math.max(dy,(right-left)/42,(top-bottom)/42)
    for(let i=Math.floor(left/a)-2;i<right/a+2;i++){
      for(let j=Math.floor(bottom/b)-1;j<top/b+1;j++){
        ctx.save();ctx.translate(a*i,b*j);ctx.rotate(-Math.PI/4)
        for(const [x,y,w,h] of [[0,0,dx,step],[dx,0,step,dx]]){
          mark(x,y,w,h,(i+j)%3?'#5c34121b':'#ffebc423')
          ctx.strokeStyle=dark;ctx.lineWidth=joint;ctx.strokeRect(x,y,w,h)
        }
        ctx.restore()
      }
    }
    ctx.restore()
    return
  }
  if(pattern==='terrazzo'){
    const step=Math.max(.065,3/unit,(top-bottom)/48,(right-left)/48)
    const shades=['#f5efd7aa','#854d3b88','#26363978','#e6ac6366','#48605d7a']
    for(let i=Math.floor(left/step);i*step<right;i++)for(let j=Math.floor(bottom/step);j*step<top;j++){
      const n=Math.sin(45*i+19*j)
      mark((i+n*.28)*step,(j+.44*Math.cos(i-5*j))*step,(.17+n*.06)*step,(.2+n*.13)*step,shades[Math.abs(3*i+j)%5])
    }
    return
  }
  for(let j=Math.floor(bottom/dy);j*dy<top;j++){
    const y=j*dy
    const off=pattern==='wood'?(j%3)/3:mat.material==='mattone'?.5*(j%2):0
    for(let i=Math.floor(left/dx-off);(i+off)*dx<right;i++){
      const x=(i+off)*dx
      mark(x,y,dx,dy,(i+2*j)%3?'#3018000d':'#fff9e819')
      mark(x,y,joint,dy,dark)
      mark(x,y,dx,joint,dark)
      if(pattern==='ribbed'){
        mark(x+joint,y,dx*.23,dy,light)
        mark(x+dx*.74,y,dx*.26,dy,dark)
      }
      if(pattern==='vein'||pattern==='travertino'||pattern==='wood'){
        const vein=pattern==='vein',count=vein?3:6
        for(let l=0;l<count;l++){
          ctx.beginPath()
          for(let k=0;k<=14;k++){
            const t=k/14,r=Math.sin(i*61+j*74+l*13+2*k)+.47*Math.sin(k*7+l)
            const a=(l+.45)/count
            const v=vein?.12+a*.54+.24*t+r*.065:a+r*.025
            const pos=[x+t*dx,y+v*dy]
            if(k)ctx.lineTo(...pos)
            else ctx.moveTo(...pos)
          }
          ctx.lineWidth=Math.max(.45/unit,(l%2?1.4:3)*.001)
          ctx.strokeStyle=vein?(l%2?light:dark):l%2?'#55341629':'#fff6df30';ctx.stroke()
        }
      }
    }
  }
}

// Il formato nominale è il passo di posa in metri, fuga compresa.
// Le impostazioni di un oggetto non modificano mai il campione di catalogo.
const formati={
  mattone:[.32,.105,'tile'],tegole:[.19,.33,'ribbed'],rovere:[1.32,.18,'wood'],
  noce:[1.52,.2,'wood'],pietra:[.6,.6,'tile'],marmo:[.84,.84,'vein'],cemento:[1.5,.75,'cement']
}
export function campionePosa(material,finish){
  const [width,height,pattern]=formati[material]||[.6,.6,'tile']
  const sample=rivestimenti.get(material)||{material,width,height,pattern}
  if(!finish)return sample
  let layout=finish.layout
  if(layout==='original'){
    if(!finish.joint&&['intonaco','cemento','erba','vetro','metallo','pv_microcemento'].includes(material))layout='plain'
    else if(sample.pattern==='herringbone')layout='herringbone'
    else if(['pv_cotto_esagono','pv_mosaico_rosa'].includes(material))layout='hex'
    else if(sample.pattern==='wood')layout='third'
    else if(sample.material==='mattone'||['pv_gres_ardesia','pv_metro','pv_pietra_spacco'].includes(material))layout='half'
    else layout='straight'
  }
  const theta=(finish.angle+(layout==='herringbone'?(finish.width>=finish.height?-45:45):0))*Math.PI/180
  return {...sample,...finish,layout,theta,cos:Math.cos(theta),sin:Math.sin(theta),
    step:layout==='half'?.5:layout==='third'?1/3:0}
}

// Stessi assi locali in pianta, viste inclinate e visore. La direzione non
// cambia se si guarda la stessa parete da dietro o si divide il muro.
export function assiPosa(x=0,y=0,z=1){
  const r=Math.hypot(x,y)
  if(r<1e-8)return [{x:1,y:0},{x:0,y:1,z:0}]
  const d=(Math.abs(y)>=Math.abs(x)?-y:x)<0?-1:1
  return [{x:-d*y/r,y:d*x/r},{x:-x*z/r,y:-y*z/r,z:r}]
}

const trame=new Map()
function posa(ctx,unit,m,left,right,bottom,top){
  const {width:w,height:h,sin:s,cos:c,theta,layout,step,joint,grout,pattern}=m
  if(!(w>0&&h>0&&unit>0)||![w,h,left,right,bottom,top,theta,unit].every(Number.isFinite))return
  const spine=layout==='herringbone',hex=layout==='hex'
  const a=spine?Math.max(w,h):w,b=spine?Math.min(w,h):h
  const xs=[],ys=[]
  for(const x of [left,right])for(const y of [bottom,top]){
    xs.push(c*x+s*y);ys.push(c*y-s*x)
  }
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys)
  const nx=(x1-x0)/a+2,ny=(y1-y0)/b+2
  // Per mosaici estesi ripetere una piccola trama a passo esatto. Evita
  // milioni di operazioni e non altera il formato al variare dello zoom.
  if(nx*ny>1200||spine&&(x1-x0+y1-y0)/b>800){
    const W=spine?Math.SQRT2*a:hex?1.5*a:3*a
    const H=spine?Math.SQRT2*b:(step===.5||hex?2:3)*b
    const pixels=size=>Math.max(8,Math.min(768,Math.ceil(size*unit*1.5)))
    const pw=pixels(W),ph=pixels(H)
    if(!ctx.createPattern)return
    const key=[pattern,layout,w,h,joint,grout,unit].join('/')
    let canvas=trame.get(key)
    if(!canvas){
      canvas=globalThis.OffscreenCanvas?new OffscreenCanvas(pw,ph):ctx.canvas?.ownerDocument?.createElement('canvas')
      if(!canvas)return
      canvas.width=pw;canvas.height=ph
      const tile=canvas.getContext('2d')
      tile.scale(pw/W,ph/H)
      if(spine){
        tile.rotate(-Math.PI/4)
        draw(tile,-H*Math.SQRT1_2,W*Math.SQRT1_2,0,(W+H)*Math.SQRT1_2)
      }else draw(tile,0,W,0,H)
      if(trame.size>=6)trame.delete(trame.keys().next().value)
      trame.set(key,canvas)
    }
    const repeat=ctx.createPattern(canvas,'repeat')
    if(!repeat)return
    ctx.save()
    ctx.rotate(theta+(spine?Math.PI/4:0));ctx.scale(W/pw,H/ph)
    const reach=2*Math.max(Math.abs(x0),Math.abs(y0),Math.abs(x1),Math.abs(y1))
    ctx.fillStyle=repeat;ctx.fillRect(-reach*pw/W,-reach*ph/H,2*reach*pw/W,2*reach*ph/H)
    ctx.restore()
    return
  }
  ctx.save();ctx.rotate(theta)
  draw(ctx,x0,x1,y0,y1)
  ctx.restore()

  function draw(g,l,r,lo,hi){
    const line=joint>0?Math.min(Math.min(a,b)*.98,Math.max(.65/unit,joint)):0
    const wood=pattern==='wood'||pattern==='herringbone'||pattern==='travertino'
    const tile=(x,y,index,turn=false)=>{
      g.save();g.translate(x,y)
      if(turn)g.rotate(Math.PI/2)
      g.fillStyle=index%3?'#3018000d':'#fff9e819'
      if(hex){
        g.beginPath()
        g.moveTo(0,b*.5);g.lineTo(a*.25,0);g.lineTo(a*.75,0);g.lineTo(a,b*.5)
        g.lineTo(a*.75,b);g.lineTo(a*.25,b);g.closePath();g.fill()
      }else{
        g.fillRect(0,0,a,b)
        if(pattern==='ribbed'){
          g.fillStyle='#fffbec50';g.fillRect(0,0,a*.23,b)
          g.fillStyle='#34271940';g.fillRect(a*.74,0,a*.26,b)
        }else if(wood||pattern==='vein'){
          const count=wood?6:3
          for(let k=0;k<count;k++){
            g.beginPath()
            for(let t=0;t<=12;t++){
              const v=(k+.5)/count+(wood?0:.24*(t/12-.5))+Math.sin(t*7+index+k*17)*(wood?.028:.05)
              if(t)g.lineTo(a*t/12,b*v)
              else g.moveTo(0,b*v)
            }
            g.lineWidth=Math.max(.5/unit,wood?.001:.003)
            g.strokeStyle=k%2?'#fffbec50':'#34271935';g.stroke()
          }
        }
      }
      if(line){
        g.lineWidth=line;g.strokeStyle=grout
        if(hex)g.stroke()
        else g.strokeRect(0,0,a,b)
      }
      g.restore()
    }
    if(spine){
      // Due listoni per cella, traslati lungo (a,a) e (-b,b).
      for(let j=Math.floor((l+lo)/(2*a))-1;j<=(r+hi)/(2*a);j++){
        const d=j*a
        const first=Math.floor(Math.max((lo-d-a)/b,(d-r)/b))
        const last=Math.ceil(Math.min((hi-d)/b,(d+a+b-l)/b))
        for(let i=first;i<=last;i++){
          const x=d-i*b,y=d+i*b
          if(x<r&&x+a>l&&y<hi&&y+b>lo)tile(x,y,j+i)
          if(x+a<r&&x+a+b>l&&y<hi&&y+a>lo)tile(x+a+b,y,j+i+1,true)
        }
      }
    }else if(hex){
      for(let i=Math.floor(l/(a*.75))-1;i<r/(a*.75);i++){
        const off=Math.abs(i%2)*.5
        for(let j=Math.floor(lo/b-off);j+off<hi/b;j++)tile(i*.75*a,(j+off)*b,Math.abs(i%2)+Math.abs(j%2))
      }
    }else{
      for(let j=Math.floor(lo/b);j<hi/b;j++){
        const off=(j*step)%1
        for(let i=Math.floor(l/a-off);i+off<r/a;i++)tile((i+off)*a,j*b,i+j)
      }
    }
  }
}
