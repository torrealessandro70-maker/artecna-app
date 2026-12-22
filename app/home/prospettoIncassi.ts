import { coperturaFinanziaria } from '../engines/contabilita-ditta/quadratura'
import { centesimi, dataValida, testo, type Lettura, type Periodo } from '../engines/contabilita-ditta/riepilogo'
import type { RiepilogoIncassi } from '../engines/contabilita-ditta/incassiFatturazione'

// Le quote attive collegano denaro e documenti anche prima del riscontro SdI.
// La classificazione fiscale originale rimane invariata.
export function finanziario(d: RiepilogoIncassi | null) {
  if (!d) return null
  try {
    const { attribuito } = coperturaFinanziaria(d)
    const righe = d.righe.map(r => {
      const attive = r.quote.filter(q => !q.revocata)
      const clienti = new Set(attive.map(q => q.cliente?.trim()).filter(Boolean))
      const collegato = attive.reduce((n,q) => n + centesimi(q.importo)!, 0)
      const residuo = r.totale - collegato - r.senzaFattura
      if (residuo < 0 || collegato < r.fatturato) throw Error()
      return { ...r, collegato, residuo, cliente: clienti.size === 1 ? ([...clienti][0] ?? r.cliente) : r.cliente,
        numeri: [...new Set(attive.map(q => q.numero).filter(Boolean))].join(', ') }
    })
    return { ...d, righe, collegato: attribuito, residuo: d.totale - attribuito - d.senzaFattura,
      verifica: attribuito - d.fatturato }
  } catch { return null }
}

export function contanti(f: Lettura, periodo: Periodo, dati: RiepilogoIncassi | null) {
  if (!dati || f.stato !== 'pronta' || f.limite) return null
  const collegati = new Set(dati.righe.map(r => r.acconto_id))
  return f.righe.flatMap(r => {
    const id = testo(r.id), data = r.data_incasso, importo = centesimi(r.importo)
    if (!id || collegati.has(id) || testo(r.metodo).trim().toLowerCase() !== 'contanti' ||
      !dataValida(data) || data < periodo.da || data > periodo.a || !importo || importo < 0) return []
    return [{ id, data, importo, cantiere: testo(r.cantiere_id), descrizione: testo(r.descrizione) }]
  })
}
