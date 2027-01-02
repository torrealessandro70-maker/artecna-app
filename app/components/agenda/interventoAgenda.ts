import { dataLocale, type AttivitaAgenda } from './utils'
import { pianoValido, type PianoManutenzione } from '../../engines/interventi/manutenzioni'

export type DatiInterventoAgenda = {
  id: string; numero: string; cliente: string; indirizzo: string; telefono: string
  giorno: string; descrizione: string; ore: number
}

function datiValidi(v: unknown): v is DatiInterventoAgenda {
  if (!v || typeof v !== 'object') return false
  const d = v as DatiInterventoAgenda
  return typeof d.id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(d.id) &&
    typeof d.numero === 'string' && !!d.numero.trim() && typeof d.cliente === 'string' && !!d.cliente.trim() &&
    typeof d.giorno === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.giorno) &&
    dataLocale(new Date(d.giorno+'T12:00:00')) === d.giorno &&
    [d.descrizione,d.indirizzo,d.telefono].every(s=>typeof s==='string') && Number.isFinite(d.ore) && d.ore >= 0
}

// L'Agenda è per utente. Due dispositivi che salvano insieme la stessa
// scheda propongono la stessa chiave primaria e il secondo inserimento
// passa dal normale conflitto dell'Agenda, senza sovrascrivere il primo.
async function idAttivita(user: string, tipo: 'intervento' | 'manutenzione', origine: string) {
  const chiave = new TextEncoder().encode('artecna:agenda-'+tipo+':'+user+':'+origine)
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',chiave),0,16)
  bytes[6] = (bytes[6] & 15) | 128
  bytes[8] = (bytes[8] & 63) | 128
  const hex = Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-')
}

export async function bozzaAgendaIntervento(user: string, dati: unknown): Promise<AttivitaAgenda | null> {
  if (!user || !datiValidi(dati)) return null
  const {id,numero,cliente,descrizione,indirizzo,telefono,giorno,ore} = dati
  const intervento = id.toLowerCase()
  const minuti = Math.round(ore*60)
  const fine = 9*60 + (minuti>0 && minuti<15*60 ? minuti : 60)
  const titolo = numero.trim()+' · '+cliente.trim()
  return {
    id: await idAttivita(user,'intervento',intervento),
    titolo, descrizione: [descrizione,indirizzo,telefono].map(s=>s.trim()).filter(Boolean).join('\n'),
    data: giorno, ora: '09:00', oraFine: String(Math.floor(fine/60)).padStart(2,'0')+':'+String(fine%60).padStart(2,'0'),
    tipo: 'Intervento su chiamata', stato: 'da_fare', createdAt: new Date().toISOString(),
    collegamento: { tipo: 'intervento', id: intervento, etichetta: titolo },
  }
}

export async function bozzaAgendaManutenzione(user: string, p: PianoManutenzione): Promise<AttivitaAgenda | null> {
  if (!user || !pianoValido(p) || !p.attiva || !p.revisione) return null
  // Solo «Segna eseguita» cambia il ciclo. Spostare l'appuntamento o
  // correggere la scadenza nel registro deve riaprire lo stesso impegno.
  const ciclo = p.ultima || 'iniziale'
  const titolo = 'Manutenzione · '+p.cliente.trim()
  return {
    id: await idAttivita(user,'manutenzione',p.id+':'+ciclo),
    titolo, descrizione: [p.lavoro,p.indirizzo,p.telefono].map(s=>s.trim()).filter(Boolean).join('\n'),
    data: p.prossima, ora: '09:00', oraFine: '10:00',
    tipo: 'Manutenzione', stato: 'da_fare', createdAt: new Date().toISOString(),
    collegamento: { tipo: 'manutenzione', id: p.id, etichetta: titolo, ciclo, scadenza: p.prossima },
  }
}

export function cercaAppuntamento(bozza: AttivitaAgenda, elenco: AttivitaAgenda[]) {
  const origine = bozza.collegamento
  const collegate = elenco.filter(({collegamento: c})=>c && c.tipo===origine?.tipo && c.id===origine.id &&
    (c.tipo!=='manutenzione' || c.ciclo===origine.ciclo))
  const esistente = collegate[0]
  const conflitto = collegate.length>1 || !!esistente?.piano?.indisponibile ||
    elenco.some(a=>a.id===bozza.id && a!==esistente)
  return { esistente, conflitto }
}
