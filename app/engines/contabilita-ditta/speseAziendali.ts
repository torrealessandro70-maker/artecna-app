import { dataValida, testo, type Periodo } from './riepilogo'

export const CATEGORIE_SPESE = ['INPS titolare', 'INPS dipendenti', 'INAIL', 'Cassa Edile', 'Altri contributi del personale', 'Commercialista', 'Consulente del lavoro', 'IVA', 'IRPEF', 'Ritenute', 'F24', 'Imposte e tributi', 'Automezzi e carburante', 'Assicurazioni', 'Attrezzature', 'Manutenzioni', 'Sicurezza e formazione', 'Utenze', 'Software e abbonamenti', 'Commissioni bancarie', 'Altre spese'] as const
export const STATI_SPESA = ['Da verificare', 'Non pagata', 'Parzialmente pagata', 'Interamente pagata'] as const
export type CategoriaSpesa = { id: string; nome: string; archiviata: boolean; revisione: number; personalizzata: boolean }
export type SpesaAziendale = {
  id: string; categoria: string; descrizione: string; beneficiario: string; importo: number; dal: string; al: string
  stato: typeof STATI_SPESA[number]; pagato: number | null; scadenza: string | null; dataPagamento: string | null
  cantiere: string | null; trattamento: 'da_classificare' | 'costo_gestionale' | 'tributo'; metodo: string; riferimento: string; note: string
  fonte: 'autonoma' | 'fattura_fornitore' | 'pagamento_operaio' | 'scadenza' | 'spesa'; fonteId: string | null
  revisione: number; archiviata: boolean
  documenti: string[]
}
export type ArchivioSpese = { impresa: string; categorie: CategoriaSpesa[]; spese: SpesaAziendale[]; storico: Record<string, unknown>[] }
export const uuidSpesa = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
export function nuovaSpesa(id: string, oggi: string): SpesaAziendale {
  return { id, categoria: 'Altre spese', descrizione: '', beneficiario: '', importo: 0, dal: oggi, al: oggi, stato: 'Da verificare', pagato: null, scadenza: null, dataPagamento: null, cantiere: null, trattamento: 'da_classificare', metodo: '', riferimento: '', note: '', fonte: 'autonoma', fonteId: null, revisione: 0, archiviata: false, documenti: [] }
}
export function importoSpesa(s: string): number {
  if (!/^\d{1,12}([,.]\d{1,2})?$/.test(s)) throw Error('Inserisci euro non negativi, senza separatori delle migliaia e con massimo due decimali.')
  const [a, b = ''] = s.replace(',', '.').split('.'), n = Number(a) * 100 + Number(b.padEnd(2, '0'))
  if (!Number.isSafeInteger(n) || n > 99999999999999) throw Error('Importo oltre il limite consentito.')
  return n
}
export function validaSpesa(s: SpesaAziendale): SpesaAziendale {
  if (!uuidSpesa(s.id) || !s.categoria.trim() || s.categoria.length > 100 || !s.descrizione.trim() || s.descrizione.length > 500 || s.beneficiario.length > 200 || s.note.length > 2000 || s.metodo.length > 80 || s.riferimento.length > 300) throw Error('Completa categoria e descrizione; verifica la lunghezza dei dettagli.')
  if (!Number.isSafeInteger(s.importo) || s.importo <= 0 || s.importo > 99999999999999 || !Number.isSafeInteger(s.revisione) || s.revisione < 0) throw Error('Importo o revisione non validi.')
  if (!dataValida(s.dal) || !dataValida(s.al) || s.dal > s.al || (s.scadenza !== null && !dataValida(s.scadenza)) || (s.dataPagamento !== null && !dataValida(s.dataPagamento))) throw Error('Verifica le date: nessuna data finanziaria viene ricostruita.')
  if (!STATI_SPESA.includes(s.stato) || !['da_classificare', 'costo_gestionale', 'tributo'].includes(s.trattamento)) throw Error('Stato o trattamento non valido.')
  if (s.pagato !== null && (!Number.isSafeInteger(s.pagato) || s.pagato < 0 || s.pagato > s.importo)) throw Error('Il pagato deve essere compreso tra zero e importo della spesa.')
  if ((s.stato === 'Da verificare' && s.pagato !== null) || (s.stato === 'Non pagata' && s.pagato !== 0) || (s.stato === 'Interamente pagata' && s.pagato !== s.importo) || (s.stato === 'Parzialmente pagata' && (s.pagato === null || s.pagato <= 0 || s.pagato >= s.importo)) || (s.dataPagamento !== null && !(s.pagato !== null && s.pagato > 0))) throw Error('Stato, pagato e data pagamento non coerenti.')
  if (s.cantiere !== null && !uuidSpesa(s.cantiere)) throw Error('Cantiere non valido.')
  if (!Array.isArray(s.documenti) || s.documenti.length > 10 || s.documenti.some(id => !uuidSpesa(id)) || new Set(s.documenti).size !== s.documenti.length) throw Error('Allegati non validi o duplicati.')
  if (!['autonoma', 'fattura_fornitore', 'pagamento_operaio', 'scadenza', 'spesa'].includes(s.fonte) || (s.fonte === 'autonoma' ? s.fonteId !== null : !uuidSpesa(s.fonteId))) throw Error('Seleziona un collegamento verificabile alla fonte originale.')
  return s
}
export function quadroSpese(spese: readonly SpesaAziendale[], p: Periodo) {
  const righe = spese.filter(s => !s.archiviata && s.dal <= p.a && s.al >= p.da), autonome = righe.filter(s => s.fonte === 'autonoma' && s.dal >= p.da && s.al <= p.a)
  const noto = autonome.filter(s => s.pagato !== null)
  const somma = (righe: readonly SpesaAziendale[], valore: (s: SpesaAziendale) => number) => { const n = righe.reduce((n, s) => n + BigInt(valore(s)), BigInt(0)); return n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : null }
  return { righe, impegni: somma(autonome, s => s.importo), pagato: somma(noto, s => s.pagato!), residuo: somma(noto, s => s.importo - s.pagato!), daVerificare: autonome.filter(s => s.pagato === null).length, senzaData: somma(autonome.filter(s => s.pagato && !s.dataPagamento), s => s.pagato!), collegamenti: righe.filter(s => s.fonte !== 'autonoma').length }
}
export function raggruppaControlli(avvisi: readonly string[]) {
  const gruppi = new Map<string, string[]>()
  for (const v of avvisi) { const tipo = v.startsWith('timbrature/') ? 'Presenze legacy non quantificate' : v.startsWith('fattura fornitori/') ? 'Posizioni fornitori da completare' : v.startsWith('spese_impresa/') ? 'Classificazioni acquisti' : /importo non determinabile/.test(v) ? 'Importi non determinabili' : 'Disponibilità e integrità delle fonti'; gruppi.set(tipo, [...(gruppi.get(tipo) || []), v]) }
  return [...gruppi].map(([tipo, dettagli]) => ({ tipo, dettagli, numero: dettagli.length }))
}
export function chiaveFonteSpesa(s: SpesaAziendale) { return s.fonte === 'autonoma' ? null : `${s.fonte}:${testo(s.fonteId)}` }
