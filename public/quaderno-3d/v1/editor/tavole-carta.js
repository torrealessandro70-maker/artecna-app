import {formatLength,unit} from '../units.js'
import {viste} from './fasi.js'

const inchiostro='#183651',azzurro='#0761a2',grigio='#435565'
const linee={A:'#0358a9',B:'#a74611',interno:'#007566'}
const punto=(x,y)=>({x,y})
const colori={demo:'#ffbf13',new:'#eb3835'}
const passi=[1,2,5,10,20,25,50,75,100,150,200,250,500,1000,2000,5000,10000]

export function impagina(viste,{formato='A3',verticale=false,scala=0}={}){
  if(!viste.length||viste.length>4)throw Error('Scegli da una a quattro viste.')
  let [width,height]=formato==='A3'?[420,297]:[297,210]
  if(verticale)[width,height]=[height,width]
  const W=width-16,H=height-54
  let migliore=null
  for(const colonne of [1,2]){
    if(colonne>viste.length)continue
    const righe=Math.ceil(viste.length/colonne)
    let minimo=0
    const celle=viste.map((vista,i)=>{
      const w=W/colonne,h=H/righe,x=8+i%colonne*w,y=8+Math.floor(i/colonne)*h
      const {r}=vista
      if(r)minimo=Math.max(minimo,1000*(r.X-r.x)/(w-34),1000*(r.Y-r.y)/(h-36))
      return {x,y,w,h,vista}
    })
    if(!migliore||migliore.minimo>minimo)migliore={minimo,celle}
  }
  const minimo=migliore.minimo
  const auto=passi.find(n=>n>=minimo-1e-8)??Math.ceil(minimo)
  const k=scala||auto
  if(!Number.isFinite(k)||k<1||k<minimo-1e-8)
    throw Error('Le viste superano il foglio. Scegli Auto, usa 1:'+auto+' o togli una vista.')
  return {width,height,scala:k,celle:migliore.celle}
}

function tratto(ctx,a,b,col=grigio,w=.16){
  ctx.strokeStyle=col;ctx.lineWidth=w
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()
}
function testo(ctx,s,x,y,sz=2.8,col=inchiostro,peso=550,allinea='left',max=450){
  ctx.fillStyle=col;ctx.textAlign=allinea;ctx.textBaseline='middle'
  ctx.font=peso+' '+sz+'px Inter, Arial, sans-serif'
  ctx.fillText(s,x,y,max)
}
function bordo(ctx,x,y,w,h,col='#bdccd9',sp=.16){
  ctx.strokeStyle=col;ctx.lineWidth=sp;ctx.strokeRect(x,y,w,h)
}

export function aspetto(i,f,fase){
  const m=f.tinta?.material??f.material??i.material??''
  const colore=f.tinta?.color||i.color
  const faseVisibile=fase==='compare'&&colori[i.phase]
  let retino=''
  if(/rovere|noce|listelli|cannettato|parquet|spina/.test(m))retino='legno'
  else if(/cemento|pietra|marmo|graniglia|terrazzo|travertino/.test(m))retino='pietra'
  else if(/mattone|mattoncini|tegole/.test(m))retino='laterizio'
  else if(m==='vetro'||i.kind==='window')retino='vetro'
  else if(m.startsWith('pv_'))retino='ceramica'
  else if(f.cut)retino=i.kind==='floor'?'pietra':'sezione'
  const base=i.kind==='window'?'#dceff6':i.kind==='door'?'#efdac5':f.cut?'#bfccd5':'#f3f6f7'
  return {retino,colore:faseVisibile||colore||base,attenua:!faseVisibile&&!!colore}
}
function retini(ctx){
  const cache=new Map()
  return tipo=>{
    if(cache.has(tipo))return cache.get(tipo)
    const sw=document.createElement('canvas'),s=36
    sw.width=sw.height=s
    const p=sw.getContext('2d')
    const line=(x,y,X,Y,w=1.2)=>tratto(p,punto(x,y),punto(X,Y),'#26425a94',w)
    if(tipo==='laterizio'){
      for(const y of [0,18,36])line(0,y,36,y)
      line(9,0,9,18);line(27,18,27,36)
    }else if(tipo==='ceramica'){
      for(const n of [0,18,36]){line(n,0,n,36);line(0,n,36,n)}
    }else if(tipo==='pietra'){
      line(7,8,4,15);line(4,15,12,13);line(12,13,7,8)
      for(const [x,y] of [[15,29],[26,19],[32,5],[6,33]])line(x,y,x+2,y,2)
    }else if(tipo==='legno'){
      for(const n of [4,12,26]){line(0,n,18,n+3);line(18,n+3,36,n)}
    }else if(tipo==='vetro'){line(9,22,22,9);line(17,22,25,14)}
    else{line(0,36,36,0);line(0,18,18,0);line(18,36,36,18)}
    const pattern=ctx.createPattern(sw,'repeat')
    pattern.setTransform(new DOMMatrix().scale(1/9))
    cache.set(tipo,pattern)
    return pattern
  }
}
function disegnaForme(ctx,vista,proietta,modello,pattern){
  ctx.lineJoin='round'
  for(const f of vista.forme){
    const pts=f.v.map(proietta),i=modello.byId.get(f.id)
    if(pts.length<2||!i)continue
    const primo=pts[0]
    const {retino,colore,attenua}=aspetto(i,f,modello.fase)
    if(!f.line&&pts.length>=3){
      ctx.beginPath();ctx.moveTo(primo.x,primo.y)
      for(let j=1;j<pts.length;j++)ctx.lineTo(pts[j].x,pts[j].y)
      ctx.closePath()
      ctx.fillStyle=colore;ctx.fill()
      if(attenua){ctx.fillStyle=f.cut?'#ffffff49':'#ffffff88';ctx.fill()}
      if(pattern&&retino){ctx.fillStyle=pattern(retino);ctx.fill()}
    }
    ctx.lineWidth=f.cut?.38:f.line?.24:.15
    ctx.strokeStyle=f.line&&modello.fase==='compare'&&colori[i.phase]||inchiostro
    ctx.beginPath()
    for(let j=0;j<(f.line?pts.length-1:pts.length);j++){
      if(f.v[j].edge===false)continue
      const p=pts[j],q=pts[(j+1)%pts.length]
      ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y)
    }
    ctx.stroke()
  }
}
// La linea scelta definisce il piano verticale infinito. I riferimenti si
// estendono fino al margine della pianta indipendentemente dallo zoom.
function traccia(ctx,nome,a,b,r){
  const d=Math.hypot(b.x-a.x,b.y-a.y)
  if(d<1e-6)return
  const u=(b.x-a.x)/d,v=(b.y-a.y)/d
  let l=-Infinity,h=Infinity
  for(const [x,s,min,max] of [[a.x,u,r.x,r.X],[a.y,v,r.y,r.Y]]){
    if(Math.abs(s)<1e-8){if(x<min||x>max)return;continue}
    const A=(min-x)/s,B=(max-x)/s
    l=Math.max(l,Math.min(A,B));h=Math.min(h,Math.max(A,B))
  }
  if(h<=l)return
  const p=t=>punto(a.x+t*u,a.y+t*v)
  const colore=linee[nome]
  ctx.setLineDash([3,1,.65,1]);tratto(ctx,p(l),p(h),colore,.25);ctx.setLineDash([])
  for(const t of [l,h]){
    const {x,y}=p(t)
    ctx.save();ctx.translate(x,y)
    ctx.beginPath();ctx.arc(0,0,2.1,0,2*Math.PI);ctx.fillStyle='white';ctx.fill()
    ctx.strokeStyle=colore;ctx.lineWidth=.25;ctx.stroke()
    testo(ctx,nome,0,.1,2.7,colore,720,'center')
    ctx.rotate(Math.atan2(v,u))
    ctx.beginPath();ctx.moveTo(-1.1,-2.4);ctx.lineTo(0,-4.2);ctx.lineTo(1.1,-2.4)
    ctx.closePath();ctx.fillStyle=colore;ctx.fill()
    ctx.restore()
  }
}

function quota(ctx,parti,bordo,min,max,k){
  if(max-min<.00001)return
  const xs=[min]
  for(const t of [...new Set(parti)].sort((a,b)=>a-b)){
    if(t>min&&t<max&&(t-xs.at(-1))*k>=9&&(max-t)*k>=9)xs.push(t)
  }
  xs.push(max)
  function linea(nodi,y){
    tratto(ctx,punto(0,y),punto((max-min)*k,y),azzurro,.12)
    for(const [j,z] of nodi.entries()){
      const x=(z-min)*k
      tratto(ctx,punto(x,bordo+1.5),punto(x,y+1),azzurro,.1)
      tratto(ctx,punto(x-.6,y+.7),punto(x+.6,y-.7),azzurro,.22)
      if(!j)continue
      const d=z-nodi[j-1]
      testo(ctx,formatLength(d),x-k*d/2,y-1.6,2.45,azzurro,540,'center',Math.max(9,k*d-1))
    }
  }
  if(xs.length>2)linea(xs,bordo+5)
  linea([min,max],bordo+(xs.length>2?10:5))
}

function disegnaVista(ctx,cella,k,modello,tracce,opts,pattern){
  const {x,y,w,h,vista}=cella,{r}=vista
  bordo(ctx,x,y,w,h)
  testo(ctx,vista.nome,x+4,y+4.8,3,inchiostro,675,'left',w-26)
  if(!r){
    testo(ctx,'Nessun elemento in questa direzione',x+w/2,y+h/2,3,grigio,500,'center',w-12)
    return
  }
  const a=(r.X-r.x)*k,b=(r.Y-r.y)*k
  const x0=x+(w-a)/2-2,y0=y+4+(h-8-b)/2-2
  const P=p=>punto(x0+(p.x-r.x)*k,y0+(p.y-r.y)*k)
  ctx.save()
  ctx.beginPath();ctx.rect(x+.2,y+7.5,w-.4,h-7.7);ctx.clip()
  disegnaForme(ctx,vista,P,modello,pattern)
  if(opts.quote){
    ctx.save();ctx.translate(x0,y0);quota(ctx,vista.quoteX,b,r.x,r.X,k);ctx.restore()
    ctx.save();ctx.translate(x0,y0+b);ctx.rotate(-Math.PI/2)
    quota(ctx,vista.quoteY.map(y=>-y),a,-r.Y,-r.y,k);ctx.restore()
  }
  ctx.restore()
  if(vista.codice==='pianta'){
    testo(ctx,'↑ N',x+w-4,y+4.8,3,azzurro,720,'right')
    for(const cod of ['A','B'])if(opts.viste.includes(cod)){
      traccia(ctx,cod,...tracce[cod].map(P),{x:x0-4,y:y0-4,X:x0+a+4,Y:y0+b+4})
    }
    if(opts.viste.some(c=>c.startsWith('i-'))){
      const p=P(tracce.interno)
      if(p.x>x&&p.x<x+w&&p.y>y&&p.y<y+h)testo(ctx,'⊕',p.x,p.y,5,linee.interno,800,'center')
    }
  }
}

export function disegnaTavola(canvas,foglio,modello,tracce,opts,marchio){
  const {width:w,height:h,scala}=foglio
  const d=9
  canvas.width=w*d;canvas.height=h*d
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('Anteprima non disponibile.')
  ctx.scale(d,d);ctx.fillStyle='white';ctx.fillRect(0,0,w,h)
  const pattern=opts.retini?retini(ctx):null
  for(const c of foglio.celle)disegnaVista(ctx,c,1000/scala,modello,tracce,opts,pattern)
  const y=h-37
  bordo(ctx,8,8,w-16,h-16,inchiostro,.34)
  tratto(ctx,punto(8,y),punto(w-8,y),inchiostro,.24)
  tratto(ctx,punto(8,y+8),punto(w-8,y+8),inchiostro,.24)
  let x=12
  const legenda=(s,tinta)=>{
    ctx.fillStyle=tinta;ctx.fillRect(x,y+2.6,3,3)
    testo(ctx,s,x+4,y+4.1,2.5,grigio)
    x+=7+ctx.measureText(s).width
  }
  if(modello.fase==='compare'){
    legenda('Esistente','#bfccd5');legenda('Demolizioni',colori.demo);legenda('Nuovo',colori.new)
  }else testo(ctx,viste[modello.fase],x,y+4.1,2.65)
  testo(ctx,'Quote in '+unit(),w-70,y+4.1,2.55,grigio,540,'right')
  const X=w-62
  for(let i=0;i<5;i++){
    ctx.fillStyle=i%2?'#ffffff':inchiostro;ctx.fillRect(X+10*i,y+1,10,1.3)
    bordo(ctx,X+10*i,y+1,10,1.3,inchiostro,.1)
  }
  testo(ctx,'Verifica di stampa  ·  50 mm',X+25,y+5,2.45,grigio,510,'center')
  for(const xx of [52,w-70,w-36])tratto(ctx,punto(xx,y+8),punto(xx,h-8),inchiostro,.2)
  if(marchio?.naturalWidth&&opts.impresa.trim()==='ARTECNA'){
    const a=Math.min(36,15*marchio.naturalWidth/marchio.naturalHeight),b=a*marchio.naturalHeight/marchio.naturalWidth
    ctx.drawImage(marchio,30-a/2,y+18.5-b/2,a,b)
  }else testo(ctx,opts.impresa,30,y+18.5,4.7,inchiostro,780,'center',36)
  const max=w-131
  testo(ctx,opts.titolo,56,y+14,3.8,inchiostro,710,'left',max)
  testo(ctx,opts.cantiere,56,y+19.5,2.9,grigio,550,'left',max)
  testo(ctx,opts.tecnico,56,y+24.5,2.6,grigio,500,'left',max)
  testo(ctx,'TAVOLA',w-67,y+13,2.35,grigio)
  testo(ctx,opts.numero,w-67,y+18,3.5,inchiostro,720,'left',27)
  testo(ctx,opts.data,w-67,y+24.5,2.6,grigio,550,'left',27)
  testo(ctx,'SCALA',w-33,y+13,2.35,grigio)
  testo(ctx,'1:'+scala,w-33,y+18,4,inchiostro,720,'left',21)
  testo(ctx,opts.formato,w-33,y+24.5,2.6,grigio)
}

export function mappaTracce(canvas,vista,modello,tracce,primo){
  const ctx=canvas.getContext('2d'),w=140,h=90,r=vista.r
  if(!ctx||!r)return null
  canvas.width=w*6;canvas.height=h*6;ctx.scale(6,6)
  ctx.fillStyle='#f9fbfe';ctx.fillRect(0,0,w,h)
  const c=punto((r.x+r.X)/2,(r.y+r.Y)/2)
  const k=Math.min((w-28)/Math.max(.1,r.X-r.x),(h-28)/Math.max(.1,r.Y-r.y))
  const P=p=>punto(w/2+(p.x-c.x)*k,h/2+(p.y-c.y)*k)
  disegnaForme(ctx,vista,P,modello)
  for(const cod of ['A','B'])traccia(ctx,cod,...tracce[cod].map(P),{x:8,y:8,X:w-8,Y:h-8})
  for(const [p,col] of [[tracce.interno,linee.interno],[primo,'#b42525']])if(p){
    const {x,y}=P(p)
    ctx.beginPath();ctx.arc(x,y,1.9,0,Math.PI*2);ctx.fillStyle=col;ctx.fill()
    ctx.lineWidth=.48;ctx.strokeStyle='white';ctx.stroke()
  }
  return (a,b)=>punto(c.x+(a-.5)*w/k,c.y+(b-.5)*h/k)
}
