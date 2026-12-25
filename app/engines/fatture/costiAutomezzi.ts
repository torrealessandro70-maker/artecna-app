import { dataValida, testo } from '../contabilita-ditta/riepilogo'
import { riepilogaCostiFornitori, type CostoFornitori } from './note-credito'
import { VOCI_SPESE, type VoceSpesa } from './speseMezzi'

export const VOCI_MEZZI = VOCI_SPESE.filter(v => v.gruppo === 'Mezzi')
export type TipoMezzo = typeof VOCI_MEZZI[number]['id']
type PerTipo = Record<TipoMezzo, number>
type SpesaRiga = { fatturaId: string; voce: VoceSpesa; mezzo: string; descrizione?: string }

// Importi e subtotali sono sempre in centesimi, con segno.
export type DettaglioMezzo = {
  id: string; documentoId: string; data: string; numero: string; fornitore: string
  descrizione: string; tipo: TipoMezzo; importo: number; rettifica: boolean
}
export type CostoMezzo = {
  chiave: string; mezzo: string; totale: number; perTipo: PerTipo; dettagli: DettaglioMezzo[]
}
export type RiepilogoAutomezzi = { mezzi: CostoMezzo[]; totale: number; perTipo: PerTipo }

const subtotali = (): PerTipo => Object.fromEntries(VOCI_MEZZI.map(v => [v.id, 0])) as PerTipo

function identificaMezzo(valore: string) {
  const nome = valore.trim().replace(/\s+/g, ' ')
  const compatto = nome.toLocaleUpperCase('it-IT').replace(/[\s-]/g, '')
  // Solo per le targhe si ignorano anche i separatori interni.
  const targa = /^[A-Z]{2}(?:\d{3}[A-Z]{2}|\d{4,6}|[A-Z]\d{5})$/.test(compatto)
  return targa
    ? { chiave: compatto, mezzo: compatto }
    : { chiave: nome.toLocaleLowerCase('it-IT'), mezzo: nome || 'Mezzo da identificare' }
}

function somma(a: number, b: number) {
  const s = a + b
  if (!Number.isSafeInteger(s)) throw Error('Totale automezzi fuori intervallo.')
  return s
}

/** La RPC filtra le quote per data fattura e le sole rettifiche applicate per
 * data nota. Le classificazioni devono comprendere anche le origini fuori periodo.
 * Le testate forniscono esclusivamente etichette, mai importi da aggiungere. */
export function calcolaCostiAutomezzi(
  dati: CostoFornitori,
  perRiga: ReadonlyMap<string, SpesaRiga>,
  fatture: readonly unknown[] = [],
): RiepilogoAutomezzi {
  riepilogaCostiFornitori(dati) // Controlli condivisi su duplicati, importi e segni.
  const testate = new Map<string, { numero: string; fornitore: string }>()
  for (const f of fatture) {
    if (!f || typeof f !== 'object' || !('id' in f) || typeof f.id !== 'string') continue
    testate.set(f.id, {
      numero: 'numero_fattura' in f ? testo(f.numero_fattura).trim() : '',
      fornitore: 'fornitore' in f ? testo(f.fornitore).trim() : '',
    })
  }
  const gruppi = new Map<string, CostoMezzo>()
  const perTipo = subtotali()
  let totale = 0

  function aggiungi(riga: SpesaRiga, movimento: Omit<DettaglioMezzo, 'tipo' | 'numero' | 'fornitore'>) {
    if (riga.voce.gruppo !== 'Mezzi') return
    if (!movimento.documentoId || !dataValida(movimento.data)) throw Error('Documento automezzi senza riferimento o data valida.')
    const tipo = riga.voce.id
    const { chiave, mezzo } = identificaMezzo(riga.mezzo)
    const gruppo: CostoMezzo = gruppi.get(chiave) ?? { chiave, mezzo, totale: 0, perTipo: subtotali(), dettagli: [] }
    const testata = testate.get(movimento.documentoId)
    gruppo.dettagli.push({
      ...movimento, tipo, numero: testata?.numero || '',
      fornitore: testata?.fornitore || testate.get(riga.fatturaId)?.fornitore || '',
    })
    gruppo.perTipo[tipo] = somma(gruppo.perTipo[tipo], movimento.importo)
    gruppo.totale = somma(gruppo.totale, movimento.importo)
    gruppi.set(chiave, gruppo)
    perTipo[tipo] = somma(perTipo[tipo], movimento.importo)
    totale = somma(totale, movimento.importo)
  }

  const quotePerRiga = new Map<string, CostoFornitori['quote'][number]>()
  for (const q of dati.quote) {
    if (q.tipo !== 'spesa') continue
    const riga = perRiga.get(q.origine_riga_id)
    if (riga?.voce.gruppo !== 'Mezzi') continue
    if (!q.id || q.documento_id !== riga.fatturaId || q.categoria !== 'spesa_generale' || q.cantiere_id) {
      throw Error('Collegamento tra spesa automezzi e fattura incoerente.')
    }
    if (quotePerRiga.has(q.origine_riga_id)) throw Error('Più spese associate alla stessa riga automezzi.')
    quotePerRiga.set(q.origine_riga_id, q)
    aggiungi(riga, {
      id: 'spesa:' + q.id, documentoId: q.documento_id, data: q.data, rettifica: false,
      descrizione: q.descrizione || riga.descrizione || '', importo: Math.round(q.costo * 100),
    })
  }
  for (const r of dati.rettifiche) {
    if (!r.spesa_impresa_id) continue
    const riga = perRiga.get(r.origine_riga_id)
    if (riga?.voce.gruppo !== 'Mezzi') continue
    const quota = quotePerRiga.get(r.origine_riga_id)
    if (!r.id || r.origine_id !== riga.fatturaId || r.categoria !== 'spesa_generale' || r.cantiere_id
      || (quota && r.spesa_impresa_id !== quota.id)) throw Error('Rettifica automezzi non coerente con la spesa di origine.')
    const numero = testate.get(r.origine_id)?.numero
    aggiungi(riga, {
      id: 'rettifica:' + r.id, documentoId: r.nota_id, data: r.data_nota, rettifica: true,
      descrizione: [numero && 'Fattura ' + numero, quota?.descrizione || riga.descrizione].filter(Boolean).join(' · '),
      importo: Math.round(r.importo_costo * 100),
    })
  }

  const mezzi = [...gruppi.values()].sort((a, b) =>
    Number(!a.chiave) - Number(!b.chiave) || a.mezzo.localeCompare(b.mezzo, 'it-IT', { numeric: true }))
  for (const gruppo of mezzi) gruppo.dettagli.sort((a, b) => b.data.localeCompare(a.data) || a.id.localeCompare(b.id))
  return { mezzi, totale, perTipo }
}
