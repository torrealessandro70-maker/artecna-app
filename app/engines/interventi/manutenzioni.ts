import { numeroWhatsApp } from './recapiti'
import { dataValida } from '../contabilita-ditta/riepilogo'
import { nuovoIntervento, type Intervento } from './chiamate'

export type PianoManutenzione = {
  id:string; revisione:number; cliente:string; telefono:string; email:string; indirizzo:string
  lavoro:string; prossima:string; mesi:number; anticipo:number; attiva:boolean; ultima:string; avvisata:string
}

export type ArchivioManutenzioni = {
  piani:readonly PianoManutenzione[]
  caricamento:boolean
  errore:string
  ricarica:()=>void
  salva:(p:PianoManutenzione)=>Promise<void>
}

export function oggiRoma() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone:'Europe/Rome' }).format(new Date())
}

export function nuovoPiano():PianoManutenzione {
  return {
    id:crypto.randomUUID(), revisione:0, cliente:'', telefono:'', email:'', indirizzo:'',
    lavoro:'', prossima:'', mesi:12, anticipo:15, attiva:true, ultima:'', avvisata:'',
  }
}

export const identificativo = (v:unknown):v is string =>
  typeof v === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v)

const emailValida = (s:string) => /^[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(s)
export function pianoValido(p:PianoManutenzione) {
  return !!p && identificativo(p.id) && Number.isSafeInteger(p.revisione) && p.revisione>=0 &&
    typeof p.attiva==='boolean' && Number.isInteger(p.mesi) && p.mesi>=1 && p.mesi<=120 &&
    Number.isInteger(p.anticipo) && p.anticipo>=0 && p.anticipo<=365 &&
    [p.cliente,p.lavoro,p.indirizzo,p.telefono,p.email].every((v,k)=>
      typeof v==='string' && v.length<=[160,350,250,60,254][k]) &&
    !!p.cliente.trim() && !!p.lavoro.trim() && (!p.email || emailValida(p.email)) &&
    dataValida(p.prossima) && p.prossima>='0001-01-01' &&
    (p.ultima==='' || (dataValida(p.ultima) && p.ultima<p.prossima)) &&
    (p.avvisata==='' || p.avvisata===p.prossima)
}

export function statoPiano(p:PianoManutenzione, oggi:string):'scaduta'|'in_scadenza'|'futura'|'sospesa' {
  if (!dataValida(oggi) || !dataValida(p.prossima)) throw Error('Controlla la data della manutenzione.')
  if (!p.attiva) return 'sospesa'
  if (p.prossima<oggi) return 'scaduta'
  return Date.parse(p.prossima)-Date.parse(oggi)<=p.anticipo*86400000 ? 'in_scadenza' : 'futura'
}

export function completaPiano(p:PianoManutenzione, eseguita:string):PianoManutenzione {
  if (!p.attiva || !pianoValido(p) || !dataValida(eseguita) || eseguita>oggiRoma() || eseguita<=p.ultima)
    throw Error('Controlla la data di esecuzione e lo stato della manutenzione.')
  // Ultimo giorno del mese di arrivo per gestire anche il 29 febbraio e i mesi corti.
  const data = new Date(eseguita+'T00:00:00Z')
  const giorno = data.getUTCDate()
  data.setUTCMonth(data.getUTCMonth()+p.mesi+1, 0)
  data.setUTCDate(Math.min(giorno,data.getUTCDate()))
  const prossima = data.toISOString().slice(0,10)
  if (!dataValida(prossima)) throw Error('Prossima scadenza fuori intervallo.')
  return {...p, ultima:eseguita, prossima, avvisata:''}
}

export function bozzaDaPiano(p:PianoManutenzione):Intervento {
  if (!p.attiva || !pianoValido(p)) throw Error('Controlla la manutenzione prima di creare la scheda.')
  return {...nuovoIntervento(),cliente:p.cliente,telefono:p.telefono,indirizzo:p.indirizzo,
    descrizione:p.lavoro,giorno:p.prossima}
}

export function bozzaAvviso(p:PianoManutenzione) {
  return 'Buongiorno '+p.cliente+', le ricordiamo la scadenza del '+p.prossima.split('-').reverse().join('/')+
    ' per '+p.lavoro+'. Ci indica quando sarebbe disponibile per un appuntamento? Grazie.'
}

export function canaliAvviso(p:PianoManutenzione,testo:string) {
  const link:{sms?:string;whatsapp?:string;email?:string} = {}
  if (!testo.trim() || !p.attiva) return link
  const corpo=encodeURIComponent(Array.from(testo.trim(),v=>/^[\uD800-\uDFFF]$/.test(v)?'�':v).join(''))
  const numero=numeroWhatsApp(p.telefono.replace(/[\s()./-]/g,''))
  if (numero) {
    link.sms='sms:+'+numero+'?body='+corpo
    link.whatsapp='https://wa.me/'+numero+'?text='+corpo
  }
  if (emailValida(p.email)) link.email='mailto:'+p.email+'?subject='+encodeURIComponent('Promemoria manutenzione')+'&body='+corpo
  return link
}
