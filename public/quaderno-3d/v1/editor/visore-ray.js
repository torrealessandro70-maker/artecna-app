import { preparaMondo,ingombro } from './visore-mondo.js'
import {vistaFasi} from './fasi.js'

const {max,min,abs,sqrt,sin,cos,floor,pow}=Math
const TAU=Math.PI*2
const sat=x=>max(0,min(1,x))
const fract=x=>x-floor(x)
const mix=(x,y,k)=>x+(y-x)*k
function hash(x,y){
  let n=Math.imul(x,0x1f1f1f1f)^Math.imul(y,0x787bad)
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}
function noise(x,y){
  const u=floor(x),v=floor(y)
  const a=x-u,b=y-v
  const p=a*a*(3-2*a),q=b*b*(3-2*b)
  return mix(mix(hash(u,v),hash(u+1,v),p),mix(hash(u,v+1),hash(u+1,v+1),p),q)
}
// Coordinate nel reticolo metrico usato anche dall'editor. Il calcolo
// inverso individua il singolo listone senza creare poligoni nel modello.
function posa(material,x,y,z){
  const {sample:m,axes:[u,v],rgb}=material
  const p=x*u.x+y*u.y,q=x*v.x+y*v.y+z*v.z
  const X=p*m.cos+q*m.sin,Y=q*m.cos-p*m.sin
  const {pattern,layout,width,height,joint,step}=m
  let a=X,b=Y,i,j,distance
  if(layout==='herringbone'){
    const w=max(width,height),h=min(width,height)
    j=floor((X+Y)/(2*w))
    i=floor((Y-j*w)/h)
    a=X-j*w+i*h;b=Y-j*w-i*h
    if(a<0||a>=w){
      j=floor((X+Y-w)/(2*w))
      i=floor(((j+1)*w-X)/h)+1
      a=Y-j*w-i*h;b=(j+1)*w+(1-i)*h-X
    }
    distance=min(a,w-a,b,h-b)
  }else if(layout==='hex'){
    i=floor(X/(width*.75))
    const localY=()=>height*(fract(Y/height-i*.5)-.5)
    b=localY();a=X-i*width*.75
    if(a<abs(b)*.5*width/height){i--;a+=width*.75;b=localY()}
    distance=min(height*.5-abs(b),(min(a,width-a)-abs(b)*.5*width/height)/sqrt(1+.25*(width/height)**2))
    j=floor(Y/height-i*.5)
  }else{
    j=floor(Y/height);i=floor(X/width-j*step)
    a=X-(i+j*step)*width;b=Y-j*height
    distance=min(a,width-a,b,height-b)
  }
  if(joint>0&&distance<joint*.5)return m.jointRGB
  let f=.9+.18*hash(i,j)+.045*noise(90*a,90*b)
  if(pattern==='cement')f=.9+.1*noise(X*8,Y*8)+.11*noise(X*110,Y*110)
  else if(pattern==='terrazzo'){
    const d=hash(floor(51*X),floor(51*Y))
    f=d<.13?.47:d>.88?1.29:.96+.09*noise(X*30,Y*30)
  }else if(pattern==='wood'||pattern==='herringbone')f*=.87+.22*noise(3*a,86*b)
  else if(pattern==='vein')f*=1-.42*pow(abs(sin((.7*a+b+noise(a*2,b*3)*.27+noise(a*15,b*18)*.05)*12)),46)
  else if(pattern==='travertino')f*=.83+.24*noise(a*3,b*82)
  else if(pattern==='ribbed')f*=.81+.22*sin(a/width*TAU)
  return [f*rgb[0],f*rgb[1],f*rgb[2]]
}
// Campionamento bilineare con ripetizione metrica. Si interpolano
// intensità lineari, per non scurire i bordi ad alto contrasto.
const linear=Float32Array.from({length:256},(_,i)=>pow(i/255,2.2))
export function campionaFoto(f,x,y){
  const u=fract((x*f.cos+y*f.sin)/f.larghezza)*f.w
  const v=fract((x*f.sin-y*f.cos)/f.altezza)*f.h
  const a=floor(u),b=floor(v),c=(a+1)%f.w,d=(b+1)%f.h
  const colore=(x,y,j)=>linear[f.pixel[(x+y*f.w)*4+j]]
  return [0,1,2].map(j=>mix(mix(colore(a,b,j),colore(c,b,j),u-a),mix(colore(a,d,j),colore(c,d,j),u-a),v-b))
}
function finish(material,x,y,z,n){
  const seam=material.seam
  if(seam&&abs(x*seam[0]+y*seam[1]+z*seam[2]-seam[3])<.0015)return material.rgb.map(v=>v*.55)
  if(material.immagine){
    const [u,v]=material.assi
    return campionaFoto(material.immagine,x*u.x+y*u.y,x*v.x+y*v.y+z*v.z)
  }
  if(material.axes)return posa(material,x,y,z)
  const {kind,rgb}=material
  const vertical=abs(n[2])<.7
  const u=vertical?(abs(n[0])>abs(n[1])?y:x):x
  const v=vertical?z:y
  let f=1
  if(material.sample){
    const {pattern,width,height}=material.sample
    const a=u/width,b=v/height
    if(pattern==='cement')f=.9+.1*noise(u*8,v*8)+.11*noise(u*110,v*110)
    else if(pattern==='terrazzo'){
      const d=hash(floor(51*u),floor(51*v))
      f=d<.13?.47:d>.88?1.29:.96+.09*noise(u*30,v*30)
    }else{
      const dx=pattern==='herringbone'?(u+v)*Math.SQRT1_2/height:a
      const dy=pattern==='herringbone'?(v-u)*Math.SQRT1_2/height:b
      const timber=pattern==='herringbone'||pattern==='wood'
      const x=pattern==='herringbone'?fract((dx+floor(dy))/4):fract(dx+(timber?floor(dy)/3:0))
      f=.87+.23*hash(floor(a),floor(b))+.045*noise(90*u,90*v)
      if(timber)f*=.87+.22*noise(3*u,86*v)
      if(pattern==='vein')f*=1-.42*pow(abs(sin((.7*u+v+noise(u*2,v*3)*.27+noise(u*15,v*18)*.05)*12)),46)
      if(pattern==='travertino')f*=.83+.24*noise(u*3,v*82)
      if(pattern==='ribbed')f*=.81+.22*sin(a*TAU)
      if(x<.003/width||fract(dy)<.003/height)f*=.58
    }
    return [f*rgb[0],f*rgb[1],f*rgb[2]]
  }
  if(kind==='rovere'||kind==='noce'){
    const a=vertical?v:u,b=vertical?u:v
    const stripe=b/.175,j=floor(stripe),off=hash(j,3)
    const board=(a+off*1.25)/1.35
    const variation=hash(floor(board),j)
    const vein=b+.014*noise(1.7*a,7*b)+.01*noise(.51*a,9*b)
    f=.8+.24*variation+.14*noise(a*4,vein*48)+.06*sin(vein*580+off*7)+.035*noise(a*45,b*280)
    if(fract(stripe)<.009||fract(board)<.0014)f*=.54
  }else if(kind==='mattone'||kind==='tegole'){
    const roof=kind==='tegole'
    const j=v/(roof?.28:.073),i=u/(roof?.21:.247)+(floor(j)%2)*.5
    if(fract(i)<(roof?.013:.037)||fract(j)<(roof?.03:.124))return roof?[.07,.04,.027]:[.48,.44,.38]
    f=.73+.38*hash(floor(i),floor(j))+.15*noise(u*80,v*80)
    if(roof)f*=.9+.2*sin(i*TAU)
  }else if(kind==='marmo'||kind==='pietra'){
    f=.87+.1*noise(u*4,v*4)+.09*hash(floor(u/.6),floor(v/.6))
    if(kind==='marmo'){
      const vein=sin((u*.7+v+noise(u*1.51,v*2.7)*.4+.12*noise(u*8,v*6)+.02*noise(u*47,v*40))*10)
      f*=1-.36*pow(abs(vein),52)
    }else f+=.12*noise(u*110,v*110)
    if(fract(u/.6)<.004||fract(v/.6)<.004)f*=.6
  }else if(kind==='cemento')f=.8+.19*noise(u*4,v*5)+.22*noise(u*125,v*125)
  else if(kind==='erba')f=.44+.45*noise(u*2,v*2)+.55*noise(u*178,v*178)
  else if(kind==='intonaco')f=.98+.035*noise(u*250,v*250)
  return [f*rgb[0],f*rgb[1],f*rgb[2]]
}

function hierarchy(items){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  for(const t of items)for(let k=0;k<3;k++){
    lo[k]=min(lo[k],t.lo[k]);hi[k]=max(hi[k],t.hi[k])
  }
  if(items.length<=6)return {lo,hi,items}
  let axis=0
  for(let k=1;k<3;k++)if(hi[k]-lo[k]>hi[axis]-lo[axis])axis=k
  items.sort((a,b)=>a.centroid[axis]-b.centroid[axis])
  const m=items.length>>1
  return {lo,hi,axis,left:hierarchy(items.slice(0,m)),right:hierarchy(items.slice(m))}
}

function intersector(tree){
  const stack=[]
  return function cast(x,y,z,dx,dy,dz,limit=1e6,shadow=false) {
    const ix=1/(dx||1e-14),iy=1/(dy||1e-14),iz=1/(dz||1e-14)
    let hit=null,best=limit,j=0
    stack[j++]=tree
    while(j){
      const node=stack[--j],lo=node.lo,hi=node.hi
      const x0=(lo[0]-x)*ix,x1=(hi[0]-x)*ix
      const y0=(lo[1]-y)*iy,y1=(hi[1]-y)*iy
      const z0=(lo[2]-z)*iz,z1=(hi[2]-z)*iz
      if(max(.00001,min(x0,x1),min(y0,y1),min(z0,z1))>min(best,max(x0,x1),max(y0,y1),max(z0,z1))+1e-9)continue
      if(!node.items){
        const d=node.axis===0?dx:node.axis===1?dy:dz
        stack[j++]=d>=0?node.right:node.left
        stack[j++]=d>=0?node.left:node.right
        continue
      }
      for(const item of node.items){
        if(shadow&&item.mat.kind==='vetro')continue
        const {a,u,v}=item
        const px=dy*v[2]-dz*v[1],py=dz*v[0]-dx*v[2],pz=dx*v[1]-dy*v[0]
        const det=u[0]*px+u[1]*py+u[2]*pz
        if(abs(det)<1e-12)continue
        const tx=x-a[0],ty=y-a[1],tz=z-a[2]
        const b=(tx*px+ty*py+tz*pz)/det
        if(b< -1e-9||b>1.000000001)continue
        const qx=ty*u[2]-tz*u[1],qy=tz*u[0]-tx*u[2],qz=tx*u[1]-ty*u[0]
        const c=(dx*qx+dy*qy+dz*qz)/det
        if(c< -1e-9||b+c>1.000000001)continue
        const t=(v[0]*qx+v[1]*qy+v[2]*qz)/det
        if(t<=.00001||t>=best)continue
        if(shadow)return {t,item}
        best=t;hit=item
      }
    }
    return hit?{t:best,item:hit}:null
  }
}

// Stessa camera e stesso piano d'appoggio per le due metà, anche quando
// un elemento estremo compare solo prima o solo dopo i lavori.
export function creaMotore(scene,cfg){
  const intero=scene.confronto||scene
  if(!['before','after','split'].includes(cfg.fase))return motore(scene,cfg)
  const base={...cfg,quadro:ingombro(intero)}
  if(cfg.fase!=='split')return motore(vistaFasi(intero,cfg.fase),base)
  const prima=motore(vistaFasi(intero,'before'),base)
  const dopo=motore(vistaFasi(intero,'after'),base)
  const soglia=cfg.separatore??.5
  return {
    pick:(x,y,r)=>(x<soglia?prima:dopo).pick(x,y,r),
    rows(w,h,first,last,samples,mode=1){
      const out=new Uint8ClampedArray((last-first)*w*4),k=Math.round(w*soglia)
      prima.rows(w,h,first,last,samples,mode,0,k,out)
      dopo.rows(w,h,first,last,samples,mode,k,w,out)
      return out
    }
  }
}

function motore(scene,cfg){
  const world=preparaMondo(scene,cfg)
  if(!world)throw Error('Modello senza superfici da visualizzare.')
  const cast=intersector(hierarchy(world.triangles))
  const {az,el,origin,target,ortho,span,tan,light,altitude,sky,shadows}=cfg
  // Come nel modellatore, direzione zero lungo X positivo.
  const direction=cfg.direction+Math.PI/2
  const ca=cos(az),sa=sin(az),se=sin(el),ce=cos(el)
  const sx=sin(direction)*cos(altitude),sy=-cos(direction)*cos(altitude),sz=sin(altitude)
  const sun=[1,.78+.23*sz,.6+.33*sz]
  const luci=(cfg.luci||[]).filter(l=>l.potenza>0).map(l=>{
    const fredda=sat((l.kelvin-2700)/3800)
    return {...l,rgb:[1,.46+.54*fredda,.16+.84*fredda]}
  })
  const eye=ortho?target:origin
  const distance=world.box.radius*4+10
  let seed=1
  function rnd(){
    seed=(Math.imul(seed,1664525)+1013904223)|0
    return (seed>>>0)/4294967296
  }
  function atmosphere(dx,dy,dz){
    const t=pow(sat(dz),.55)
    const glow=pow(max(0,dx*sx+dy*sy+dz*sz),200)*2*light
    return [(1.01-.68*t)*sky+glow,(1.09-.47*t)*sky+.9*glow,(1.22-.19*t)*sky+.76*glow]
  }
  // Diffusione indiretta pesata sul coseno, riflessione e trasmissione dielettrica.
  function trace(x,y,z,dx,dy,dz,mode,depth=0){
    const hit=cast(x,y,z,dx,dy,dz)
    if(!hit)return atmosphere(dx,dy,dz)
    const {item,t}=hit,{n,mat}=item
    x+=dx*t;y+=dy*t;z+=dz*t
    const dot=n[0]*dx+n[1]*dy+n[2]*dz,sg=dot>0?-1:1
    const nx=n[0]*sg,ny=n[1]*sg,nz=n[2]*sg
    const vDot=abs(dot)
    const rgb=finish(mat,x,y,z,n)
    const bx=x+nx*.00005,by=y+ny*.00005,bz=z+nz*.00005
    const rx=dx+2*vDot*nx,ry=dy+2*vDot*ny,rz=dz+2*vDot*nz
    const fresnel=.04+.96*pow(1-sat(vDot),5)
    if(mat.kind==='vetro'){
      if(depth>=2)return [.45,.64,.76]
      if(mat.rough>.1){
        // Il satinato diffonde la luce. Campionare il piano della lastra
        // verticale mantiene il raggio trasmesso oltre il vetro da entrambi i lati.
        const phi=TAU*rnd(),r=mat.rough*.42*sqrt(rnd())
        const tx=dx-ny*r*cos(phi),ty=dy+nx*r*cos(phi),tz=dz+r*sin(phi)
        const inv=1/sqrt(tx*tx+ty*ty+tz*tz)
        const through=trace(x+dx*.0001,y+dy*.0001,z+dz*.0001,tx*inv,ty*inv,tz*inv,0,depth+1)
        const diffuse=.56*sky+.22*light*abs(nx*sx+ny*sy+nz*sz)
        const reflected=atmosphere(rx,ry,rz)
        return through.map((v,k)=>mix(rgb[k]*mix(v,diffuse,.78),reflected[k],fresnel))
      }
      const a=trace(x+dx*.0001,y+dy*.0001,z+dz*.0001,dx,dy,dz,mode,depth+1)
      const b=mode?trace(bx,by,bz,rx,ry,rz,0,2):atmosphere(rx,ry,rz)
      return a.map((v,k)=>mix(v*(.72+.25*rgb[k]),b[k],.09+.91*fresnel))
    }
    let lx=sx,ly=sy,lz=sz
    const quality=mode>1&&depth===0
    if(quality){
      const r=(cfg.morbidezza??.045)*sqrt(rnd()),a=TAU*rnd()
      lx+=r*cos(a)*cos(direction)+r*sin(a)*sin(direction)*sz
      ly+=r*cos(a)*sin(direction)-r*sin(a)*cos(direction)*sz
      lz-=r*sin(a)*cos(altitude)
    }
    let sunDot=max(0,nx*lx+ny*ly+nz*lz)
    if(shadows&&sunDot&&light&&cast(bx,by,bz,lx,ly,lz,1e5,true))sunDot=0
    // Le sorgenti sferiche campionano una posizione diversa ad ogni
    // raggio del render. La visibilità termina sulla lampada, evitando
    // ombre da oggetti posti oltre la sorgente.
    let red=0,green=0,blue=0
    for(const l of luci){
      let X=l.p[0]-bx,Y=l.p[1]-by,Z=l.p[2]-bz
      if(quality&&l.raggio>0){
        const phi=rnd()*TAU,r=l.raggio,h=2*rnd()-1,a=r*sqrt(1-h*h)
        X+=a*cos(phi);Y+=a*sin(phi);Z+=r*h
      }
      const d2=X*X+Y*Y+Z*Z,d=sqrt(d2)
      if(d<1e-5)continue
      X/=d;Y/=d;Z/=d
      const coseno=nx*X+ny*Y+nz*Z
      if(coseno<=0||shadows&&cast(bx,by,bz,X,Y,Z,d,true))continue
      const riflesso=pow(sat(rx*X+ry*Y+rz*Z),max(6,2/(mat.rough**3)))
      const intensita=l.potenza*(coseno+riflesso*.45)/(d2+l.raggio*l.raggio+.02)
      red+=intensita*l.rgb[0];green+=intensita*l.rgb[1];blue+=intensita*l.rgb[2]
    }
    const diffuse=max(.1,.39+.17*nz-.092*nx+.058*ny)*sky
    const specAngle=sat(rx*lx+ry*ly+rz*lz)
    const spec=pow(specAngle,max(5,2/(mat.rough**3)))*min(3,.16/mat.rough)
    const gloss=(1-mat.rough)**2
    const reflect=mat.metal*.84+(1-mat.metal)*gloss*fresnel
    let ambient=diffuse,indirect=null,reflection=null
    if(quality&&mat.kind!=='base'){
      const phi=rnd()*TAU,rho=sqrt(rnd()),a=cos(phi)*rho,b=sin(phi)*rho,c=sqrt(1-rho*rho)
      const len=sqrt(nx*nx+ny*ny)
      const tx=len>1e-7?-ny/len:1,ty=len>1e-7?nx/len:0
      const ux=nx*c+tx*a-nz*ty*b,uy=ny*c+ty*a+nz*tx*b,uz=nz*c+(nx*ty-ny*tx)*b
      const o=cast(bx,by,bz,ux,uy,uz,1e4)
      if(o&&o.item.mat.kind!=='vetro'){
        const ao=1/(1+o.t*3.5)
        ambient*=.74-.49*ao
        const albedo=o.item.mat.immagine?finish(o.item.mat,bx+ux*o.t,by+uy*o.t,bz+uz*o.t,o.item.n):o.item.mat.rgb
        const nl=abs(o.item.n[0]*sx+o.item.n[1]*sy+o.item.n[2]*sz)
        const mx=bx+ux*o.t+sx*.0001,my=by+uy*o.t+sy*.0001,mz=bz+uz*o.t+sz*.0001
        const bounce=nl*light*.1*(!shadows||!cast(mx,my,mz,sx,sy,sz,1e5,true)?1:0)
        indirect=albedo.map((v,i)=>v*(.14*sky+bounce*sun[i])*(1-ao*.4))
      }else ambient+=.053*sky
    }
    if(reflect>.012)reflection=mode&&depth===0?trace(bx,by,bz,rx,ry,rz,0,2):atmosphere(rx,ry,rz)
    return rgb.map((v,i)=>{
      const fill=ambient*(.955+i*.043)+(indirect?.[i]||0)
      const lit=v*(fill+sunDot*light*sun[i]+(i===0?red:i===1?green:blue))+spec*light*sunDot*sun[i]
      return reflection?mix(lit,reflection[i]*((1-mat.metal)+v*mat.metal),reflect):lit
    })
  }
  const tone=x=>255*pow(sat((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14)),1/2.2)
  function pick(x,y,ratio){
    const t=ortho?span*.5:tan
    const u=(2*x-1)*ratio*t,v=(1-2*y)*t
    const X=u*ca-v*sa*se,Y=-u*sa-v*ca*se,Z=v*ce
    const inv=1/sqrt(1+u*u+v*v)
    const p=ortho?[eye[0]+X+distance*sa*ce,eye[1]+Y+distance*ca*ce,eye[2]+Z+distance*se]:eye
    const dir=ortho?[-sa*ce,-ca*ce,-se]:[(X-sa*ce)*inv,(Y-ca*ce)*inv,(Z-se)*inv]
    const hit=cast(...p,...dir)
    if(!hit?.item.oggetto)return null
    const {oggetto,faccia,mat,n}=hit.item
    const s=n[0]*dir[0]+n[1]*dir[1]+n[2]*dir[2]>0?-1:1
    return {oggetto,faccia,codice:mat.codice,vetro:mat.kind==='vetro',
      p:p.map((x,j)=>x+dir[j]*hit.t),normale:n.map(x=>s*x)}
  }
  function rows(w,h,first,last,samples,mode=1,left=0,right=w,bytes=new Uint8ClampedArray((last-first)*w*4)){
    const edge=ortho?span*.5:tan
    const du=edge*2/h
    for(let y=first;y<last;y++)for(let x=left;x<right;x++){
      let k=4*((y-first)*w+x)
      seed=(Math.imul(y*w+x+1,0x85ebca6b)^0x9e3779b9)|0
      let r=0,g=0,b=0
      for(let s=0;s<samples;s++){
        const jx=samples===1?.5:(s+rnd())/samples
        const jy=samples===1?.5:fract(.618033989*s+.25+rnd()/samples)
        const u=(x+jx-w*.5)*du,v=(h*.5-y-jy)*du
        const X=u*ca-v*sa*se,Y=-u*sa-v*ca*se,Z=v*ce
        const length=ortho?1:1/sqrt(1+u*u+v*v)
        const a=ortho
          ?trace(eye[0]+X+distance*sa*ce,eye[1]+Y+distance*ca*ce,eye[2]+Z+distance*se,-sa*ce,-ca*ce,-se,mode)
          :trace(eye[0],eye[1],eye[2],(X-sa*ce)*length,(Y-ca*ce)*length,(Z-se)*length,mode)
        r+=a[0];g+=a[1];b+=a[2]
      }
      bytes[k++]=tone(r/samples);bytes[k++]=tone(g/samples);bytes[k++]=tone(b/samples);bytes[k++]=255
    }
    return bytes
  }
  return {rows,cast,pick}
}
