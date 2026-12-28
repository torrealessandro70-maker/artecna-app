// In pianta Y cresce verso il basso. side+ corrisponde alla normale
// (-dy,dx) di render.js, a destra percorrendo il muro da A a B.
const lato=s=>s>0?'side+':'side-'
const vertice=p=>Math.round(p.x*1e6)+','+Math.round(p.y*1e6)

// Interseca la sagoma del pavimento con una parallela appena oltre il
// filo del muro. Conta solo il tratto centrale, lontano dai raccordi.
function copertura(punti,y,da,a){
  const tagli=[]
  let ultimo=punti.at(-1)
  for(const p of punti){
    if((p.y>y)!==(ultimo.y>y))tagli.push(p.x+(ultimo.x-p.x)*(y-p.y)/(ultimo.y-p.y))
    ultimo=p
  }
  tagli.sort((a,b)=>a-b)
  let lunghezza=0
  for(let k=1;k<tagli.length;k+=2)
    lunghezza+=Math.max(0,Math.min(a,tagli[k])-Math.max(da,tagli[k-1]))
  return lunghezza/(a-da)
}

function daPavimenti(pavimenti,{a,b,t}){
  if(!pavimenti.length)return
  const l=Math.hypot(b.x-a.x,b.y-a.y),u=(b.x-a.x)/l,v=(b.y-a.y)/l
  const margine=Math.min(l/4,t),d=t/2+.001
  let destra=0,sinistra=0
  for(const p of pavimenti){
    const punti=p.points.map(q=>({x:(q.x-a.x)*u+(q.y-a.y)*v,y:(q.y-a.y)*u-(q.x-a.x)*v}))
    destra=Math.max(destra,copertura(punti,d,margine,l-margine))
    sinistra=Math.max(sinistra,copertura(punti,-d,margine,l-margine))
  }
  if(destra>1e-6||sinistra>1e-6){
    if(destra>1e-6&&sinistra>1e-6||Math.max(destra,sinistra)<.5)return null
    return lato(destra-sinistra)
  }
}

// In assenza di pavimento percorri il bordo di ciascun vano adiacente.
// Il giro esterno ha area negativa. Un divisorio ha due vani, un tratto
// isolato nessuno. In entrambi i casi non esiste un interno univoco.
function daAnelli(muri,muro){
  if(muri.length<3)return null
  const nodi=new Map()
  function collega(a,b){
    const chiave=vertice(a)
    if(!nodi.has(chiave))nodi.set(chiave,[])
    const uscite=nodi.get(chiave)
    const lato={a,b,uscite,angolo:Math.atan2(b.y-a.y,b.x-a.x)}
    uscite.push(lato)
    return lato
  }
  let primo
  for(const m of muri){
    const andata=collega(m.a,m.b),ritorno=collega(m.b,m.a)
    andata.opposto=ritorno
    ritorno.opposto=andata
    if(m===muro||m.id&&m.id===muro.id)primo=andata
  }
  if(!primo)return null
  for(const uscite of nodi.values()){
    uscite.sort((a,b)=>a.angolo-b.angolo)
    for(let i=0;i<uscite.length;i++){
      const ingresso=uscite[i].opposto
      ingresso.prossimo=uscite.at(i-1)
      if(i&&Math.abs(uscite[i].angolo-uscite[i-1].angolo)<1e-8)uscite.ambiguo=true
    }
  }
  function vano(inizio){
    let area=0,passo=inizio,giro=0
    do{
      if(passo===inizio.opposto||passo.uscite.ambiguo)return null
      const {a,b,angolo,prossimo}=passo
      area+=a.x*b.y-a.y*b.x
      const delta=prossimo.angolo-angolo
      giro+=delta>=Math.PI?delta-2*Math.PI:delta< -Math.PI?delta+2*Math.PI:delta
      passo=prossimo
    }while(passo!==inizio)
    if(Math.abs(Math.abs(giro)-2*Math.PI)>1e-6)return null
    return area>1e-8
  }
  const destra=vano(primo),sinistra=vano(primo.opposto)
  if(destra===null||sinistra===null||destra===sinistra)return null
  return lato(destra?1:-1)
}

export function latoInterno(scene,wall){
  if(wall?.kind!=='wall')return null
  const piano=scene.meta?.storeys?.find(p=>p.ids.includes(wall.id))
  const ids=piano&&new Set(piano.ids),pavimenti=[],muri=[]
  for(const i of scene.items){
    if(ids&&!ids.has(i.id)||Math.abs((i.z??0)-(wall.z??0))>1e-5)continue
    if(i.kind==='floor')pavimenti.push(i)
    if(i.kind==='wall')muri.push(i)
  }
  const lato=daPavimenti(pavimenti,wall)
  return lato===undefined?daAnelli(muri,wall):lato
}
