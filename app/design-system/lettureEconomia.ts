import { FONTI, fontiInCaricamento, type Fonti } from '../engines/contabilita-ditta/riepilogo'
import { extraM1Vuoto, FONTI_M1, type ExtraM1 } from '../engines/contabilita-ditta/contabilitaGenerale'
import { leggiFontiDitta, leggiFonte, type ClientLettura } from '../engines/contabilita-ditta/lettura'

const limite = 'Tempo di attesa superato. Premi Aggiorna dati per riprovare.'

// Solo letture. Scaduto il termine, un esito tardivo non può sostituire i dati
// della richiesta successiva. Le operazioni di salvataggio non passano di qui.
export async function letturaEntro<T>(lettura: Promise<T>, ms = 30000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([lettura, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(limite)), ms)
    })])
  } finally { clearTimeout(timer) }
}

export function dittaNonDisponibile() {
  const fonti = fontiInCaricamento()
  for (const f of FONTI) fonti[f] = { stato: 'errore', righe: [], limite }
  return fonti
}

export function extraNonDisponibile() {
  const extra = extraM1Vuoto()
  for (const f of FONTI_M1) extra[f] = { stato: 'errore', righe: [], limite }
  extra.scadenze = { righe: [], errore: limite }
  extra.spese = { archivio: null, errore: limite }
  return extra
}

export async function leggiDitta(client: ClientLettura, corrente: () => boolean) {
  const fonti = await leggiFontiDitta(client)
  // Una richiesta fallita durante l'apertura del registro non deve lasciare il
  // margine bloccato. Rileggiamo una sola volta la fonte interrotta, con lo
  // stesso client e gli stessi permessi. Nessuna fusione tra letture parziali.
  const interrotte = FONTI.filter(f => fonti[f].stato === 'errore')
  if (!interrotte.length || !corrente()) return fonti
  if (interrotte.includes('fatture_emesse')) return leggiFontiDitta(client)
  for (const f of interrotte) {
    if (!corrente()) break
    fonti[f] = await leggiFonte(client, f)
  }
  return fonti
}

const nomi = {
  fatture_emesse: 'fatture emesse', fatture_fornitori: 'fatture ricevute',
  pagamenti_fornitori: 'pagamenti fornitori', pagamenti_operai: 'personale',
  acconti_cantiere: 'acconti', incassi_non_fatturati: 'altri incassi',
  spese_impresa: 'spese generali', fatture_fornitori_righe: 'righe degli acquisti',
  rapportini: 'rapportini', rapportino_prestazioni: 'prestazioni', timbrature: 'timbrature',
}

export function statoLetture(fonti: Fonti, extra: ExtraM1, attesaIncassi: boolean, erroreIncassi: boolean) {
  const attesa: string[] = [], problemi: string[] = []
  if (FONTI.some(f => fonti[f].stato === 'caricamento')) attesa.push('fatture e pagamenti')
  else for (const f of FONTI) if (fonti[f].stato !== 'pronta' || fonti[f].limite) problemi.push(nomi[f])
  if (FONTI_M1.some(f => extra[f].stato === 'caricamento')) attesa.push('spese e personale')
  else {
    for (const f of FONTI_M1) if (extra[f].stato !== 'pronta' || extra[f].limite) problemi.push(nomi[f])
    if (extra.spese?.errore || !extra.spese?.archivio) problemi.push('registro spese')
    if (extra.scadenze.errore) problemi.push('scadenze')
  }
  if (attesaIncassi) attesa.push('incassi')
  else if (erroreIncassi && !problemi.length) problemi.push('incassi')
  return { attesa, problemi }
}
