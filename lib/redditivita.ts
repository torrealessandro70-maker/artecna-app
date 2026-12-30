import type { Abbonamento, Piano } from './abbonamenti'

// Ipotesi commerciali del 29/12/2026, IVA esclusa. Le tariffe in dollari
// si dividono per il cambio. Non sono fatture né modifiche ai fornitori.
export const costiIniziali = {
  cambio: 1.0662, supabase: 40, vercel: 20, altriEuro: 0,
  trafficoIncluso: 250, trafficoGB: .09, fileInclusi: 100, fileGB: .0213,
  discoIncluso: 8, discoGB: .125,
  miniIn: .4, miniCache: .1, miniOut: 1.6,
  solIn: 2, solCache: .1, solOut: 10, whisperMin: .006, webMille: 10,
}
export type Costi = typeof costiIniziali
export const etichetteCosti: Record<keyof Costi,string> = {
  cambio:'Cambio · USD per 1 €', supabase:'Supabase e server · $/mese',
  vercel:'Vercel · $/mese', altriEuro:'Altri costi fissi · €/mese',
  trafficoIncluso:'Traffico incluso · GB', trafficoGB:'Traffico extra · $/GB',
  fileInclusi:'File inclusi · GB', fileGB:'File extra · $/GB',
  discoIncluso:'Database incluso · GB', discoGB:'Disco extra · $/GB',
  miniIn:'4.1 mini · ingresso', miniCache:'4.1 mini · cache', miniOut:'4.1 mini · uscita',
  solIn:'6.1 Sol · ingresso', solCache:'6.1 Sol · cache', solOut:'6.1 Sol · uscita',
  whisperMin:'Whisper · $/minuto', webMille:'Web · $/1.000 ricerche',
}
const chiavi = Object.keys(costiIniziali) as (keyof Costi)[]
export function costiValidi(x:unknown):x is Costi {
  if(!x || typeof x!=='object' || Array.isArray(x) || Object.keys(x).length!==chiavi.length)return false
  return chiavi.every(k=>{
    const v=(x as Costi)[k]
    return Object.prototype.hasOwnProperty.call(x,k) && typeof v==='number' && Number.isFinite(v) &&
      (k==='cambio' ? v>=.01 && v<=100 : v>=0 && v<=1_000_000) && Number(v.toFixed(6))===v
  })
}

type Conteggi={richieste:number,ingresso:number,cache:number,uscita:number,secondi:number,web:number,incomplete:number}
export type UsoAI=Conteggi & {modello:string}
export type Importi=Conteggi & {
  canone:number,pacchetti:number,ricavi:number,fissi:number,costoTraffico:number,
  costoArchivio:number,costoAI:number,costi:number,margine:number
}
export type RigaRegistro={
  chiave:string,nome:string,account:number,titolare:boolean,file:number,dati:number,
  traffico:number|null,dal:string|null,abbonamento:Abbonamento|null,ordini:number,
  pacchetti:number,ai:UsoAI[]
}
export type RegistroReddito={
  mese:string,al:string,dal:string,versione:number,parametri:Costi|null,piani:Piano[],
  nonAttribuiti:number,imprese:RigaRegistro[],soloSimulazione?:boolean
}
export type ImpresaReddito=Omit<RigaRegistro,'ai'> & Importi & {ai:(UsoAI & {costo:number})[]}
export type Redditivita=Omit<RegistroReddito,'imprese'|'parametri'> & {
  parametri:Costi,imprese:ImpresaReddito[],nonRipartiti:number,totali:Importi
}
const vuoti:Importi={
  canone:0,pacchetti:0,ricavi:0,fissi:0,costoTraffico:0,costoArchivio:0,costoAI:0,costi:0,margine:0,
  richieste:0,ingresso:0,cache:0,uscita:0,secondi:0,web:0,incomplete:0,
}
export function costoModello(a:UsoAI,c:Costi) {
  const sol=a.modello==='gpt-6.1-sol', mini=a.modello==='gpt-4.1-mini'
  // La cache è già compresa nell'ingresso. Il blocco di ricerca di mini
  // si applica al solo strumento web_search e non al testo dell'utente.
  const token=sol || mini ? (
    (a.ingresso-a.cache+(mini?8000*a.web:0))*(sol?c.solIn:c.miniIn) +
    a.cache*(sol?c.solCache:c.miniCache) + a.uscita*(sol?c.solOut:c.miniOut)
  )/1e6 : 0
  return (token+a.web*c.webMille/1000+a.secondi*c.whisperMin/60)/c.cambio
}

export const costiFissi=(c:Costi)=>(c.supabase+c.vercel)/c.cambio+c.altriEuro
export function eccedenze(c:Costi,traffico:number,file:number,disco:number){
  return {
    traffico:Math.max(0,traffico-c.trafficoIncluso)*c.trafficoGB/c.cambio,
    file:Math.max(0,file-c.fileInclusi)*c.fileGB/c.cambio,
    disco:Math.max(0,disco-c.discoIncluso)*c.discoGB/c.cambio,
  }
}
function canone(i:RigaRegistro){
  const a=i.abbonamento
  if(i.titolare || !a || a.scaduto)return 0
  return a.centesimi/(a.periodicita==='annuale'?1200:100)
}
const quota=(peso:number,totale:number)=>totale>0?peso/totale:0

// I ricavi ricorrenti sono equivalenti mensili dei contratti attivi.
// Gli ordini di traffico sono già filtrati per mese e accredito dal registro.
export function calcolaRedditivita(q:RegistroReddito):Redditivita {
  const c=q.parametri??costiIniziali
  const paganti=q.imprese.filter(i=>canone(i)>0).length
  const fissi=costiFissi(c)
  const file=q.imprese.reduce((s,i)=>s+i.file,q.nonAttribuiti)
  const dati=q.imprese.reduce((s,i)=>s+i.dati,0)
  const traffico=q.imprese.reduce((s,i)=>s+(i.traffico??0),0)
  const extra=eccedenze(c,traffico/1e9,file/1e9,dati/1e9)
  const nonRipartiti=(paganti===0?fissi:0)+extra.file*quota(q.nonAttribuiti,file)
  const totali={...vuoti}
  const imprese=q.imprese.map(i=>{
    const v={...vuoti,canone:canone(i),pacchetti:i.pacchetti/100}
    v.ricavi=v.canone+v.pacchetti
    v.fissi=v.canone>0?fissi/paganti:0
    v.costoArchivio=extra.file*quota(i.file,file)+extra.disco*quota(i.dati,dati)
    v.costoTraffico=extra.traffico*quota(i.traffico??0,traffico)
    const ai=i.ai.map(a=>{
      const costo=costoModello(a,c)
      v.costoAI+=costo
      v.richieste+=a.richieste
      v.ingresso+=a.ingresso
      v.cache+=a.cache
      v.uscita+=a.uscita
      v.secondi+=a.secondi
      v.web+=a.web
      v.incomplete+=a.incomplete
      return {...a,costo}
    })
    v.costi=v.fissi+v.costoArchivio+v.costoTraffico+v.costoAI
    v.margine=v.ricavi-v.costi
    for(const k of Object.keys(v) as (keyof Importi)[])totali[k]+=v[k]
    return {...i,...v,ai}
  })
  totali.fissi=fissi
  totali.costoArchivio=extra.file+extra.disco
  totali.costi+=nonRipartiti
  totali.margine=totali.ricavi-totali.costi
  return {...q,parametri:c,imprese,totali,nonRipartiti}
}

export function ricalcola(q:Redditivita,c:Costi):Redditivita {
  return calcolaRedditivita({...q,parametri:c,
    imprese:q.imprese.map(i=>({...i,pacchetti:Math.round(i.pacchetti*100)}))})
}
