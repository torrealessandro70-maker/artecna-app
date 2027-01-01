import { dataValida, importoDocumentoFirmato, type Riga } from '../contabilita-ditta/riepilogo'
import { tipoFiscaleDocumento } from './documento-fiscale'
import { statoClassificazione, type ClassificazioneFattura } from './statoRigheFattura'

export type PeriodoFatture = number | 'tutti' | 'senza-data' | 'intervallo' | 'arretrati' | 'verifica'
export type CampoTotale = 'importo_totale' | 'totale'

const calendario = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', year: 'numeric' })
export function annoCorrente(oggi = new Date()) {
  return Number(calendario.format(oggi))
}

export function annoFattura(f: Riga) {
  return dataValida(f.data_fattura) ? Number(f.data_fattura.slice(0, 4)) : null
}

export function anniDisponibili(fatture: readonly Riga[], corrente: number) {
  const anni = new Set([corrente, corrente - 1, corrente - 2])
  let senzaData = 0
  for (const f of fatture) {
    const anno = annoFattura(f)
    if (anno === null) senzaData++
    else anni.add(anno)
  }
  return { anni: [...anni].sort((a, b) => b - a), senzaData }
}

export function nelPeriodo(f: Riga, periodo: PeriodoFatture, da = '', a = '', arretrati?: ReturnType<typeof acquistiArretrati> | null) {
  if (periodo === 'tutti') return true
  if (periodo === 'arretrati') return arretrati?.aperti.has(String(f.id)) === true
  if (periodo === 'verifica') return arretrati?.daVerificare.has(String(f.id)) === true
  if (periodo === 'intervallo') {
    const data = f.data_fattura
    return dataValida(data) && (!da || data >= da) && (!a || data <= a)
  }
  return annoFattura(f) === (periodo === 'senza-data' ? null : periodo)
}

function tipoFornitore(f: Riga) {
  try {
    return tipoFiscaleDocumento(f) ?? String(f.tipo_documento ?? '').trim().toUpperCase()
  } catch {
    return null
  }
}

// Il riepilogo è documentale. Pagamenti, movimenti di materiale e ripartizioni
// non vanno sommati una seconda volta al totale della fattura.
export function totaleDocumenti(fatture: readonly Riga[], campo: CampoTotale) {
  let totale = 0
  for (const f of fatture) {
    let documento = f
    if (campo === 'importo_totale') {
      const tipo = tipoFornitore(f)
      if (tipo === null) return null
      documento = { ...f, tipo_documento: tipo }
    }
    const cent = importoDocumentoFirmato(documento, campo)
    if (cent === null || !Number.isSafeInteger(totale + cent)) return null
    totale += cent
  }
  return totale
}

export function acquistiArretrati(fatture: readonly Riga[], corrente: number,
  perFattura: ReadonlyMap<string, ClassificazioneFattura>) {
  const aperti = new Set<string>()
  const daVerificare = new Set<string>()
  let inVerifica = false
  for (const f of fatture) {
    const anno = annoFattura(f)
    if (anno === null || anno >= corrente) continue
    const id = String(f.id)
    const tipo = tipoFornitore(f)
    if (tipo === null) { daVerificare.add(id); continue }
    if (['TD04', 'TD08', 'NOTA_CREDITO', 'NOTA DI CREDITO'].includes(tipo)) continue
    const dettaglio = perFattura.get(id)
    if (!dettaglio) {
      if (f.stato === 'da_assegnare' || f.stato === 'parzialmente_assegnata') aperti.add(id)
      continue
    }
    if (dettaglio.assegnate === 'verifica') { inVerifica = true; continue }
    if (statoClassificazione(dettaglio).completo) continue
    const { assegnate, righe, totale, sospese } = dettaglio
    if (sospese || !righe || totale == null || !Number.isSafeInteger(totale) ||
        assegnate === null || !Number.isSafeInteger(assegnate ?? 0) || (assegnate ?? 0) < 0 ||
        righe + (assegnate ?? 0) >= totale) daVerificare.add(id)
    else aperti.add(id)
  }
  return { aperti, daVerificare, inVerifica }
}
