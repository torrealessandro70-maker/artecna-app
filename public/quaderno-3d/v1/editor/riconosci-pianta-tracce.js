import {dist,makeWall} from './geometry.js'
import {pageBox} from './base-pdf.js'
import {activeStorey,syncStoreys} from './livelli.js'
import {check,spazioMuri} from './project.js'

const min=(a,b)=>Math.min(a,b)
const max=(a,b)=>Math.max(a,b)
const between=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b
const overlap=(a,b)=>min(a.end,b.end)-max(a.start,b.start)
const length=a=>a.end-a.start

// Su ciascuna riga/colonna riunisce i pixel scuri consecutivi. Un piccolo
// difetto JPEG non deve spezzare la stessa linea, un varco vero sì.
function fasce(mask,w,h,vertical,minimum,gap){
  const n=vertical?h:w,lines=vertical?w:h,stride=vertical?w:1
  let active=[]
  const list=[]
  function close(b){
    const count=b.last-b.first+1
    list.push({pos:(b.first+b.last+1)/2,size:count,start:b.left/count,end:b.right/count})
    if(list.length>24000)throw Error('Pianta molto fitta. Aumenta la lunghezza minima o riduci la soglia del tratto.')
  }
  for(let i=0;i<lines;i++){
    const current=[]
    let begin=-1,last=-1,offset=vertical?i:i*w
    for(let x=0;x<=n;x++,offset+=stride){
      if(x<n&&mask[offset]){
        if(begin===-1)begin=x
        last=x
      }else if(begin>=0&&(x===n||x-last>gap)){
        const end=last+1
        if(end-begin>=minimum){
          const segment={start:begin,end}
          let found=null,best=.68
          for(const old of active){
            if(old.last===i||old.end<=begin||old.start>=end)continue
            const score=overlap(old,segment)/max(length(segment),length(old))
            if(score>best){found=old;best=score}
          }
          if(!found)found={left:0,right:0,first:i}
          found.start=begin
          found.end=end
          found.left+=begin
          found.right+=end
          found.last=i
          current.push(found)
        }
        begin=-1
      }
    }
    for(const old of active)if(old.last!==i)close(old)
    active=current
  }
  active.forEach(close)
  return list
}

// Riconosce sia il segno pieno sia le due linee parallele ai lati del muro.
// Le righe di quota isolate sono escluse, salvo esplicita scelta.
function accoppia(bands,step,expected,single){
  const sorted=bands.filter(b=>b.size*step<=.8+step&&length(b)>b.size*1.35)
    .sort((a,b)=>length(b)-length(a)).slice(0,2400).sort((a,b)=>a.pos-b.pos)
  const used=new Set(),results=[]
  const thick=b=>b.size>=3&&b.size*step>=max(.04,expected*.35)
  for(const [j,a] of sorted.entries()){
    if(used.has(a))continue
    if(thick(a)){
      results.push({...a,t:min(.8,a.size*step),kind:'pieno'})
      continue
    }
    let chosen=null,best=0
    for(let k=j+1;k<sorted.length;k++){
      const b=sorted[k],distance=(b.pos-a.pos)*step
      if(distance>min(.8,expected*2.7)+1e-8)break
      if(used.has(b)||thick(b)||distance<max(.04,expected*.35)-1e-8)continue
      const ratio=overlap(a,b)/max(length(a),length(b))
      if(ratio<.60)continue
      const score=ratio-.13*Math.abs(distance/expected-1)
      if(score>best){chosen=b;best=score}
    }
    if(chosen){
      used.add(chosen)
      results.push({pos:(a.pos+chosen.pos)/2,start:(a.start+chosen.start)/2,end:(a.end+chosen.end)/2,
        t:min(.8,max(.04,(chosen.pos-a.pos)*step)),kind:'doppio'})
    }else if(single)results.push({...a,t:expected,kind:'singolo'})
  }
  return results
}

function raccorda(a,b,step){
  return a.map(t=>{
    const near=x=>{
      let value=x,best=Infinity
      for(const s of b){
        const delta=Math.abs(s.pos-x)
        if(delta>=best||delta>s.t/(step*2)+1.5)continue
        const reach=t.t/(step*2)+1.5
        if(t.pos<s.start-reach||t.pos>s.end+reach)continue
        value=s.pos
        best=delta
      }
      return value
    }
    return {...t,start:near(t.start),end:near(t.end)}
  })
}

export function rilevaMuri({data,width,height},base,{thickness=.15,minimum=.7,threshold=165,single=false,auto=true}={}){
  if(width!==base.source.width||height!==base.source.height||width*height>10500000||
    data.length!==width*height*4)throw Error('La pagina non corrisponde alla calibrazione.')
  if(!between(thickness,.04,.8)||!between(minimum,.1,100)||!between(threshold,1,254))
    throw Error('Usa spessore da 4 a 80 cm e lunghezza minima da 10 cm a 100 m.')
  const box=pageBox(base),step=box.scale
  if(!Number.isFinite(step)||step<=0)throw Error('Calibra prima la pianta.')
  const mask=new Uint8Array(width*height)
  for(let i=0,k=0;i<mask.length;i++,k+=4){
    const lum=(data[k]*3+data[k+1]*6+data[k+2])*.1
    mask[i]=(255-lum)*data[k+3]>(255-threshold)*255?1:0
  }
  const scan=vertical=>{
    const bands=fasce(mask,width,height,vertical,max(6,Math.ceil(minimum/step-1e-8)),min(2,Math.floor(.025/step)))
    return accoppia(bands,step,thickness,single).map(r=>({...r,t:auto?r.t:thickness}))
  }
  const horizontal=scan(false),vertical=scan(true)
  function project(lines,v){
    return lines.filter(t=>length(t)*step>=.1-1e-8).map(t=>{
      const at=p=>({x:box.x+(v?t.pos:p)*step,y:box.y+(v?p:t.pos)*step})
      return {a:at(t.start),b:at(t.end),t:Math.round(t.t*10000)/10000,kind:t.kind}
    })
  }
  const all=[...project(raccorda(horizontal,vertical,step),false),
    ...project(raccorda(vertical,horizontal,step),true)]
  return all.sort((a,b)=>dist(b.a,b.b)-dist(a.a,a.b))
}

function esistente(trace,w){
  if((w.z||0)!==0)return false
  const {a,b,t}=trace,l=dist(a,b),ux=(b.x-a.x)/l,uy=(b.y-a.y)/l
  const x=p=>ux*(p.x-a.x)+uy*(p.y-a.y)
  const y=p=>Math.abs(ux*(p.y-a.y)-uy*(p.x-a.x))
  if(max(y(w.a),y(w.b))>min(t,w.t)*.45)return false
  const start=min(x(w.a),x(w.b)),end=max(x(w.a),x(w.b))
  return min(l,end)-max(0,start)>.4*min(l,end-start)
}

export function tracceNuove(scene,traces){
  const level=activeStorey(scene),ids=new Set(level.ids)
  const existing=scene.items.filter(i=>i.kind==='wall'&&ids.has(i.id))
  const list=[]
  let copies=0,outside=0
  for(const t of traces){
    if([t.a,t.b].some(p=>!between(p.x,-200,200)||!between(p.y,-200,200))){outside++;continue}
    if(existing.some(w=>esistente(t,w))){copies++;continue}
    existing.push(t)
    list.push(t)
  }
  return {list,copies,outside}
}

export function creaMuriLetti(scene,selected,height){
  if(!selected.length)throw Error('Seleziona almeno una traccia.')
  if(!between(height,.1,20))throw Error('Indica un’altezza compresa tra 10 cm e 20 m.')
  const disponibili=spazioMuri(scene)
  if(selected.length>disponibili)throw Error('Puoi aggiungere fino a '+disponibili+' muri. Riduci la selezione.')
  if(tracceNuove(scene,selected).list.length!==selected.length)
    throw Error('Alcune tracce coincidono con muri esistenti o sono fuori dai limiti del disegno.')
  const walls=selected.map(t=>makeWall(t.a,t.b,height,t.t))
  const next=syncStoreys({...scene,items:[...scene.items,...walls]})
  const error=check(next)
  if(error)throw Error(error)
  return {next,ids:walls.map(w=>w.id)}
}
