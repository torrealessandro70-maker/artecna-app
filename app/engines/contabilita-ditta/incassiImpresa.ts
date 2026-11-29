import type { ClientRiconciliazione } from './riconciliazioneUnificata'
import { centesimi, dataValida } from './riepilogo'

export type StatoIncasso = 'interamente_incassata' | 'parzialmente_incassata' | 'non_incassata' | 'da_verificare'
export type IdentitaCliente = { identificativo: string; fonte: string; verificato?: boolean; documentato?: boolean }
export type PagamentoImpresa = { id: string; importo: number; data: string; metodo: string; riferimento: string; fonte: string; cliente_identita: string; cliente_fonte: string; cliente_verificato: boolean; disponibile: number; direzione: 'incasso' | 'rimborso'; cantiere_id: string | null; acconto_id: string | null }
export type FatturaImpresa = { id: string; numero: string; data: string | null; cliente: string; cantiere_id: string | null; totale: number | null; cliente_documentato: IdentitaCliente | null; storico_dichiarato: number | null; dichiarazione: { stato: StatoIncasso; documentata: boolean; importo_dichiarato?: string | number; importo_cumulativo?: string | number; data_effettiva?: string | null } | null; quote: { id: string; incasso_id: string; importo: number; revocata: boolean; direzione: string }[]; iva_documentale: { valida: boolean; motivo?: string; imponibile?: number; iva_importo?: number }; sdi: Record<string, unknown> }
export type SnapshotImpresa = { versione: 1; autore: string; impresa: string; da: string; a: string; impronta: string; fatture: FatturaImpresa[]; pagamenti: PagamentoImpresa[] }
export type OperazioneIncasso = { fattura: string; stato: StatoIncasso; documentata: boolean; quota: string; quota_id: string; pagamento?: string; verifica_identita_storica?: boolean; cliente: IdentitaCliente; fonte_dichiarazione?: string; data_effettiva?: string; nuovo?: { id: string; importo: string; data: string; metodo: string; riferimento: string; fonte: string; verificato?: boolean } }
export type ImpresaContabile = { id: string; denominazione: string }
const id = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v)
export const statiIncasso: readonly [StatoIncasso, string][] = [['da_verificare', 'Da verificare'], ['interamente_incassata', 'Interamente incassata'], ['parzialmente_incassata', 'Parzialmente incassata'], ['non_incassata', 'Non ancora incassata']]
export const identitaClienteCanonica = (s: string) => s.trim().toUpperCase().replace(/^(CF|PIVA|P\.IVA):/, '').replace(/^IT(?=\d{11}$)/, '')
export function nettoQuote(f: Pick<FatturaImpresa, 'quote'>) { return f.quote.filter(q => !q.revocata).reduce((s, q) => s + (centesimi(q.importo) ?? NaN), 0) }
export function residuoImpresa(f: FatturaImpresa) { const n = centesimi(f.totale); return n === null ? null : Math.abs(n) - nettoQuote(f) }
export function validaSnapshotImpresa(v: unknown, impresa: string, da: string, a: string): SnapshotImpresa {
  const s = v as SnapshotImpresa
  if (!s || s.versione !== 1 || s.impresa !== impresa || !id(s.autore) || s.da !== da || s.a !== a || !/^[a-f0-9]{64}$/.test(s.impronta) || !Array.isArray(s.fatture) || !Array.isArray(s.pagamenti)) throw Error('Lettura d’impresa incompleta: rileggere, nessuno zero sostitutivo.')
  const fs = new Set<string>(), ps = new Set<string>(), qs = new Set<string>()
  for (const f of s.fatture) {
    if (!id(f.id) || fs.has(f.id) || f.data !== null && (!dataValida(f.data) || f.data < da || f.data > a) || f.totale !== null && centesimi(f.totale) === null || !Array.isArray(f.quote) || f.cantiere_id !== null && !id(f.cantiere_id)) throw Error('Documento non verificabile.')
    fs.add(f.id)
    for (const q of f.quote) { if (!id(q.id) || !id(q.incasso_id) || qs.has(q.id) || (centesimi(q.importo) ?? 0) <= 0 || typeof q.revocata !== 'boolean' || !['incasso','rimborso'].includes(q.direzione) || f.totale !== null && q.direzione !== (f.totale < 0 ? 'rimborso' : 'incasso')) throw Error('Quota non verificabile.'); qs.add(q.id) }
    if (residuoImpresa(f) !== null && residuoImpresa(f)! < 0) throw Error('Quote superiori al documento.')
  }
  for (const p of s.pagamenti) { if (!id(p.id) || ps.has(p.id) || !dataValida(p.data) || (centesimi(p.importo) ?? 0) <= 0 || (centesimi(p.disponibile) ?? -1) < 0 || p.disponibile > p.importo || !['incasso', 'rimborso'].includes(p.direzione)) throw Error('Pagamento non verificabile.'); ps.add(p.id) }
  return s
}
export async function impreseContabili(client: ClientRiconciliazione): Promise<ImpresaContabile[]> {
  const r = await client.rpc('leggi_imprese_contabili', {})
  if (r.error || !Array.isArray(r.data) || r.data.some((i: ImpresaContabile) => !id(i.id) || !i.denominazione)) throw Error('Contabilità d’impresa non disponibile o non autorizzata. Richiede la migrazione locale separata.')
  return r.data as ImpresaContabile[]
}
export async function leggiIncassiImpresa(client: ClientRiconciliazione, impresa: string, da: string, a: string) {
  const r = await client.rpc('leggi_incassi_impresa', { p_impresa: impresa, p_da: da, p_a: a })
  if (r.error) throw Error('Impossibile rileggere incassi e fatture d’impresa.')
  return validaSnapshotImpresa(r.data, impresa, da, a)
}
export function problemiOperazione(op: OperazioneIncasso, f: FatturaImpresa, pagamenti: readonly PagamentoImpresa[]) {
  if (op.stato === 'non_incassata' || op.stato === 'da_verificare') return []
  const errori: string[] = [], quota = centesimi(op.quota), residuo = residuoImpresa(f)
  if (quota === null || quota <= 0 || residuo === null || quota > residuo || op.stato === 'interamente_incassata' && quota !== residuo) errori.push('Inserisci una quota entro il residuo effettivo; per il saldo usa tutto il residuo.')
  if (!op.documentata) return errori
  if (!dataValida(f.data) || typeof f.numero !== 'string' || !f.numero.trim()) errori.push('Verifica e completa numero e data nel Registro fatture prima di attribuire il pagamento.')
  if (!op.cliente.verificato || !/^[A-Z0-9][A-Z0-9:._/-]{2,199}$/i.test(op.cliente.identificativo.trim()) || op.cliente.fonte.trim().length < 8) errori.push('Verifica l’identificativo cliente sul documento originale e indica la fonte.')
  if (op.pagamento) {
    const p = pagamenti.find(p => p.id === op.pagamento)
    if (!p || (p.cliente_verificato ? p.cliente_identita !== identitaClienteCanonica(op.cliente.identificativo) : !op.verifica_identita_storica) || p.direzione !== ((f.totale ?? 0) < 0 ? 'rimborso' : 'incasso') || quota === null || quota > (centesimi(p.disponibile) ?? -1)) errori.push('Pagamento esistente non compatibile o disponibilità insufficiente.')
  } else {
    const p = op.nuovo
    if (!p?.verificato || !dataValida(p.data) || (centesimi(p.importo) ?? 0) <= 0 || (centesimi(p.importo) ?? 0) < (quota ?? Infinity) || !p.riferimento.trim() || p.fonte.trim().length < 8 || !['bonifico', 'contanti', 'altro'].includes(p.metodo)) errori.push('Indica data, importo, modalità, riferimento ed evidenza del pagamento effettivo.')
    const giaPresenti = p ? pagamenti.filter(i => i.direzione === ((f.totale ?? 0) < 0 ? 'rimborso' : 'incasso') && i.metodo === p.metodo && i.riferimento.trim().toLowerCase() === p.riferimento.trim().toLowerCase()) : []
    if (giaPresenti.length > 1 || giaPresenti.some(i => !i.cliente_verificato)) errori.push('Questo riferimento è già nel registro storico: seleziona il pagamento esistente e verificane l’identità, senza registrarlo di nuovo.')
    if (p && giaPresenti.some(i => i.cliente_verificato && (i.cliente_identita !== identitaClienteCanonica(op.cliente.identificativo) || centesimi(i.importo) !== centesimi(p.importo) || i.data !== p.data))) errori.push('Il riferimento esiste con dati diversi: verifica il movimento originale e seleziona il pagamento corretto.')
  }
  return errori
}
export function pianoPagamentiImpresa(ops: OperazioneIncasso[], pagamenti: PagamentoImpresa[], fatture: Pick<FatturaImpresa, 'id' | 'totale'>[]) {
  const gruppi = new Map<string, { riferimento: string; importo: number; quote: number; fatture: string[]; esistente: boolean; identita: string }>(), problemi: string[] = []
  for (const op of ops) {
    if (!op.documentata || !['interamente_incassata', 'parzialmente_incassata'].includes(op.stato)) continue
    const quota = centesimi(op.quota), nuovo = op.pagamento ? undefined : op.nuovo, esistente = pagamenti.find(p => p.id === op.pagamento), direzione = (fatture.find(f => f.id === op.fattura)?.totale ?? 0) < 0 ? 'rimborso' : 'incasso'
    if (quota === null || op.pagamento && !esistente || !op.pagamento && !nuovo) continue
    const riferimento = esistente?.riferimento ?? nuovo!.riferimento
    const riconosciuto = esistente ?? pagamenti.find(p => p.direzione === direzione && p.metodo === nuovo?.metodo && p.riferimento.trim().toLowerCase() === riferimento.trim().toLowerCase())
    const chiave = riconosciuto?.id ?? `${direzione}:${nuovo?.metodo}:${riferimento.trim().toLowerCase()}`
    const importo = centesimi(riconosciuto?.disponibile ?? nuovo?.importo), identita = `${identitaClienteCanonica(op.cliente.identificativo)}:${nuovo?.data ?? riconosciuto?.data}:${centesimi(nuovo?.importo) ?? centesimi(riconosciuto?.importo)}`
    if (importo === null) continue
    const g = gruppi.get(chiave)
    if (g) { if (g.identita !== identita) problemi.push('Lo stesso riferimento ha cliente, data o importo diversi: verifica il documento del pagamento.');g.quote += quota;g.fatture.push(op.fattura) }
    else gruppi.set(chiave, { riferimento, importo, quote: quota, fatture: [op.fattura], esistente: !!riconosciuto, identita })
  }
  for (const g of gruppi.values()) if (!Number.isSafeInteger(g.quote) || g.quote > g.importo) problemi.push('Le quote complessive del lotto superano la disponibilità del pagamento: riduci o ripartisci gli importi.')
  return { gruppi: [...gruppi.values()], problemi }
}
/** Restored drafts keep choices and source documents, never confirmations. */
export function senzaAttestazioni<T>(value: T): T {
  if (Array.isArray(value)) return value.map(senzaAttestazioni) as T
  if (!value || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).filter(([k]) => !['verifica_identita_storica', 'verificato', 'documentata', 'attestazione', 'p_attestazione', 'p_conferma_fiscale', 'baseverificata', 'fiscale', 'confermato'].includes(k.toLowerCase())).map(([k, v]) => [k, senzaAttestazioni(v)])) as T
}
