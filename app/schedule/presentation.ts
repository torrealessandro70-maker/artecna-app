import {statusOf} from '../components/agenda/bridge'
import {statuses} from '../components/attivitaModel'
import { dataValida } from '../engines/contabilita-ditta/riepilogo'
import { evidenzaScadenza } from '../engines/contabilita-ditta/scadenziarioOperativo'
import type { Scadenza } from '../engines/contabilita-ditta/scadenziario'
import { aggiungiGiorni, type AttivitaAgenda } from '../components/agenda/utils'
export type ScheduleItem = { id: string; date: string; category: string; status: string; site?: string; bucket: string }
export function fiscalItems(rows: readonly Scadenza[], today: string): ScheduleItem[] {
  return rows.map(row => { const evidence = evidenzaScadenza(row, today); return { id: row.id, date: row.dataScadenza, category: row.tipo, status: row.stato, bucket: evidence === 'Pagata' ? 'Completate' : evidence === 'Archiviata' ? 'Archiviate' : evidence === 'Scaduta' ? 'Superate' : evidence === 'Futura' ? 'Future' : 'Imminenti' } })
}
export function agendaItems(rows: readonly AttivitaAgenda[], today: string): ScheduleItem[] {
  const tomorrow = aggiungiGiorni(today, 1)
  return rows.map(row => ({ id: row.id, date: row.data, category: row.piano?.indisponibile ? 'Indisponibilità' : row.tipo, status: row.piano?.indisponibile ? 'Indisponibile' : statuses[statusOf(row)], site: row.collegamento?.tipo === 'cantiere' ? row.collegamento.etichetta : undefined, bucket: row.piano?.indisponibile ? 'Indisponibilità' : row.stato === 'completata' ? 'Completate' : !dataValida(row.data) ? 'Senza data certa' : row.data < today ? 'Superate' : row.data <= tomorrow ? 'Imminenti' : 'Future' }))
}
export function italianDate(value: string): string { return dataValida(value) ? value.slice(8,10)+'/'+value.slice(5,7)+'/'+value.slice(0,4) : value || 'Data non determinabile' }
export function filterItems(rows: readonly ScheduleItem[], filters: { from: string; to: string; category: string; status: string; site: string; day: string }): ScheduleItem[] {
  if ((filters.from && !dataValida(filters.from)) || (filters.to && !dataValida(filters.to)) || (filters.from && filters.to && filters.from > filters.to)) return []
  return rows.filter(row => (!filters.from || (dataValida(row.date) && row.date >= filters.from)) && (!filters.to || (dataValida(row.date) && row.date <= filters.to)) && (!filters.category || row.category === filters.category) && (!filters.status || row.status === filters.status) && (!filters.site || row.site === filters.site) && (!filters.day || row.date === filters.day))
}
export function monthDays(month: string): string[] { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !dataValida(month+'-01')) return []; const year=Number(month.slice(0,4)),m=Number(month.slice(5)); const count=new Date(Date.UTC(year,m,0)).getUTCDate(); return Array.from({length:count},(_,i)=>month+'-'+String(i+1).padStart(2,'0')) }
export function readScheduleView(raw: string | null): 'list' | 'calendar' { try { return JSON.parse(raw || 'null') === 'calendar' ? 'calendar' : 'list' } catch { return 'list' } }
