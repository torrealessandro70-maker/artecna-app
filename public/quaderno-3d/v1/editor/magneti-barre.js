// Coordinate in pixel CSS. I bordi dello spazio di lavoro trattengono la barra
// all'interno, quelli di un'altra finestra la affiancano all'esterno.
const spazio=4
const limita=(n,min,max)=>Math.max(min,Math.min(n,max))
const verticale=lato=>lato==='left'||lato==='right'
function bordi(r,b,interno){
  return interno
    ? {left:b.x,right:b.x+b.w-r.w,top:b.y,bottom:b.y+b.h-r.h}
    : {left:b.x-r.w-spazio,right:b.x+b.w+spazio,top:b.y-r.h-spazio,bottom:b.y+b.h+spazio}
}
function dentro(r,area){
  return {
    x:limita(r.x,area.x,area.x+area.w-r.w),
    y:limita(r.y,area.y,area.y+area.h-r.h)
  }
}

function relativa(rect,b,lato,delta,interno){
  const n=bordi(rect,b,interno)[lato]
  return verticale(lato)?{x:n,y:b.y+delta}:{x:b.x+delta,y:n}
}

// Riserva lo spazio delle barre collegate, anche in catena a sinistra o in
// alto. Se un asse non contiene tutto il gruppo, lascia libere le singole barre.
export function areaGruppo(radice,barre,area){
  let xMin=0,yMin=0,xMax=radice.w,yMax=radice.h
  const viste=new Set()
  function visita(r){
    viste.add(r.id)
    for(const f of barre){
      if(f.vincolo?.id!==r.id||viste.has(f.id))continue
      const {x,y}=relativa(f,r,f.vincolo.lato,f.vincolo.delta,false)
      xMin=Math.min(xMin,x)
      yMin=Math.min(yMin,y)
      xMax=Math.max(xMax,x+f.w)
      yMax=Math.max(yMax,y+f.h)
      visita({...f,x,y})
    }
  }
  visita({...radice,x:0,y:0})
  const a={...area}
  if(xMax-xMin<=a.w){a.x-=xMin;a.w-=xMax-xMin-radice.w}
  if(yMax-yMin<=a.h){a.y-=yMin;a.h-=yMax-yMin-radice.h}
  return a
}

// delta è la distanza dall'inizio del lato. Conservandola si può trascinare
// la barra di riferimento senza dover salvare una seconda posizione assoluta.
export function posiziona(rect,vincolo,altri,area){
  if(!vincolo||!Number.isFinite(vincolo.delta))return dentro(rect,area)
  const {id,lato,delta}=vincolo
  const b=id===''?area:altri.find(a=>a.id===id)
  if(!b)return dentro(rect,area)
  const p=relativa(rect,b,lato,delta,id==='')
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return dentro(rect,area)
  const destinazione=dentro({...rect,...p},area)
  // Su una finestra stretta prova un altro lato senza perdere l'aggancio salvato.
  if(id&&sovrapposti({...rect,...destinazione},b)){
    for(const l of ['bottom','top','right','left']){
      const alt=dentro({...rect,...relativa(rect,b,l,0,false)},area)
      if(!sovrapposti({...rect,...alt},b))return alt
    }
  }
  return destinazione
}

function allinea(inizio,fine,soglia){
  const d=Math.abs(inizio)<=Math.abs(fine)?inizio:fine
  return Math.abs(d)<=soglia?d:0
}
function sovrapposti(a,b){
  return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y
}

export function aggancia(rect,altri,area,soglia=16){
  const r={...rect,...dentro(rect,area)}
  let migliore=null,distanza=Infinity
  // Prima le altre barre. Così, lungo un bordo comune, la seconda barra
  // segue la prima anche quando quest'ultima si stacca dal bordo.
  for(const b of [...altri,area]){
    const interno=b===area
    if(interno&&migliore)break
    for(const [lato,n] of Object.entries(bordi(r,b,interno))){
      const [asse,lungo,misura]=verticale(lato)?['x','y','h']:['y','x','w']
      const d=Math.abs(r[asse]-n)
      if(d>soglia||d>=distanza)continue
      const inizio=b[lungo]-r[lungo]
      const fine=inizio+b[misura]-r[misura]
      const p={...r,[asse]:n,[lungo]:r[lungo]+allinea(inizio,fine,soglia)}
      if(p.x<area.x||p.y<area.y||p.x+p.w>area.x+area.w||p.y+p.h>area.y+area.h)continue
      if(!interno){
        const sovrapposizione=Math.min(p[lungo]+p[misura],b[lungo]+b[misura])-Math.max(p[lungo],b[lungo])
        if(sovrapposizione<=0||altri.some(a=>a!==b&&sovrapposti(p,a)))continue
      }
      migliore={x:p.x,y:p.y,vincolo:{id:interno?'':b.id,lato,delta:p[lungo]-b[lungo]}}
      distanza=d
    }
  }
  return migliore||{x:r.x,y:r.y,vincolo:null}
}
