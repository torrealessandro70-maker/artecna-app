// Listino e contratto dell’impresa sono distinti. Lo storico non dipende
// dal prezzo o dai moduli attualmente selezionati nel listino.
export const codiciPiano = ['base', 'professional', 'premium'] as const
export type CodicePiano = typeof codiciPiano[number]
export const nomiPiano = {base:'Base', professional:'Professional', premium:'Premium'}
export const moduli = {
  creaPreventivo:'Crea preventivo', creaPos:'Crea POS', creaPimus:'Crea PiMUS',
  prezzari:'Prezzari', quaderno3D:'Quaderno 3D online', rapportini:'Rapportini',
  attivita:'Attività', economia:'Economia generale', registro:'Registro',
  pagamenti:'Pagamenti', operai:'Operai', agenda:'Agenda',
}
export type Modulo = keyof typeof moduli
export type Periodicita = 'mensile'|'annuale'
type Condizioni = {
  codice:CodicePiano, versione:number, spazio:number|null, traffico:number|null, moduli:Modulo[]
}
export type Piano = Condizioni & {attivo:boolean, mensile:number|null, annuale:number|null}
export type Abbonamento = Condizioni & {
  periodicita:Periodicita, centesimi:number, dal:string, scadenza:string, scaduto:boolean
}

export const codiceValido = (x:unknown):x is CodicePiano =>
  typeof x==='string' && codiciPiano.some(c=>c===x)
export const moduloValido = (x:unknown):x is Modulo =>
  typeof x==='string' && Object.prototype.hasOwnProperty.call(moduli,x)
const intero = (x:unknown,min:number,max:number):x is number =>
  typeof x==='number' && Number.isSafeInteger(x) && x>=min && x<=max
const limite = (x:unknown) => x===null || intero(x,1,1e15)
const prezzo = (x:unknown) => x===null || intero(x,0,1e8)
const giorno = (x:unknown):x is string =>
  typeof x==='string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x)) &&
  new Date(x).toISOString().slice(0,10)===x
function condizioniValide(p:Record<string,unknown>){
  return codiceValido(p.codice) && intero(p.versione,1,2147483647) &&
    limite(p.spazio) && limite(p.traffico) && Array.isArray(p.moduli) &&
    p.moduli.length<=Object.keys(moduli).length && p.moduli.every(moduloValido) &&
    new Set(p.moduli).size===p.moduli.length
}
export function pianoValido(p:unknown):p is Piano {
  if(!p || typeof p!=='object')return false
  const x=p as Record<string,unknown>
  return condizioniValide(x) && typeof x.attivo==='boolean' && prezzo(x.mensile) && prezzo(x.annuale) &&
    (!x.attivo || x.mensile!==null || x.annuale!==null)
}
export function listinoValido(p:unknown):p is Piano[] {
  return Array.isArray(p) && p.length===codiciPiano.length && p.every(pianoValido) &&
    new Set(p.map(x=>x.codice)).size===codiciPiano.length
}
export function abbonamentoValido(p:unknown):p is Abbonamento {
  if(!p || typeof p!=='object')return false
  const x=p as Record<string,unknown>
  return condizioniValide(x) && (x.periodicita==='mensile' || x.periodicita==='annuale') &&
    intero(x.centesimi,0,1e8) && giorno(x.dal) && giorno(x.scadenza) && x.dal<x.scadenza &&
    typeof x.scaduto==='boolean'
}
