import type { Modello, Metrica } from './contratti'
import type { ArchivioSpese } from '../engines/contabilita-ditta/speseAziendali'

// A partition of one canonical payment family. No invoices, forecasts, linked
// expenses or cumulative declarations are added to these dated cash movements.
export function categorieUscite(modello: Modello, archivio: ArchivioSpese | null | undefined, metrica: Metrica) {
 const categoria = new Map(archivio?.spese.map(s => [s.id, s.categoria] as const))
 const righe = modello.movimenti.filter(m => m.sommabile && m.categoria === metrica.categoria && m.data !== null)
 return [...new Set(righe.map(r => categoria.get(r.id) || 'Categoria non determinabile'))].sort().map(nome => {
  const appartiene = (r: Modello['movimenti'][number]) => r.data !== null && (categoria.get(r.id) || 'Categoria non determinabile') === nome
  const somma = modello.somma(metrica.categoria, appartiene)
  return { nome, righe: righe.filter(appartiene), valore: modello.disponibilita[metrica.id] && somma.incompleti === 0 ? somma.importo : null }
 })
}
