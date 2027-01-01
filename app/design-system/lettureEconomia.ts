import { FONTI, fontiInCaricamento, testo, type Fonti } from '../engines/contabilita-ditta/riepilogo'
import { extraM1Vuoto, FONTI_M1, type ExtraM1 } from '../engines/contabilita-ditta/contabilitaGenerale'
import { completaFattureEmesse, leggiFontiDitta, leggiFonte, type ClientLettura } from '../engines/contabilita-ditta/lettura'
import { preparaArchivioIva, type DocumentoIva } from '../engines/contabilita-ditta/prospettoIva'
import { xmlFattura } from '../engines/fatture/documento-fiscale'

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
  const fonti = await leggiFontiDitta(client, 'economia')
  // Una richiesta fallita durante l'apertura del registro non deve lasciare il
  // margine bloccato. Rileggiamo una sola volta la fonte interrotta, con lo
  // stesso client e gli stessi permessi. Nessuna fusione tra letture parziali.
  const interrotte = FONTI.filter(f => fonti[f].stato === 'errore')
  if (!interrotte.length || !corrente()) return fonti
  for (const f of interrotte) {
    if (!corrente()) break
    fonti[f] = await leggiFonte(client, f, 'economia')
    if (f === 'fatture_emesse' && corrente()) await completaFattureEmesse(client, fonti)
  }
  return fonti
}

// Il registro storico può riportare solo il nome del professionista.
export function datiProfessionista(originale: string) {
  const xml = xmlFattura(originale)
  const cedente = xml.getElementsByTagNameNS('*', 'CedentePrestatore')[0]
  const anagrafica = cedente?.getElementsByTagNameNS('*', 'Anagrafica')[0]
  const campo = (el: Element | undefined, k: string) => el?.getElementsByTagNameNS('*', k)[0]?.textContent?.trim() || ''
  const nome = campo(anagrafica, 'Denominazione') || [campo(anagrafica, 'Cognome'), campo(anagrafica, 'Nome')].filter(Boolean).join(' ')
  const codici = Array.from(xml.getElementsByTagNameNS('*', 'DatiRiepilogo'), r => campo(r, 'Natura'))
  return { nome, natura: [...new Set(codici.filter(Boolean))].join(', ') }
}

// Solo all'apertura del dettaglio. Gli XML restano locali a ciascun blocco e
// non possono cambiare gli importi della fotografia usata dalla dashboard.
export async function leggiProfessionisti(client: ClientLettura, documenti: DocumentoIva[], signal: AbortSignal) {
  const dati = new Map<string, ReturnType<typeof datiProfessionista>>()
  const richiesti = new Map(documenti.filter(d => d.fonte === 'fatture_fornitori' && d.iva === 0).map(d => [d.id, d]))
  const ids = [...richiesti.keys()]
  for (let i = 0; i < ids.length && !signal.aborted; i += 40) {
    try {
      const blocco = ids.slice(i, i + 40)
      const { data, error } = await client.from('fatture_fornitori').select('id,xml_testo').in('id', blocco).abortSignal(signal)
      if (signal.aborted || error || !Array.isArray(data)) break
      const righe = data.filter(r => blocco.includes(r.id)).map(r => ({
        id: r.id, xml_testo: r.xml_testo, numero_fattura: richiesti.get(r.id)?.numero, data_fattura: richiesti.get(r.id)?.data,
      }))
      const verifica = preparaArchivioIva({
        fatture_emesse: { stato: 'pronta', righe: [] }, fatture_fornitori: { stato: 'pronta', righe },
      })
      verifica.documenti.forEach((d, indice) => {
        if (d.iva === 0 && d.identita === richiesti.get(d.id)?.identita)
          dati.set(d.id, datiProfessionista(testo(righe[indice].xml_testo)))
      })
    } catch { break }
  }
  return dati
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
