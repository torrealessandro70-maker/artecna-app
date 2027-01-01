import type { ClientNoteCredito, CostoFornitori } from './note-credito'

export type QuotaPersonale = {
  riga_id: string
  quota: number // Percentuale a carico dell’impresa.
  tipo: 'personale' | 'promiscuo' | 'da_verificare'
}
type ScontoMateriale = {
  materiale_id: string; riga_id: string; fattura_id: string
  originale: number; corretto: number; unitario: number
}
export type IndiceQuote = ReadonlyMap<string, number> & {
  readonly sconti?: ReadonlyMap<string, ScontoMateriale>
}
export const ERRORE_QUOTE = 'Quote di uso aziendale non verificate. Costi e utile gestionale non disponibili.'
export const EVENTO_QUOTE = 'artecna:quote-personali'
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export async function leggiQuotePersonali(client: ClientNoteCredito): Promise<QuotaPersonale[]> {
  const { data, error } = await client.rpc('quote_spese_personali', {})
  if (error || !Array.isArray(data)) throw Error(ERRORE_QUOTE)
  const viste = new Set<string>()
  return data.map(r => {
    if (!r || typeof r.riga_id !== 'string' || !uuid.test(r.riga_id) || viste.has(r.riga_id.toLowerCase()) ||
        !Number.isFinite(r.quota) || !['personale', 'promiscuo', 'da_verificare'].includes(r.tipo) ||
        (r.tipo === 'promiscuo' ? r.quota <= 0 || r.quota >= 100 || Math.round(r.quota * 100) / 100 !== r.quota : r.quota !== 0)) {
      throw Error(ERRORE_QUOTE)
    }
    const riga_id = r.riga_id.toLowerCase()
    viste.add(riga_id)
    return { riga_id, quota: r.quota, tipo: r.tipo }
  })
}

function identificativo(v: unknown) {
  return typeof v === 'string' && uuid.test(v) ? v.toLowerCase() : undefined
}

function positivo(v: unknown, scala: number): v is number {
  if (typeof v !== 'number' || v <= 0) return false
  const n = Math.round(v * scala)
  return Number.isSafeInteger(n) && n / scala === v
}

// Solo sconti XML verificati dal server su una riga interamente assegnata.
// Il prezzo unitario può avere otto decimali. I totali sono già arrotondati.
export async function leggiScontiMateriali(client: ClientNoteCredito) {
  const { data, error } = await client.rpc('leggi_sconti_materiali', {})
  if (error || !Array.isArray(data)) throw Error(ERRORE_QUOTE)
  const materiali = new Set<string>()
  const sconti = new Map<string, ScontoMateriale>()
  for (const r of data) {
    const riga_id = identificativo(r?.riga_id)
    const materiale_id = identificativo(r?.materiale_id)
    const fattura_id = identificativo(r?.fattura_id)
    if (!riga_id || !materiale_id || !fattura_id || Array.isArray(r) || Object.keys(r).length !== 6 ||
        sconti.has(riga_id) || materiali.has(materiale_id) || !positivo(r.originale, 100) ||
        !positivo(r.corretto, 100) || r.corretto >= r.originale || !positivo(r.unitario, 100000000)) {
      throw Error(ERRORE_QUOTE)
    }
    materiali.add(materiale_id)
    sconti.set(riga_id, { riga_id, materiale_id, fattura_id, originale: r.originale, corretto: r.corretto, unitario: r.unitario })
  }
  return sconti
}

export function indiceQuote(righe: readonly QuotaPersonale[], sconti?: IndiceQuote['sconti']): IndiceQuote {
  const indice = new Map(righe.map(r => [r.riga_id, r.quota]))
  return sconti?.size ? Object.assign(indice, { sconti }) : indice
}

export function stessoIndice(a: IndiceQuote, b: IndiceQuote) {
  if (a.size !== b.size || a.sconti?.size !== b.sconti?.size) return false
  for (const [id, quota] of a) if (b.get(id) !== quota) return false
  if (a.sconti !== b.sconti && a.sconti) {
    for (const [id, s] of a.sconti) {
      const altro = b.sconti?.get(id)
      if (!altro || altro.materiale_id !== s.materiale_id || altro.fattura_id !== s.fattura_id ||
          altro.originale !== s.originale || altro.corretto !== s.corretto || altro.unitario !== s.unitario) return false
    }
  }
  return true
}

// Gli archivi storici senza collegamento UUID rimangono invariati.
function quotaPerId(indice: IndiceQuote, id: unknown) {
  const riga = identificativo(id)
  return riga ? indice.get(riga) : undefined
}

export function soloAziendali<T>(righe: T[], indice: IndiceQuote, chiave: keyof T): T[] {
  return righe.filter(r => quotaPerId(indice, r[chiave]) === undefined)
}

// Arrotondamento commerciale al centesimo sulla singola quota, anche per gli storni.
function importoAziendale(valore: unknown, quota: number) {
  if (typeof valore !== 'number' && (typeof valore !== 'string' || !valore.trim())) throw Error(ERRORE_QUOTE)
  const importo = Number(valore)
  const centesimi = Math.round(Math.abs(importo) * 100)
  if (!Number.isSafeInteger(centesimi)) throw Error(ERRORE_QUOTE)
  const parte = (BigInt(centesimi) * BigInt(Math.round(quota * 100)) + BigInt(5000)) / BigInt(10000)
  return Math.sign(importo) * Number(parte) / 100
}

function scontoApplicabile(indice: IndiceQuote, riga: unknown, materiale: unknown, totale: unknown) {
  const id = identificativo(riga)
  const s = id && indice.sconti?.get(id)
  if (!s || s.materiale_id !== identificativo(materiale)) return
  // Un importo già scontato, modificato o non verificabile non si ricalcola.
  if (typeof totale !== 'number' && (typeof totale !== 'string' || !/^\d+(?:\.\d+)?$/.test(totale))) return
  return Number(totale) === s.originale ? s : undefined
}

export function costiAziendali<T>(righe: T[], indice: IndiceQuote, chiave: keyof T, importo: keyof T): T[] {
  const materiali = indice.sconti?.size && chiave === 'fattura_riga_id' && importo === 'totale'
  if (!indice.size && !materiali) return righe
  const costi: T[] = []
  for (let r of righe) {
    if (materiali && r && typeof r === 'object' && 'id' in r) {
      const s = scontoApplicabile(indice, r[chiave], r.id, r[importo])
      if (s && (!('fattura_id' in r) || identificativo(r.fattura_id) === s.fattura_id))
        r = { ...r, prezzo_unitario: s.unitario, [importo]: s.corretto }
    }
    const quota = quotaPerId(indice, r[chiave])
    if (quota === undefined) costi.push(r)
    else if (quota > 0) costi.push({ ...r, quotaUsoImpresa: quota, [importo]: importoAziendale(r[importo], quota) })
  }
  return costi
}

export type CostiAziendaliFornitori = CostoFornitori & { usoAziendale?: boolean }
export function costiFornitoriAziendali(dati: CostoFornitori, indice: IndiceQuote): CostiAziendaliFornitori {
  const quote = indice.sconti?.size ? dati.quote.map(q => {
    if (q.tipo !== 'cantiere') return q
    const s = scontoApplicabile(indice, q.origine_riga_id, q.id, q.costo)
    if (!s || identificativo(q.documento_id) !== s.fattura_id) return q
    const quota = quotaPerId(indice, q.origine_riga_id)
    return { ...q, costo: s.corretto, netto: quota === undefined ? s.corretto : importoAziendale(s.corretto, quota) }
  }) : dati.quote
  // La data della nota può ricadere in un periodo diverso dalla fattura.
  return {
    ...dati,
    usoAziendale: dati.quote.some(q => quotaPerId(indice, q.origine_riga_id) !== undefined) ||
      dati.rettifiche.some(r => quotaPerId(indice, r.origine_riga_id) !== undefined),
    quote: costiAziendali(quote, indice, 'origine_riga_id', 'costo'),
    rettifiche: costiAziendali(dati.rettifiche, indice, 'origine_riga_id', 'importo_costo')
      .filter(r => r.importo_costo !== 0),
  }
}
