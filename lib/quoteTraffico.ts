import type { Abbonamento } from './abbonamenti'
export const modalitaTraffico = ['avviso', 'parziale', 'blocco'] as const
export type ModalitaTraffico = typeof modalitaTraffico[number]
export type Pacchetto = {
  id:string
  byte:number
  centesimi:number
  attivo:boolean
  versione:number
}
export type Ordine = {
  id:string
  chiave:string
  pacchetto:string
  byte:number
  centesimi:number
  stato:'attesa'|'accreditato'|'annullato'
  creato:string
  concluso:string|null
  mese:string|null
  richiedente?:string
}
export type Quota = {
  abbonamento?:Abbonamento|null
  mese:string
  chiave:string
  titolare:boolean
  modalita:ModalitaTraffico
  traffico:number
  limiteTraffico:number|null
  extra:number
  limiteEffettivo:number|null
  stato:'libero'|'parziale'|'blocco'
}
export type Catalogo = {
  pacchetti:Pacchetto[]
  ordini:Ordine[]
}
export type ProfiloTraffico = Catalogo & {quota:Quota}

// Vale soltanto per la pagina online attiva. Le altre schede verificano la
// propria sessione. Nessuna quota, richiesta o credenziale viene persistita.
let corrente: {utente:string, stato:Quota['stato']} | undefined
export function applicaQuota(utente:string, stato:Quota['stato']) {
  corrente = {utente, stato}
}
export function rimuoviQuota(utente:string) {
  if(corrente?.utente===utente)corrente=undefined
}

export function operazionePesante(url:URL, metodo:string, corpo?:BodyInit|null){
  const percorso=url.pathname
  const lettura=['GET','HEAD'].includes(metodo.toUpperCase())
  if(percorso.startsWith('/storage/v1/')){
    // Non ostacolare caricamento, rimozione o pulizia di un file già in corso.
    return (lettura && /^\/storage\/v1\/(object|render\/image)\//.test(percorso)) ||
      (metodo.toUpperCase()==='POST' && percorso.startsWith('/storage/v1/object/sign/'))
  }
  if(percorso==='/rest/v1/rpc/versione_prezzi_artecna')return true
  if(percorso==='/rest/v1/prezzi_lavorazioni')return lettura
  if(percorso==='/rest/v1/rpc/quaderno_su_richiesta'){
    // Il client invia JSON. Per gli invii molto grandi evita una seconda
    // decodifica della scena. Le letture sono riconoscibili dal solo comando.
    const azione=url.searchParams.get('p_azione')
    return azione==='apri'||azione==='archivio'||
      (typeof corpo==='string' && /"p_azione"\s*:\s*"(apri|archivio)"/.test(corpo))
  }
  return false
}
export function rifiutaRichiesta(url:URL, metodo:string, corpo?:BodyInit|null){
  const stato=corrente?.stato
  if(!stato || stato==='libero')return
  if(stato==='parziale' && !operazionePesante(url,metodo,corpo))return
  window.dispatchEvent(new Event('artecna:operazione-limitata'))
  return Response.json({
    code:'PT429',message:stato==='blocco'?'Accesso online sospeso. Quota di traffico esaurita.':
      'Quota esaurita. Download sospeso. Apri Traffico e pacchetti per i dettagli.',
  },{status:429,headers:{'Cache-Control':'no-store'}})
}
