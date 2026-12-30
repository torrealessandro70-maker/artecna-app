import { codiciPiano, type Piano } from './abbonamenti'
import { costoModello, costiFissi, eccedenze, type Costi } from './redditivita'

export function pianoEsempio(piani:Piano[]){
  return codiciPiano.map((codice,i)=>{
    const p=piani.find(t=>t.codice===codice)
    return {
      codice,numero:[4,4,2][i],
      mensile:(p?.mensile??[2900,5900,9900][i])/100,
      annuale:(p?.annuale??[29000,59000,99000][i])/100,
      spazio:p?.spazio==null?[2,10,30][i]:p.spazio/1e9,
      traffico:p?.traffico==null?[10,30,100][i]:p.traffico/1e9,
      mini:[50,150,300][i],sol:[0,5,15][i],minuti:[15,45,90][i],web:0,
    }
  })
}
export type ScenarioPiano=ReturnType<typeof pianoEsempio>[number]
export const ipotesiIniziali={
  usoTraffico:100,usoSpazio:100,usoAI:100,quotaDati:20,assistenza:0,
  tokenIn:10000,tokenOut:2000,trafficoInterno:10,fileInterni:1,datiInterni:.3,
}
export type Ipotesi=typeof ipotesiIniziali
export function simula(piani:ScenarioPiano[],c:Costi,h:Ipotesi){
  const n=piani.reduce((s,p)=>s+p.numero,0)
  const traffico=piani.reduce((s,p)=>s+p.numero*p.traffico,0)*h.usoTraffico/100
  const spazio=piani.reduce((s,p)=>s+p.numero*p.spazio,0)*h.usoSpazio/100
  const archivio=(gb:number)=>{
    const dati=h.datiInterni+gb*h.quotaDati/100
    return {dati,disco:Math.ceil(dati*1.25-1e-8),file:h.fileInterni+gb*(1-h.quotaDati/100)}
  }
  const volumi=archivio(spazio),interni=archivio(0)
  const rete=h.trafficoInterno+traffico
  const extra=eccedenze(c,rete,volumi.file,volumi.disco)
  const propri=eccedenze(c,h.trafficoInterno,interni.file,interni.disco)
  const fissi=costiFissi(c)+propri.traffico+propri.file+propri.disco
  const datiExtra=extra.disco+extra.file-propri.disco-propri.file
  const stima=(modello:string,richieste:number,web=0)=>costoModello({
    modello,richieste,web,ingresso:richieste*h.tokenIn,uscita:richieste*h.tokenOut,cache:0,secondi:0,incomplete:0,
  },c)
  const righe=piani.map(p=>{
    const ai=(stima('gpt-4.1-mini',p.mini,p.web)+stima('gpt-6.1-sol',p.sol)+p.minuti*c.whisperMin/c.cambio)*h.usoAI/100
    const costoTraffico=traffico?(extra.traffico-propri.traffico)*p.traffico*h.usoTraffico/100/traffico:0
    const costoArchivio=spazio?datiExtra*p.spazio*h.usoSpazio/100/spazio:0
    const costo=(n?fissi/n:0)+ai+costoTraffico+costoArchivio+h.assistenza
    return {...p,ai,costo,costoTraffico,costoArchivio,margine:p.mensile-costo,margineAnno:p.annuale-costo*12}
  })
  const ai=righe.reduce((s,r)=>s+r.ai*r.numero,0)
  const costi=costiFissi(c)+extra.traffico+extra.file+extra.disco+ai+n*h.assistenza
  const ricavo=righe.reduce((s,r)=>s+r.mensile*r.numero,0)
  const annuo=righe.reduce((s,r)=>s+r.annuale*r.numero,0)
  return {n,righe,extra,volumi,rete,ai,costi,ricavo,annuo,margine:ricavo-costi,margineAnno:annuo-12*costi}
}
