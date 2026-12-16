import { dataValida } from '../../engines/contabilita-ditta/riepilogo'
/** Display only: never parse ambiguous dates or change stored values/timezones. */
export function displayItalianDate(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  const text = String(value)
  return dataValida(text) ? text.slice(8,10)+'/'+text.slice(5,7)+'/'+text.slice(0,4) : text
}

/** Groups an already rounded decimal string; never recomputes or rounds its amount. */
export function displayFixedEuro(fixed: string): string {
  const match = /^(-?)(\d+)\.(\d{2})$/.exec(fixed)
  return match ? match[1]+match[2].replace(/\B(?=(\d{3})+(?!\d))/g,'.')+','+match[3]+' €' : fixed+' €'
}
