import type { LetturaContiIncassi } from '../engines/contabilita-ditta/contiDaVerificare'
import type { MovimentoM1 } from '../engines/contabilita-ditta/contabilitaGenerale'
import type { Periodo } from '../engines/contabilita-ditta/riepilogo'
import { incassiPeriodo } from '../home/incassiHome'
import { finanziario } from '../home/prospettoIncassi'

export const serieIncassi = [
  { quotaIncasso: 'totale', titolo: 'Incassi con data verificata', nota: 'Pagamenti verificati per data di incasso.' },
  { quotaIncasso: 'collegato', titolo: 'Datati con fattura', nota: 'Quote collegate a fatture, anche in attesa di verifica fiscale.' },
  { quotaIncasso: 'senzaFattura', titolo: 'Datati senza fattura', nota: 'Pagamenti per cui è stata verificata l’assenza di fatture collegate.' },
  { quotaIncasso: 'residuo', titolo: 'Datati da riconciliare', nota: 'Quote per cui il collegamento alla fattura è ancora da definire.' },
] as const

export type QuotaIncasso = typeof serieIncassi[number]['quotaIncasso']
export type IncassiDashboard = ReturnType<typeof incassiDashboard>

// La stessa lettura e le stesse quote della Home, senza sommare di nuovo acconti o incassi storici.
export function incassiDashboard(lettura: LetturaContiIncassi | null, periodo: Periodo) {
  const dati = finanziario(incassiPeriodo(lettura, periodo))
  if (!dati || new Set(dati.righe.map(r => r.id)).size !== dati.righe.length) return null
  return dati
}

export function selezionaIncassi(dati: IncassiDashboard, quota: QuotaIncasso, periodo?: string) {
  const righe: MovimentoM1[] = []
  if (!dati) return { righe, centesimi: null, nonDatati: [], incompleti: 0 }
  const voce = serieIncassi.find(s => s.quotaIncasso === quota)!
  for (const r of dati.righe) {
    if (r[quota] <= 0 || (periodo && !r.data.startsWith(periodo))) continue
    const fatture = r.numeri && (quota === 'totale' || quota === 'collegato') ? 'Fatture ' + r.numeri : ''
    righe.push({
      id: r.id, fonte: 'incassi_lordi_clienti', categoria: 'Incassi verificati datati',
      descrizione: [r.cliente, r.cantiere, r.metodo, fatture].filter(Boolean).join(' · '),
      data: r.data, importo: r[quota], criterio: voce.nota, sommabile: true,
    })
  }
  const centesimi = periodo ? righe.reduce((n, r) => n + (r.importo ?? 0), 0) : dati[quota]
  return { righe, centesimi, nonDatati: [], incompleti: 0 }
}
