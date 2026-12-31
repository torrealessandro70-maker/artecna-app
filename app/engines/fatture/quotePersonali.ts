import type { ClientNoteCredito, CostoFornitori } from './note-credito'

export type QuotaPersonale = {
  riga_id: string
  quota: number // Percentuale a carico dell’impresa.
  tipo: 'personale' | 'promiscuo' | 'da_verificare'
}
export type IndiceQuote = ReadonlyMap<string, number>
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

export function indiceQuote(righe: readonly QuotaPersonale[]): IndiceQuote {
  return new Map(righe.map(r => [r.riga_id, r.quota]))
}

// Gli archivi storici senza collegamento UUID rimangono invariati.
function quotaPerId(indice: IndiceQuote, id: unknown) {
  return typeof id === 'string' && uuid.test(id) ? indice.get(id.toLowerCase()) : undefined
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

export function costiAziendali<T>(righe: T[], indice: IndiceQuote, chiave: keyof T, importo: keyof T): T[] {
  if (!indice.size) return righe
  const costi: T[] = []
  for (const r of righe) {
    const quota = quotaPerId(indice, r[chiave])
    if (quota === undefined) costi.push(r)
    else if (quota > 0) costi.push({ ...r, quotaUsoImpresa: quota, [importo]: importoAziendale(r[importo], quota) })
  }
  return costi
}

export type CostiAziendaliFornitori = CostoFornitori & { usoAziendale?: boolean }
export function costiFornitoriAziendali(dati: CostoFornitori, indice: IndiceQuote): CostiAziendaliFornitori {
  // La data della nota può ricadere in un periodo diverso dalla fattura.
  return {
    ...dati,
    usoAziendale: dati.quote.some(q => quotaPerId(indice, q.origine_riga_id) !== undefined) ||
      dati.rettifiche.some(r => quotaPerId(indice, r.origine_riga_id) !== undefined),
    quote: costiAziendali(dati.quote, indice, 'origine_riga_id', 'costo'),
    rettifiche: costiAziendali(dati.rettifiche, indice, 'origine_riga_id', 'importo_costo')
      .filter(r => r.importo_costo !== 0),
  }
}
