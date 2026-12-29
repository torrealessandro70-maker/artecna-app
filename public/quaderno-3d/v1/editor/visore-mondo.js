import {zoneFaccia} from './linea-faccia.js'
// Geometria in metri, z verso l'alto. Le sezioni del visore sono temporanee.
import { ShapeUtils, Vector2 } from '../vendor/three.triangulation.min.js'
import {rivestimenti,campionePosa,assiPosa} from './texture-superfici.js'
import {sezioniInfisso,coloreTelaio} from './porte.js'
import {anteFinestra,coloriInfissi,manigliaStandard} from './finestre.js'

const EPS=1e-8
const min=Math.min,max=Math.max,abs=Math.abs
const add=(a,b)=>a.map((v,k)=>v+b[k])
const sub=(a,b)=>a.map((v,k)=>v-b[k])
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const xyz=(p,z)=>[p.x,p.y,z??p.z]
const color=(hex='#ece6de')=>[1,3,5].map(i=>Math.pow(parseInt(hex.slice(i,i+2),16)/255,2.2))
const coating={
  vetro:[.08,.0],metallo:[.19,.84],marmo:[.23,0],pietra:[.66,0],noce:[.38,0],rovere:[.42,0],
  tegole:[.77,0],mattone:[.79,0],intonaco:[.88,0],erba:[.92,0],cemento:[.82,0]
}
function surface(kind,hex,finish) {
  const codice=kind
  const custom=finish&&campionePosa(kind,finish)
  const sample=custom&&custom.layout!=='plain'?custom:rivestimenti.get(kind)
  if(sample?.layout)sample.jointRGB=color(sample.grout)
  if(sample)kind=sample.material
  const [rough,metal]=coating[kind]||[.68,0]
  return {kind,codice,rough,metal,rgb:color(hex),...(sample?{sample}:{})}
}

// All'ingresso a piedi, privilegia una finestra della stanza in cui si parte.
export function direzioneInterna(scene,[x,y,z]){
  const walls=scene.items.filter(w=>w.kind==='wall'&&(w.z||0)<=z+1.6&&(w.z||0)+w.h>z+1.6)
  let score=0,heading
  for(const w of walls){
    const u=w.b.x-w.a.x,v=w.b.y-w.a.y,L=Math.hypot(u,v)
    if(L<EPS)continue
    for(const o of w.openings){
      const dx=w.a.x-x+u*o.at/L,dy=w.a.y-y+v*o.at/L
      const d=Math.hypot(dx,dy),weight=(o.kind==='window'?3:1)*o.w/d
      if(d<.1||weight<=score)continue
      const hidden=walls.some(other=>{
        if(other===w)return false
        const a=other.a.x-x,b=other.a.y-y,du=other.b.x-other.a.x,dv=other.b.y-other.a.y
        const det=dx*dv-dy*du
        if(abs(det)<EPS)return false
        const t=(a*dv-b*du)/det,s=(a*dy-b*dx)/det
        return t>EPS&&t<1-EPS&&s>=0&&s<=1
      })
      if(!hidden){heading=Math.atan2(-dx,-dy);score=weight}
    }
  }
  return heading
}

// Gli scarti delle testate sono misurati sul fianco positivo del muro.
// Il fianco opposto ha lo stesso scarto a segno cambiato.
function asseMuro(w){
  const {a,b}=w,t=w.t/2,z=w.z||0,len=Math.hypot(b.x-a.x,b.y-a.y)
  const u=(b.x-a.x)/(len||1),v=(b.y-a.y)/(len||1)
  function P(x,y,h,muratura=false){
    if(muratura&&t>EPS){
      const scarto=x===0?w.cutA:x===len?w.cutB:0
      if(scarto)x+=scarto*y/t
    }
    return [a.x+x*u-y*v,a.y+x*v+y*u,h+z]
  }
  return {len,t,u,v,P}
}

export function ingombro(scene){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
  let interno
  function include(p,z=0){
    const a=xyz(p,z)
    for(let i=0;i<3;i++){lo[i]=min(lo[i],a[i]);hi[i]=max(hi[i],a[i])}
  }
  for(const i of scene.items){
    const z=i.z||0
    if(i.kind==='path')continue
    if(i.kind==='wall'){
      if(i.cutA||i.cutB){
        const {len,t,P}=asseMuro(i)
        for(const x of [0,len])for(const y of [-t,t]){
          const [X,Y]=P(x,y,0,true)
          include({x:X,y:Y},z);include({x:X,y:Y},z+i.h)
        }
      }else for(const p of [i.a,i.b]){include({x:p.x-i.t/2,y:p.y-i.t/2},z);include({x:p.x+i.t/2,y:p.y+i.t/2},z+i.h)}
    }else if(i.kind==='mesh'||i.kind==='face'){
      for(const p of i.kind==='face'?i.points:i.vertices)include(p,p.z)
    }else if(['solid','floor'].includes(i.kind)) {
      for(const p of i.points){include(p,z);include(p,i.kind==='floor'?z-i.h:z+i.h)}
      if(!interno&&i.kind==='floor'){
        const f=i.points
        interno=[...['x','y'].map(k=>f.reduce((s,p)=>s+p[k],0)/f.length),z]
      }
    }
  }
  if(!Number.isFinite(lo[0]))return null
  const size=sub(hi,lo),center=add(hi,lo).map(a=>a/2)
  return {lo,hi,size,center,radius:max(.35,Math.hypot(...size)/2),interno:interno||[center[0],center[1],lo[2]]}
}

// Proiezione sulla coppia di assi più stabile anche per facce inclinate.
function triangola(points){
  if(points.length===3)return [[0,1,2]]
  let n=[0,0,0]
  for(let i=0;i<points.length;i++)n=add(n,cross(points[i],points[(i+1)%points.length]))
  const k=n.map(abs).indexOf(max(...n.map(abs)))
  const ring=points.map(p=>new Vector2(p[(k+1)%3],p[(k+2)%3]))
  return ShapeUtils.triangulateShape(ring,[])
}

export function preparaMondo(scene,settings={}){
  const box=settings.quadro||ingombro(scene)
  if(!box)return null
  const triangles=[]
  // Gli identificativi restano nel visore. La foto è associata alla faccia
  // geometrica, mai all'indice di un triangolo generato dal ritaglio.
  let oggetto=null,faccia=''
  const foto=settings.foto||[]
  const cutZ=settings.section??Infinity
  const wood=surface('noce','#a9774d'),frame=surface('metallo','#e1e6e5')
  const glass=surface('vetro','#b0d7dc'),knob=surface('metallo','#d9ad62')
  const frosted={...surface('vetro','#d8e9eb'),rough:.64}
  function tri(a,b,c,mat){
    const u=sub(b,a),v=sub(c,a),n=cross(u,v),length=Math.hypot(...n)
    if(length<EPS||!Number.isFinite(length))return
    const lo=a.map((p,k)=>min(p,b[k],c[k])),hi=a.map((p,k)=>max(p,b[k],c[k]))
    const centroid=a.map((p,k)=>(lo[k]+hi[k])*.5)
    const normal=n.map(x=>x/length)
    if(mat.sample?.layout)mat={...mat,axes:assiPosa(...normal)}
    if(oggetto&&foto.length&&mat.kind!=='vetro'){
      const immagine=foto.findLast(f=>f.ambito==='materiale'?f.codice===mat.codice:
        f.oggetto===oggetto&&(f.ambito==='elemento'||f.faccia===faccia))
      if(immagine)mat={...mat,immagine,rough:immagine.rough,metal:0,assi:assiPosa(...normal)}
    }
    triangles.push({a,u,v,n:normal,mat,lo,hi,centroid,oggetto,faccia})
  }
  function quad(a,b,c,d,mat){tri(a,b,c,mat);tri(a,c,d,mat)}
  function mesh(i,mat){
    // Il visore interseca i triangoli da entrambi i lati. Non duplicare la faccia.
    const open=i.kind==='face',vertices=(open?i.points:i.vertices).map(p=>xyz(p))
    const faces=open?[vertices.map((_,j)=>j)]:i.faces
    for(const [numero,f] of faces.entries()){
      faccia=String(numero)
      const ps=f.map(k=>vertices[k])
      for(const indexes of triangola(ps)){
        const poly=indexes.map(j=>ps[j])
        if(cutZ===Infinity){tri(...poly,mat);continue}
        const clipped=[]
        for(let j=0;j<3;j++){
          const a=poly[j],b=poly[(j+1)%3]
          if(a[2]<=cutZ)clipped.push(a)
          if((a[2]<=cutZ)!==(b[2]<=cutZ)){
            const f=(cutZ-a[2])/(b[2]-a[2])
            clipped.push(a.map((x,k)=>x+f*(b[k]-x)))
          }
        }
        for(let j=2;j<clipped.length;j++)tri(clipped[0],clipped[j-1],clipped[j],mat)
      }
    }
  }
  function prism(poly,start,end,mat){
    const top=min(end,cutZ)
    if(end===start&&end<=cutZ){
      faccia='sopra'
      const cap=poly.map(p=>xyz(p,end+.0001))
      for(const [a,b,c] of triangola(cap))tri(cap[a],cap[b],cap[c],mat)
      return
    }
    if(top<=start+EPS||poly.length<3)return
    const base=poly.map(p=>xyz(p,start)),cap=poly.map(p=>xyz(p,top))
    for(const [a,b,c] of triangola(base)){
      faccia='sotto';tri(base[a],base[b],base[c],mat)
      faccia='sopra';tri(cap[c],cap[b],cap[a],mat)
    }
    for(let j=0;j<base.length;j++){
      const k=(j+1)%base.length
      faccia='bordo'+j
      quad(base[j],base[k],cap[k],cap[j],mat)
    }
  }
  const ends=scene.items.filter(i=>i.kind==='wall').flatMap(i=>[i.a,i.b])
  function wall(w,mat){
    const a=w.a,{t,len,u,v,P}=asseMuro(w)
    if(len<EPS)return
    const side=p=>(p.x-a.x)*-v+(p.y-a.y)*u
    const facing=-v*Math.sin(settings.az)+u*Math.cos(settings.az)
    const cut=settings.cut&&abs(facing)>.06&&ends.every(p=>side(p)*Math.sign(facing)<t+EPS)
      &&side({x:box.center[0],y:box.center[1]})*Math.sign(facing)<-t
    const z=w.z||0,H=min(cutZ-z,cut ? .26 : w.h)
    if(H<=EPS)return
    const coatings={},bands={}
    for(const [key,c] of Object.entries(w.coatings||{})){
      const lower=coatings[key]=surface(c.material||'intonaco',c.color,c.finish)
      if(c.band){
        const {height,upper,line={nx:0,nz:1,d:height}}=c.band
        const m=surface(upper.material||'intonaco',upper.color,upper.finish)
        const x=u*line.nx,y=v*line.nx
        lower.seam=m.seam=[x,y,line.nz,line.d+x*a.x+y*a.y+line.nz*z]
        bands[key]=m
      }
    }
    // Ritaglia il solo fianco in coordinate reali, comprese le testate
    // oblique. I due poligoni condividono la linea, senza spessore aggiunto.
    function divide(points,lower,upper,ruolo){
      const [x,y,z,d]=lower.seam
      const distances=points.map(p=>x*p[0]+y*p[1]+z*p[2]-d)
      const below=[],above=[]
      for(const [k,p] of points.entries()){
        const j=(k+1)%points.length,l=distances[k],r=distances[j]
        if(l<=EPS)below.push(p)
        if(l>=-EPS)above.push(p)
        if(l>EPS&&r< -EPS||l< -EPS&&r>EPS){
          const t=l/(l-r),mid=p.map((v,i)=>v+(points[j][i]-v)*t)
          below.push(mid);above.push(mid)
        }
      }
      for(const poly of [below,above]){
        faccia=ruolo+(poly===above?'.upper':'.lower')
        for(let i=2;i<poly.length;i++)tri(poly[0],poly[i-1],poly[i],poly===above?upper:lower)
      }
    }
    function block(x,X,h,hh,y=-t,Y=t,m=mat){
      const high=min(H,hh)
      if(high<=h+EPS||X<=x+EPS||Y<=y+EPS)return
      const muro=m===mat
      const p=[P(x,y,h,muro),P(x,Y,h,muro),P(X,Y,h,muro),P(X,y,h,muro)]
      const q=p.map(([x,y])=>[x,y,high+z])
      // Nei blocchi che circondano l'apertura le testate interne e
      // l'intradosso sono imbotti. Telaio, soglie e ante rimangono autonomi.
      const coat=key=>muro&&coatings[key]||m
      faccia=muro?(h>EPS?'reveal':'base'):'infisso'
      quad(...p,h>EPS?coat('reveal'):m)
      faccia=muro?(high>=H-EPS?'top':'reveal'):'infisso'
      quad(...q,coat(high>=H-EPS?'top':'reveal'))
      const roles=[x<=EPS?'a':'reveal','side+',X>=len-EPS?'b':'reveal','side-']
      for(let i=0;i<4;i++){
        const j=(i+1)%4,key=roles[i],band=muro&&bands[key]
        faccia=muro?key:'infisso'
        if(band&&w.coatings[key].band.cuts){
          const poly=[p[i],p[j],q[j],q[i]].map(([X,Y,Z])=>({x:(X-a.x)*u+(Y-a.y)*v,z:Z-z}))
          const dy=i===1?t:-t
          for(const {points,finish,key:parte} of zoneFaccia(poly,w.coatings[key])){
            faccia=key+'.'+parte
            const m=surface(finish.material||'intonaco',finish.color,finish.finish)
            const ps=points.map(o=>[a.x+u*o.x-v*dy,a.y+v*o.x+u*dy,z+o.z])
            for(let k=2;k<ps.length;k++)tri(ps[0],ps[k-1],ps[k],m)
          }
        }else if(band)divide([p[i],p[j],q[j],q[i]],coat(key),band,key)
        else quad(p[i],p[j],q[j],q[i],coat(key))
      }
    }
    let from=0
    for(const o of [...w.openings].sort((a,b)=>a.at-b.at)){
      const x=o.at-o.w/2,X=x+o.w,low=o.sill,top=low+o.h
      oggetto=w.id
      block(from,x,0,H);block(x,X,0,low);block(x,X,top,H)
      oggetto=o.id
      from=X
      if(low>H||o.kind==='void')continue
      const s=min(.047,o.w*.11,o.h*.09),d=min(t,.04)
      if(o.kind==='door'&&!o.doorType){
        if(H+EPS<top)continue
        const trim=t+.015
        block(x,x+s,0,top,-trim,trim,wood);block(X-s,X,0,top,-trim,trim,wood)
        block(x+s,X-s,top-s,top,-trim,trim,wood)
        if(o.glazing==='clear'||o.glazing==='frosted'){
          // I montanti sostengono anche la serratura quando si cambiano le cerniere.
          const l=x+3.25*s,r=X-3.25*s,b=.008+2.8*s,h=top-2.2*s
          block(x+s,l,.008,top-s,-.023,.023,wood)
          block(r,X-s,.008,top-s,-.023,.023,wood)
          block(l,r,.008,b,-.023,.023,wood)
          block(l,r,h,top-s,-.023,.023,wood)
          quad(P(l,0,b),P(r,0,b),P(r,0,h),P(l,0,h),o.glazing==='clear'?glass:frosted)
        }else block(x+s,X-s,.008,top-s,-.023,.023,wood)
        if(o.h>.93){
          const reverse=o.hinge==='end'
          block(reverse?x+2*s:X-3*s,reverse?x+3*s:X-2*s,.85,.96,-.064,.064,knob)
          for(const y of [-.074,.052])block(reverse?x+2*s:X-5*s,reverse?x+5*s:X-2*s,.91,.93,y,y+.022,knob)
        }
      }else if(o.windowType||o.doorType){
        sezioniInfisso(o,H,(l,r,b,h,y,Y,finish)=>{
          const kind=['grafite','rosso'].includes(finish)?'metallo':finish
          const m=surface(o.frameFinish||kind,coloreTelaio(o,finish))
          block(l,r,b,h,y,Y,m)
        },(l,r,b,h,y,Y)=>quad(P(l,y,b),P(r,y,b),P(r,Y,h),P(l,Y,h),o.glazing==='frosted'||o.paneTone?frosted:glass))
        if(low>0)block(x,X,max(0,low-.045),low,-t-.035,t+.035,frame)
      }else{
        block(x,X,low,low+s,-d,d,frame);block(x,X,top-s,top,-d,d,frame)
        const doppia=anteFinestra(o)===2
        block(x,x+s,low+s,top-s,-d,d,frame);block(X-s,X,low+s,top-s,-d,d,frame)
        if(doppia)block(o.at-s*.55,o.at+s*.55,low+s,top-s,-d,d,frame)
        const vetri=doppia?[[x+s,o.at-s*.55],[o.at+s*.55,X-s]]:[[x+s,X-s]]
        for(const [l,r] of vetri){
          const h=min(H,top-s)
          if(h>low+s)quad(P(l,0,low+s),P(r,0,low+s),P(r,0,h),P(l,0,h),glass)
        }
        const leva=manigliaStandard(o),u=x+leva.x,v=u+leva.dir*leva.length,z0=low+leva.z
        const a=min(.012,s*.42),b=min(.01,o.h*.05),m=surface('metallo',coloriInfissi.grafite)
        const lato=(l,r)=>o.swing===-1?[-r,-l]:[l,r]
        block(u-a,u+a,z0-3*b,z0+3*b,...lato(d,d+.03),m)
        block(min(u,v)-a,max(u,v)+a,z0-b,z0+b,...lato(d+.03,d+.045),m)
        block(x,X,max(0,low-.045),low+.002,-t-.035,t+.035,frame)
      }
    }
    oggetto=w.id
    block(from,len,0,H)
  }
  for(const i of scene.items){
    if(i.kind==='path')continue
    oggetto=i.id
    const floor=i.kind==='floor'
    const defaultFloor=i.color==='#956844'?'noce':i.color==='#c9c8c3'?'pietra':'rovere'
    const kind=i.material||(floor&&!i.finish?defaultFloor:'intonaco')
    const m=surface(kind,i.color,i.finish),z=i.z||0
    if(i.kind==='mesh'||i.kind==='face')mesh(i,m)
    else if(i.kind==='wall')wall(i,m)
    else if(floor||i.kind==='solid')prism(i.points,floor?z-i.h:z,floor?z:z+i.h,m)
  }
  oggetto=null
  // Primo piano neutro per leggere anche le ombre esterne.
  const [x,y]=box.center,z=box.lo[2]-.003,r=max(20,box.radius*5)
  quad([x-r,y-r,z],[x+r,y-r,z],[x+r,y+r,z],[x-r,y+r,z],surface('base','#dce2e5'))
  return {triangles,box}
}
