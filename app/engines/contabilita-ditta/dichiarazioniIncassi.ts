import { centesimi } from './riepilogo'
import { nettoQuote, residuoImpresa, type FatturaImpresa, type OperazioneIncasso } from './incassiImpresa'

/** Cumulatives describe the same invoice, never additional money to sum. */
export function situazioneDichiarata(f: Pick<FatturaImpresa, 'totale' | 'quote' | 'storico_dichiarato' | 'dichiarazione'>) {
  const totale = centesimi(f.totale), quote = nettoQuote(f), d = f.dichiarazione
  const storico = centesimi(f.storico_dichiarato)
  let dichiarato: number | null = storico !== null && totale !== null && storico >= 0 && storico <= Math.abs(totale) ? storico : null
  if (d && !d.documentata) {
    if (d.stato === 'interamente_incassata') dichiarato = totale === null ? null : Math.abs(totale)
    else if (d.stato === 'non_incassata') dichiarato = 0
    else if (d.stato === 'da_verificare') dichiarato = null
    else dichiarato = centesimi(d.importo_cumulativo)
  }
  if (totale === null || dichiarato !== null && (dichiarato < 0 || dichiarato > Math.abs(totale))) dichiarato = null
  const copertura = dichiarato === null ? quote : Math.max(quote, dichiarato)
  return { dichiarato, quote, copertura, residuoDichiarato: dichiarato === null || totale === null ? null : Math.abs(totale) - copertura,
    senzaData: dichiarato !== null && dichiarato > quote && !d?.data_effettiva,
    daCompletare: dichiarato === null || dichiarato > quote }
}

export function scegliSituazione(op: OperazioneIncasso, f: FatturaImpresa, stato: OperazioneIncasso['stato']): OperazioneIncasso {
  const residuo = residuoImpresa(f)
  return { ...op, stato, documentata: false, fonte_dichiarazione: 'Dichiarazione esplicita del titolare',
    quota: stato === 'interamente_incassata' && residuo !== null ? (residuo / 100).toFixed(2) : stato === 'non_incassata' || stato === 'da_verificare' ? '0.00' : op.quota }
}

export function propostaDichiarazione(f: FatturaImpresa, op: OperazioneIncasso) {
  const s = situazioneDichiarata(f), residuo = residuoImpresa(f)
  if (s.dichiarato === null || residuo === null) return op
  const quota = Math.max(0, s.dichiarato - s.quote)
  return { ...op, stato: (quota === residuo && quota > 0 ? 'interamente_incassata' : quota > 0 ? 'parzialmente_incassata' : op.stato) as OperazioneIncasso['stato'], quota: (quota / 100).toFixed(2) }
}
