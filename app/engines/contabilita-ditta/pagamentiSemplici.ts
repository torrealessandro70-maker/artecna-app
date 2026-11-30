import { centesimi, dataValida, testo, type Riga, type Periodo } from './riepilogo'
import { tipoFiscaleDocumento } from '../fatture/documento-fiscale'

export const STATI_FORNITORI = ['interamente_pagata', 'parzialmente_pagata', 'non_pagata', 'da_verificare'] as const
export type StatoFornitore = typeof STATI_FORNITORI[number]
export type RigaPagamento = { fattura: Riga; debito: Riga | null; totale: number | null; storico: number | null; dichiarato: number | null; pagato: number | null; residuo: number | null; stato: StatoFornitore; problema: string; idonea: boolean }
export function quadroFornitori(fatture: readonly Riga[], debiti: readonly Riga[], periodo?: Periodo) {
  const righe: RigaPagamento[] = fatture.filter(f => !periodo || dataValida(f.data_fattura) && testo(f.data_fattura) >= periodo.da && testo(f.data_fattura) <= periodo.a).map(fattura => {
    const candidati = debiti.filter(d => d.fattura_id === fattura.id)
    const debito = candidati.length === 1 ? candidati[0] : null
    const totale = centesimi(fattura.importo_totale)
    let tipoXml: string | null = null, erroreXml = false
    try { tipoXml = tipoFiscaleDocumento(fattura) } catch { erroreXml = true }
    const credito = totale !== null && totale <= 0 || tipoXml === 'TD04' || ['TD04', 'NOTA_CREDITO'].includes(testo(fattura.tipo_documento).toUpperCase())
    const d = debito?.dichiarazione_titolare as { stato?: StatoFornitore; cumulativo?: unknown } | null
    const storico = centesimi(debito?.importo_pagato), dichiarato = centesimi(d?.cumulativo)
    let problema = candidati.length > 1 ? 'Più debiti collegati: verifica i collegamenti' : debito?.annullato_at ? 'Debito annullato: verifica il dettaglio' : credito ? 'Nota di credito, rettifica o rimborso: gestione separata' : totale === null ? 'Totale documento non verificabile' : ''
    if (debito?.importo_pagato !== null && debito?.importo_pagato !== undefined && storico === null) problema = 'Cumulativo storico non verificabile'
    if (debito && centesimi(debito.importo_totale) !== totale) problema = 'Saldo rettificato o compensazione: verifica il dettaglio documentale'
    if (erroreXml) problema = 'Tipo documento XML non verificabile: consulta il documento originale'
    if (totale !== null && [storico, dichiarato].some(n => n !== null && (n < 0 || n > totale)) && !credito) problema = 'Cumulativo incompatibile con il documento'
    if (storico !== null && dichiarato !== null && dichiarato < storico) problema = 'Dichiarazione inferiore allo storico: rettifica documentata necessaria'
    const pagato = problema ? null : storico === null && dichiarato === null ? null : Math.max(storico ?? 0, dichiarato ?? 0)
    return { fattura, debito, totale, storico, dichiarato, pagato, residuo: pagato === null || totale === null ? null : totale - pagato, stato: d?.stato ?? (pagato === null ? 'da_verificare' : pagato === totale ? 'interamente_pagata' : pagato > 0 ? 'parzialmente_pagata' : 'non_pagata'), problema, idonea: !problema && totale !== null && totale > 0 }
  })
  const orfani = debiti.filter(d => !d.fattura_id || !fatture.some(f => f.id === d.fattura_id))
  const somma = (fn: (r: RigaPagamento) => number) => righe.reduce((n, r) => n + fn(r), 0)
  return { righe, orfani, pagato: somma(r => r.pagato ?? 0), dichiarato: somma(r => r.problema ? 0 : Math.max(0, (r.dichiarato ?? 0) - (r.storico ?? 0))), storico: somma(r => r.problema ? 0 : r.storico ?? 0), residuo: righe.some(r => (r.totale === null || r.totale > 0) && r.residuo === null) ? null : somma(r => r.residuo ?? 0), daVerificare: righe.filter(r => r.problema || r.pagato === null).length }
}

export function operazioneFornitore(r: RigaPagamento, stato: StatoFornitore, parziale?: string, dettagli?: { data?: string; metodo?: string; riferimento?: string }) {
  if (!r.idonea || r.totale === null) throw Error(r.problema || 'Documento non idoneo')
  const cumulativo = stato === 'interamente_pagata' ? r.totale : stato === 'non_pagata' ? 0 : stato === 'da_verificare' ? null : centesimi(parziale)
  if (stato === 'parzialmente_pagata' && (cumulativo === null || cumulativo <= 0 || cumulativo >= r.totale)) throw Error('Indica il totale effettivamente pagato, inferiore al documento')
  if (cumulativo !== null && cumulativo < (r.storico ?? 0)) throw Error('Lo storico esistente richiede una rettifica documentata')
  if (dettagli?.data && !dataValida(dettagli.data)) throw Error('Data effettiva non valida')
  return { fattura: r.fattura.id, revisione: r.debito?.revisione_debito ?? null, totale: (r.totale / 100).toFixed(2), stato, cumulativo: cumulativo === null ? null : (cumulativo / 100).toFixed(2), ...(dettagli ? { data_effettiva: dettagli.data || null, metodo: dettagli.metodo || null, riferimento: dettagli.riferimento || null } : {}) }
}
