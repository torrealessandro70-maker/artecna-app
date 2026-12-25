import { selezionaGestione, type QuotaGestione, type TotaliGestionali } from './totaliGestionali'
import { selezionaIncassi, type IncassiDashboard, type QuotaIncasso } from './incassiDashboard'
import { contabilitaGenerale, type ExtraM1, type CategoriaM1 } from '../engines/contabilita-ditta/contabilitaGenerale'
import { type Fonti, type Periodo } from '../engines/contabilita-ditta/riepilogo'

export const indicatori = [
  { id: 'fatturato', categoria: 'Fatture clienti', titolo: 'Documenti emessi', natura: 'Documentato', nota: 'Totale documentale lordo, non incasso.' },
  { id: 'acquisti', categoria: 'Acquisti documentati', titolo: 'Acquisti documentati', natura: 'Documentato', nota: 'Documenti ricevuti, non pagamenti.' },
  { id: 'operai', categoria: 'Pagamenti operai datati', titolo: 'Pagamenti operai', natura: 'Pagato', nota: 'Pagamenti datati, separati dal maturato.' },
  { id: 'previsioni', categoria: 'Scadenze previste', titolo: 'Scadenze previste', natura: 'Previsto', nota: 'Previsioni separate dai flussi effettivi.' },
] as const
export type Metrica = Readonly<{ quotaGestione?: QuotaGestione; quotaIncasso?: QuotaIncasso; id: keyof Modello['disponibilita']; categoria: CategoriaM1; titolo: string; natura: string; nota: string }>
export type Modello = ReturnType<typeof contabilitaGenerale> & { gestione?: TotaliGestionali | null; incassiClienti?: IncassiDashboard }
export function idSerie(metrica: Metrica) {
  if (metrica.quotaGestione) return 'gestione-' + metrica.quotaGestione
  return metrica.quotaIncasso && metrica.quotaIncasso !== 'totale' ? 'incassi-' + metrica.quotaIncasso : metrica.id
}
export type Filtri = Readonly<{ anno: number; da: string; a: string; cantiere: string; categoria: Metrica['id'] }>
export type Origine = Readonly<{ id: string; titolo: string; percorsoProtetto?: string }>
export type Duplicato = { certezza: 'certo' | 'possibile'; documento: Origine; centesimi: number }
export const euro = (n: number | null) => n === null ? 'Non determinabile' : new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: true }).format(n / 100)
export const chiaveMovimento = (m: { fonte: string; id: string; categoria: string }) => `${m.fonte}:${m.id}:${m.categoria}`

// Adapter di sola lettura: filtra gli input e invoca il medesimo motore M1.
// La mappatura cantiere è esplicita nella fixture; una fonte non mappata non viene attribuita.
export function preparaModello(fonti: Fonti, extra: ExtraM1, periodo: Periodo) {
  return contabilitaGenerale(fonti, extra, periodo)
}
export function seleziona(model: Modello, metrica: Metrica, mese?: string) {
  if (metrica.quotaGestione && (model.gestione || metrica.quotaGestione !== 'documenti')) return selezionaGestione(model.gestione ?? null, metrica.quotaGestione, mese)
  if (metrica.quotaIncasso) return selezionaIncassi(model.incassiClienti ?? null, metrica.quotaIncasso, mese)
  const filtro = (m: Modello['movimenti'][number]) => !mese || m.data?.startsWith(mese) === true
  const righe = model.movimenti.filter(m => m.categoria === metrica.categoria && m.sommabile && filtro(m) && m.data !== null)
  const totale = model.somma(metrica.categoria as CategoriaM1, m => m.data !== null && filtro(m))
  return {
    righe,
    centesimi: model.disponibilita[metrica.id] && totale.incompleti === 0 ? totale.importo : null,
    nonDatati: model.senzaData.filter(m => m.categoria === metrica.categoria),
    incompleti: totale.incompleti,
  }
}
