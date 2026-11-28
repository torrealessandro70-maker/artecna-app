import { anteprimaIvaXml, type DocumentoIntegrato, type OperazionePreparata } from './bluenextIntegrato'
import { ripartisci, type FatturaRiconciliazione } from '../contabilita-ditta/riconciliazioneUnificata'
import { centesimi, dataValida } from '../contabilita-ditta/riepilogo'
import { uuid } from '../contabilita-ditta/attribuzioni'

export type StoricoCandidato = { id: string; importo: number; data: string; descrizione: string }
export type DocumentoPagamento = { importo: string; data: string; metodo: string; riferimento: string; fonte: string; fonteBase: string; verificato: boolean }
/** A cash movement is proposed only after explicit verification of an actual payment. SdI and invoice totals are insufficient. */
export function preparaStorico(d: DocumentoIntegrato, fattura: string, candidato: StoricoCandidato, candidati: readonly StoricoCandidato[], pagamento: DocumentoPagamento, richiesta: string): OperazionePreparata {
  if (!uuid(fattura) || !uuid(richiesta) || candidati.length !== 1 || candidati[0].id !== candidato.id || !uuid(candidato.id)) throw Error('Abbinamento storico non univoco: usare la gestione avanzata.')
  const documento = anteprimaIvaXml(d)
  if (!documento.valida || !documento.gruppi?.length || d.documento.tipo === 'TD04') throw Error('Fonte fiscale non valida per la proposta storica.')
  const f = { documento, quote: [] } as unknown as FatturaRiconciliazione
  const quote = Object.fromEntries(documento.gruppi.map(g => [g.indice, String(g.imponibile)]))
  const calcolo = ripartisci(f, quote)
  if (calcolo.netto !== centesimi(candidato.importo) || centesimi(pagamento.importo.replace(',', '.')) !== calcolo.lordo || !pagamento.verificato
    || !dataValida(pagamento.data) || !['bonifico','contanti','altro'].includes(pagamento.metodo)
    || pagamento.fonte.trim().length < 8 || pagamento.fonte.trim().length > 200 || pagamento.fonteBase.trim().length < 8 || pagamento.fonteBase.trim().length > 500
    || !pagamento.riferimento.trim() || pagamento.riferimento.trim().length > 200) throw Error('Occorrono importo lordo, data effettiva, riferimento e fonti documentali verificati. Nessun incasso viene dedotto dalla fattura.')
  return { rpc: 'riconcilia_acconto_fattura', args: { p_richiesta: richiesta, p_fattura: fattura, p_acconto: candidato.id, p_incasso: null,
    p_nuovo: { importo: pagamento.importo.replace(',', '.'), data: pagamento.data, metodo: pagamento.metodo, riferimento: pagamento.riferimento.trim(), fonte: pagamento.fonte.trim(), verificato: true, distinto: false },
    p_allocazioni: calcolo.allocazioni, p_impronta: d.xml_sha, p_fonte_base: pagamento.fonteBase.trim(), p_conferma_fiscale: false } }
}
