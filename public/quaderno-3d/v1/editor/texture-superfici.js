import {campioni} from './superfici.js'
export const rivestimenti=new Map([...campioni].map(([key,value])=>[key.replaceAll('-','_'),value]))
export const tinte=Object.fromEntries([...rivestimenti].map(([key,{name,color}])=>[key,[name,color]]))

// Reticolo in metri reali, ancorato al mondo. Le venature proseguono
// oltre il bordo della singola faccia e l'anteprima non scrive sul modello.
export function disegnaFinitura(ctx,unit,mat,left,right,bottom,top){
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
