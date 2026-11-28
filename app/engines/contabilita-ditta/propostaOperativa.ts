import { centesimi } from './riepilogo'
import { decimale, ripartisci, type SnapshotRiconciliazione } from './riconciliazioneUnificata'

/** Propose only documented fiscal groups and already recorded payments. Never attest a contract or create cash. */
export function propostaOperativa(d: SnapshotRiconciliazione, fattura: string, acconto: string) {
  const f = d.fatture.find(f => f.id === fattura), a = d.acconti.find(a => a.id === acconto)
  const valori: Record<number, string> = {}
  if (!f || !a || !f.documento.valida) return { valori, incasso: '', motivo: 'Seleziona il documento e verifica la fonte fiscale.' }
  const netto = (centesimi(a.importo) ?? 0) - (centesimi(a.attribuito) ?? 0)
  for (const g of f.documento.gruppi ?? []) {
    const usato = f.quote.filter(q => !q.revocata).flatMap(q => q.allocazioni ?? []).filter(q => q.indice === g.indice).reduce((s, q) => s + (centesimi(q.imponibile) ?? 0), 0)
    const residuo = (centesimi(g.imponibile) ?? 0) - usato
    if (residuo > 0) valori[g.indice] = decimale(residuo)
  }
  try {
    const risultato = ripartisci(f, valori)
    // Multiple rates are safe only for a complete, unambiguous contractual match.
    if (risultato.netto !== netto) return { valori: {}, incasso: '', motivo: 'Quote parziali o storiche: scegli la ripartizione nei dettagli avanzati.' }
    const pagamenti = d.incassi.filter(i => i.acconto_id === acconto && ((centesimi(i.disponibile) ?? 0) >= risultato.lordo || f.quote.some(q => !q.revocata && !q.attribuzione_id && q.incasso_id === i.id && centesimi(q.importo) === risultato.lordo)))
    return { valori, incasso: pagamenti.length === 1 ? pagamenti[0].id : '', motivo: pagamenti.length === 1 ? 'Importi documentali e acconto coincidono; un solo pagamento esistente compatibile. Conferma separatamente la fonte contrattuale.' : 'Importi documentali precompilati; seleziona il pagamento effettivo o documentane uno distinto.' }
  } catch { return { valori: {}, incasso: '', motivo: 'Verifica le quote già attribuite e la ripartizione nei dettagli avanzati.' } }
}
