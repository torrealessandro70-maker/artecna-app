import type { HomeSnapshot } from './data'
import type { Periodo } from '../engines/contabilita-ditta/riepilogo'

export function incassiPeriodo(lettura: HomeSnapshot['incassi'], periodo: Periodo) {
  if (!lettura?.dati || lettura.errore || lettura.da !== periodo.da || lettura.a !== periodo.a) return null
  const { dati } = lettura
  if (dati.righe.some(r => r.data < periodo.da || r.data > periodo.a)) return null
  if (dati.totale !== dati.fatturato + dati.senzaFattura + dati.riconciliare) return null
  return dati
}

// I cumulativi dei fornitori sono riferiti alla fattura, non al giorno di pagamento.
export function flussiDatati(entrate: number | null, personale: number | null, spese: number | null) {
  const somma = personale === null || spese === null ? null : personale + spese
  const uscite = Number.isSafeInteger(somma) ? somma : null
  const saldo = entrate === null || uscite === null ? null : entrate - uscite
  return { uscite, differenza: Number.isSafeInteger(saldo) ? saldo : null }
}
