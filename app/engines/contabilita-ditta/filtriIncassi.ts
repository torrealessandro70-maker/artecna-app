import { situazioneDichiarata } from './dichiarazioniIncassi'
import { residuoImpresa, type FatturaImpresa } from './incassiImpresa'

export const filtriIncassi = ['Da incassare', 'Incassate', 'Tutte'] as const
export type FiltroIncassi = typeof filtriIncassi[number]

export function statoFattura(f: FatturaImpresa) {
  const residuo = residuoImpresa(f)
  if (!(Number(f.totale) > 0) || residuo === null || !Number.isSafeInteger(residuo) || residuo < 0) return 'verifica'
  const { residuoDichiarato } = situazioneDichiarata(f)
  if (residuo === 0 || residuoDichiarato === 0) return 'Incassate'
  return residuoDichiarato !== null && residuoDichiarato > 0 ? 'Da incassare' : 'verifica'
}

export function filtraIncassi(fatture: FatturaImpresa[], cerca: string) {
  const testo = cerca.trim().toLocaleLowerCase('it')
  const tutte = fatture.filter(f => `${f.numero} ${f.cliente}`.toLocaleLowerCase('it').includes(testo))
  const gruppi = { 'Da incassare': [] as FatturaImpresa[], Incassate: [] as FatturaImpresa[], Tutte: tutte, verifica: [] as FatturaImpresa[] }
  for (const f of tutte) gruppi[statoFattura(f)].push(f)
  return gruppi
}
