export type EvidenzaSpesa = { pagina: number; testo: string; provenienza: 'testo_pdf' | 'ocr_locale'; affidabilita: 'alta' | 'media' }
export type CampoDocumento<T> = { valore: T | null; evidenze: EvidenzaSpesa[]; affidabilita: 'alta' | 'media' | 'assente'; origine?: 'estratto' | 'calcolato' | 'confermato' | 'proposto' }
import { CAUSALI_INPS, FONTE_CAUSALI_INPS, periodoContributivo } from './causaliInps'
export type ComponenteF24 = { sezione: string; codice: string; anno: string; debito: number; credito: number; sede?: string; causale?: string; identificativo?: string; periodoDal?: string; periodoAl?: string }
export type F24Documento = { tipo: 'delega' | 'disposizione' | 'prenotazione' | 'quietanza'; debiti: number; crediti: number; saldo: number; versato: number | null; componenti: ComponenteF24[] }
export type DocumentaleSpesa = { versione: 1; sha256: string; identita: string; dataDocumento: string | null; codici: string[]; f24: F24Documento | null; campi: Record<string, CampoDocumento<string | number>> }
export type PaginaSpesa = { pagina: number; testo: string; provenienza: EvidenzaSpesa['provenienza'] }
export type AnalisiSpesa = { tipo: string; affidabilita: 'strutturata' | 'parziale'; documentale: DocumentaleSpesa; avvisi: string[]; errori: string[] }
export async function improntaSemanticaSpesa(d: DocumentaleSpesa): Promise<string> {
 const cf = d.campi.contribuente?.valore, ref = d.campi.riferimento?.valore
 if (!d.f24 || typeof cf !== 'string' || typeof ref !== 'string' || !cf || !ref || /[\x00-\x1f]/.test(cf + ref)) return ''
 const rows = d.f24.componenti.map(c => [c.sezione, c.codice, c.anno, c.debito, c.credito].join('\x1e')).sort()
 const canonical = cf + '\x1f' + ref + '\x1f' + rows.join('\x1d')
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical))), x => x.toString(16).padStart(2, '0')).join('')
}
const normalizza = (s: string) => s.normalize('NFKC').replace(/[ \t]+/g, ' ').trim()
export function denaroDocumento(raw: string): number | null {
 const s = raw.replace(/[€\s]/g, '')
 if (!/^-?(?:\d{1,3}(?:\.\d{3})*|\d+),\d{2}$/.test(s) && !/^-?\d+\.\d{2}$/.test(s)) return null
 const n = Math.round(Number(s.includes(',') ? s.replaceAll('.', '').replace(',', '.') : s) * 100)
 return Number.isSafeInteger(n) ? n : null
}
function dataDocumento(raw: string): string | null {
 const match = raw.match(/^(\d{2})[/.\-](\d{2})[/.\-](\d{4})$/)
 const value = match ? `${match[3]}-${match[2]}-${match[1]}` : raw
 if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
 const date = new Date(value + 'T12:00:00Z'); return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value ? value : null
}
export function analizzaDocumentoSpesa(pagine: readonly PaginaSpesa[], sha256: string): AnalisiSpesa {
 if (!/^[a-f0-9]{64}$/.test(sha256) || !pagine.length || pagine.length > 40 || pagine.some(p => p.testo.length > 100000)) throw Error('Documento oltre i limiti o impronta non valida.')
 const righe = pagine.filter(p => !/^\s*LEGENDA\b/i.test(p.testo)).flatMap(p => p.testo.split(/\r?\n/).map(testo => ({ ...p, testo: normalizza(testo) })).filter(r => r.testo))
 const testo = righe.map(r => r.testo).join('\n'), errori: string[] = [], avvisi: string[] = [], campi: DocumentaleSpesa['campi'] = {}
 const campo = (nome: string, etichetta: RegExp, converti: (s: string) => string | number | null = s => s) => {
  const trovati = righe.flatMap(r => { const m = r.testo.match(etichetta); if (!m) return []; const valore = converti(m[1].trim()); return valore === null ? [] : [{ valore, evidenza: { pagina: r.pagina, testo: r.testo.slice(0, 350), provenienza: r.provenienza, affidabilita: r.provenienza === 'ocr_locale' ? 'media' as const : 'alta' as const } }] })
  const valori = [...new Set(trovati.map(r => r.valore))]
  campi[nome] = { valore: valori.length === 1 ? valori[0] : null, evidenze: trovati.map(r => r.evidenza), affidabilita: valori.length === 1 ? trovati.some(r => r.evidenza.affidabilita === 'media') ? 'media' : 'alta' : 'assente', origine: 'estratto' }
  if (valori.length > 1) avvisi.push(`${nome}: più valori differenti, verificare il documento.`)
 }
 campo('beneficiario', /^(?:Beneficiario|Ente beneficiario|Creditore|Professionista)\s*[:=]\s*(.+)$/i)
 campo('descrizione', /^(?:Descrizione|Causale|Oggetto)\s*[:=]\s*(.+)$/i)
 campo('importo', /^(?:Totale documento|Totale da pagare|Importo da pagare|Premio totale|Saldo finale|Saldo F24|Totale versato|Importo pagato)\s*[:=]\s*(.+)$/i, denaroDocumento)
 campo('dal', /^(?:Periodo dal|Riferimento dal)\s*[:=]\s*(.+)$/i, dataDocumento)
 campo('al', /^(?:Periodo al|Riferimento al)\s*[:=]\s*(.+)$/i, dataDocumento)
 campo('dataDocumento', /^Data documento\s*[:=]\s*(.+)$/i, dataDocumento)
 campo('dataPagamento', /^(?:Data pagamento|Data esecuzione|Data addebito eseguito)\s*[:=]\s*(.+)$/i, dataDocumento)
 campo('scadenza', /^(?:Scadenza|Da pagare entro)\s*[:=]\s*(.+)$/i, dataDocumento)
 campo('metodo', /^(?:Metodo pagamento|Modalità pagamento)\s*[:=]\s*(.+)$/i)
 campo('riferimento', /^(?:Protocollo|Riferimento|Numero documento|Identificativo delega|Identificativo versamento)\s*[:=]\s*(.+)$/i)
 campo('contribuente', /^(?:Codice fiscale|Contribuente CF)\s*[:=]\s*([A-Z0-9]{11,16})$/i, s => s.toUpperCase())
 const isF24 = /\bF\s*24\b/i.test(testo), eseguito = /(?:quietanza|pagamento eseguito|versamento eseguito|addebito eseguito)/i.test(testo) && !/(?:annullat|rifiutat|non eseguit|non pagat|in attesa di esecuzione|quietanza da|quietanza richiesta|richiesta di quietanza|fac.?simile|bozza)/i.test(testo)
 const tipo = isF24 ? 'F24' : /\bINPS\b/i.test(testo) ? 'INPS' : /\bINAIL\b/i.test(testo) ? 'INAIL' : /cassa edile/i.test(testo) ? 'Cassa Edile' : /(?:assicurazione|polizza)/i.test(testo) ? 'Assicurazioni' : /(?:parcella|professionista)/i.test(testo) ? 'Parcella professionale' : /bollettino/i.test(testo) ? 'Bollettino' : /ricevuta/i.test(testo) ? 'Ricevuta' : 'Altro documento'
 let f24: F24Documento | null = null
 if (isF24) {
  if (['riferimento', 'contribuente'].some(k => new Set(campi[k].evidenze.map(e => e.testo)).size > 1 && campi[k].valore === null)) errori.push('Più deleghe o contribuenti nel PDF: separa i documenti prima della conferma.');
  const componenti: ComponenteF24[] = []; let sezione = ''
  for (const r of righe) {
   const dettaglioInail = r.testo.match(/^Dettaglio INAIL: codice=([A-Z0-9/|-]+); causale=([A-Z0-9/|-]+); identificativo=([A-Z0-9/|-]+)$/i)
   if (dettaglioInail) {
    const precedente = componenti.at(-1)
    if (!precedente || precedente.sezione !== 'INAIL' || precedente.codice !== dettaglioInail[1] + dettaglioInail[2]) errori.push('Identificativi INAIL non coerenti con la componente.')
    else { precedente.sede = dettaglioInail[1]; precedente.causale = dettaglioInail[2]; precedente.identificativo = dettaglioInail[3] }
    continue
   }
   const inps = r.testo.match(/^Componente INPS\s*\|\s*(\d{4})\s*\|\s*([A-Z]{1,6})\s*\|\s*([A-Z0-9/-]{1,40})\s*\|\s*([\d/ ]+)\s*\|\s*([\d/ ]+)\s*\|\s*([\d., ]+)\s*\|\s*([\d., ]+)$/i)
   if (inps) {
    const dal = periodoContributivo(inps[4]), al = periodoContributivo(inps[5]), debito = denaroDocumento(inps[6]), credito = denaroDocumento(inps[7])
    if (!dal || !al || dal > al || debito === null || credito === null || debito < 0 || credito < 0) { errori.push('Componente INPS: periodo o importi non validi.'); continue }
    // Keep the installed semantic identity contract (sede+causale, no inferred year).
    componenti.push({ sezione: 'INPS', codice: inps[1] + inps[2].toUpperCase(), anno: '', debito, credito, sede: inps[1], causale: inps[2].toUpperCase(), identificativo: inps[3], periodoDal: dal, periodoAl: al })
    continue
   }
   if (/^Componente INPS\b/i.test(r.testo)) { errori.push('Colonne INPS incomplete: verificare il documento.'); continue }
   const section = r.testo.match(/^(?:Sezione\s+)?(ERARIO|INPS|REGIONI|IMU E ALTRI TRIBUTI LOCALI|INAIL|ALTRI ENTI PREVIDENZIALI)(?:\s*[:|])?$/i)
   if (section) sezione = section[1].toUpperCase()
   // Explicit labelled rows or a column-preserving table. No guessing from arbitrary four-digit numbers.
   const m = r.testo.match(/^(?:(ERARIO|INPS|REGIONI|INAIL|IMU)\s*\|\s*)?(?:Codice\s*[:=]\s*)?([A-Z0-9/|-]{2,40})\s*\|\s*(\d{4}|-)\s*\|\s*([\d.,]+)\s*\|\s*([\d.,]+)$/i)
   if (!m || !(m[1] || sezione)) continue
   const debito = denaroDocumento(m[4]), credito = denaroDocumento(m[5]); if (debito === null || credito === null || debito < 0 || credito < 0) { errori.push('Componente F24 non leggibile.'); continue }
   componenti.push({ sezione: (m[1] || sezione).toUpperCase(), codice: m[2].toUpperCase(), anno: m[3] === '-' ? '' : m[3], debito, credito })
  }
  campo('debiti', /^Totale debiti\s*[:=]\s*(.+)$/i, denaroDocumento); campo('crediti', /^Totale crediti(?: compensati)?\s*[:=]\s*(.+)$/i, denaroDocumento)
  const debiti = componenti.reduce((n, c) => n + c.debito, 0), crediti = componenti.reduce((n, c) => n + c.credito, 0), saldo = debiti - crediti
  if (!componenti.length) errori.push('Componenti F24 non determinate: verificare sezioni e colonne sul PDF. Nessun saldo ricostruito dal massimo importo.')
  if (saldo < 0 || !Number.isSafeInteger(debiti) || !Number.isSafeInteger(crediti)) errori.push('Crediti, debiti o saldo non rappresentabili: verifica manuale richiesta.')
  for (const [k, atteso] of [['debiti', debiti], ['crediti', crediti], ['importo', saldo]] as const) if (campi[k]?.valore !== null && campi[k]?.valore !== atteso) errori.push(`${k}: totale dichiarato incompatibile con le componenti.`)
  const stato = eseguito ? 'quietanza' : /prenotaz/i.test(testo) ? 'prenotazione' : /disposizione/i.test(testo) ? 'disposizione' : 'delega'
  if (componenti.length && !errori.length) f24 = { tipo: stato, debiti, crediti, saldo, versato: eseguito ? saldo : null, componenti }
  if (f24 && campi.importo.valore === null) campi.importo = { valore: saldo, origine: 'calcolato', affidabilita: righe.some(r => r.provenienza === 'ocr_locale') ? 'media' : 'alta', evidenze: righe.filter(r => r.testo.includes('|')).map(r => ({ pagina: r.pagina, testo: r.testo.slice(0, 350), provenienza: r.provenienza, affidabilita: r.provenienza === 'ocr_locale' ? 'media' : 'alta' })) }
 }
  const sezioni = new Set(f24?.componenti.map(c => c.sezione.trim().toUpperCase()) || [])
  const soloInail = isF24 && sezioni.size === 1 && sezioni.has('INAIL')
  const inpsDaClassificare = tipo === 'INPS' || (isF24 && sezioni.size === 1 && sezioni.has('INPS'))
  const componentiInps = f24?.componenti.filter(c => c.sezione === 'INPS') || []
  const posizioni = new Set(componentiInps.map(c => c.sede && c.identificativo ? c.sede + ':' + c.identificativo : ''))
  const inpsTitolare = inpsDaClassificare && componentiInps.length > 0 && posizioni.size === 1 && !posizioni.has('') && componentiInps.every(c => c.causale && CAUSALI_INPS[c.causale])
  const categoria = inpsTitolare ? 'INPS titolare' : inpsDaClassificare ? null : soloInail ? 'INAIL' : isF24 ? 'F24' : ['INAIL', 'Cassa Edile', 'Assicurazioni'].includes(tipo) ? tipo : 'Altre spese'
  campi.categoria = { valore: categoria, affidabilita: categoria === null ? 'assente' : righe.some(r => r.provenienza === 'ocr_locale') || tipo === 'Altro documento' || tipo === 'Parcella professionale' ? 'media' : 'alta', evidenze: [] }
  if (inpsDaClassificare && !inpsTitolare) avvisi.push('Seleziona la categoria gestionale INPS titolare o INPS dipendenti dopo verifica: causale o posizione contributiva non univoca.')
  if (soloInail) campi.beneficiario = { valore: 'INAIL', affidabilita: righe.some(r => r.provenienza === 'ocr_locale') ? 'media' : 'alta', evidenze: righe.filter(r => r.testo.startsWith('INAIL |')).map(r => ({ pagina: r.pagina, testo: r.testo, provenienza: r.provenienza, affidabilita: r.provenienza === 'ocr_locale' ? 'media' : 'alta' })) }
  if (componentiInps.length && sezioni.size === 1) {
   const evidenze = righe.filter(r => /^Componente INPS\b/i.test(r.testo)).map(r => ({ pagina: r.pagina, testo: r.testo.slice(0, 350), provenienza: r.provenienza, affidabilita: r.provenienza === 'ocr_locale' ? 'media' as const : 'alta' as const }))
   const estratto = (valore: string | null) => ({ valore, evidenze, affidabilita: valore === null ? 'assente' as const : evidenze.some(e => e.affidabilita === 'media') ? 'media' as const : 'alta' as const })
   campi.beneficiario = estratto('INPS')
   for (const [k, key] of [['periodoDalMese', 'periodoDal'], ['periodoAlMese', 'periodoAl'], ['sedeInps', 'sede'], ['causaleInps', 'causale'], ['posizioneInps', 'identificativo']] as const) {
    const values = new Set(componentiInps.map(c => c[key] || '')); campi[k] = estratto(values.size === 1 && !values.has('') ? [...values][0] : null)
   }
   if (inpsTitolare) {
    avvisi.push(`Classificazione proposta da causale ufficiale INPS: ${FONTE_CAUSALI_INPS}. Conferma la posizione contributiva; la rata non estingue il debito complessivo.`)
    const causali = new Set(componentiInps.map(c => c.causale)), anni = new Set(componentiInps.flatMap(c => [c.periodoDal?.slice(0, 4), c.periodoAl?.slice(0, 4)])), gestione = new Set(componentiInps.map(c => CAUSALI_INPS[c.causale!].gestione))
    if (causali.size === 1 && gestione.size === 1) campi.descrizione = estratto(`INPS ${[...gestione][0]} – ${CAUSALI_INPS[[...causali][0]!].descrizione}${anni.size === 1 ? ' ' + [...anni][0] : ''}`)
   }
   avvisi.push('Periodo contributivo espresso in mese/anno: nessuna data giornaliera o data pagamento dedotta.')
  }
  if (isF24 && sezioni.size > 1) avvisi.push('F24 con sezioni diverse: categoria neutra F24; le componenti restano consultabili senza duplicare il saldo.')
 campi.stato = { valore: eseguito ? 'Interamente pagata' : 'Da verificare', affidabilita: eseguito && righe.some(r => r.provenienza === 'ocr_locale') ? 'media' : 'alta', evidenze: righe.filter(r => /quietanza|eseguito/i.test(r.testo)).map(r => ({ pagina: r.pagina, testo: r.testo.slice(0, 350), provenienza: r.provenienza, affidabilita: r.provenienza === 'ocr_locale' ? 'media' : 'alta' })) }
 if (!eseguito) { campi.dataPagamento = { valore: null, evidenze: [], affidabilita: 'assente' }; avvisi.push('Nessuna esecuzione di pagamento documentata: non dedotta da modalità, scadenza o semplice disposizione.') }
 if (!campi.descrizione.valore) campi.descrizione = { valore: tipo, affidabilita: 'media', evidenze: [] }
 const chiave = f24 && campi.contribuente.valore && campi.riferimento.valore ? JSON.stringify([campi.contribuente.valore, campi.riferimento.valore, [...f24.componenti].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))]) : ''
 if (!chiave) avvisi.push('Identità semantica incompleta: confronto duplicati da verificare prima della conferma.')
 if (!isF24) avvisi.push('Riconoscimento parziale: campi estratti soltanto da etichette esplicite; nessuna competenza fiscale dedotta.')
 return { tipo, affidabilita: f24 && !errori.length ? 'strutturata' : 'parziale', documentale: { versione: 1, sha256, identita: '', dataDocumento: typeof campi.dataDocumento.valore === 'string' ? campi.dataDocumento.valore : null, codici: f24?.componenti.map(c => c.codice) || [], f24, campi }, errori, avvisi }
}
export function applicaPropostaSpesa<T extends Record<string, unknown>>(bozza: T, analisi: AnalisiSpesa, modificati: ReadonlySet<string>, confermati: ReadonlySet<string> = new Set()): { bozza: T; conflitti: string[] } {
 const proposta = { ...bozza }, conflitti: string[] = []
 for (const [k, campo] of Object.entries(analisi.documentale.campi)) {
  if (!(k in bozza) || campo.valore === null || campo.affidabilita !== 'alta') continue
  if (modificati.has(k) && !confermati.has(k) && bozza[k] !== campo.valore) { conflitti.push(k); continue }
  ;(proposta as Record<string, unknown>)[k] = campo.valore
 }
 return { bozza: proposta, conflitti }
}
