import { leggiIncassiImpresa } from './incassiImpresa'
import { centesimi, dataValida, testo } from './riepilogo'
import type { SupabaseClient } from '@supabase/supabase-js'
import { FONTI, type Fonti, type Fonte, type Lettura, type Riga } from './riepilogo'

export type ClientLettura = Pick<SupabaseClient, 'from'> & Partial<Pick<SupabaseClient, 'rpc'>>
type Profilo = 'completo' | 'home'
const colonneHome: Partial<Record<Fonte, string>> = {
  fatture_fornitori: 'id,fornitore,numero_fattura,data_fattura,tipo_documento,importo_totale,estratto_iva',
  pagamenti_fornitori: 'id,fattura_id,fornitore_nome,descrizione,importo_totale,importo_pagato,data_documento,data_scadenza,annullato_at,dichiarazione_titolare,revisione_debito',
}
// Stesse tabelle dei loader desktop, stessa sessione autorizzata; nessun bypass,
// fallback anonimo, RPC di scrittura o accesso ai materiali derivati.
export async function leggiFonte(client: ClientLettura, fonte: Fonte, profilo: Profilo = 'completo'): Promise<Lettura> {
  const origine = profilo === 'home' && fonte === 'fatture_fornitori' ? 'artecna_fornitori_sintesi_v1' : fonte
  const colonne = profilo === 'home' ? colonneHome[fonte] ?? '*' : '*'
  const righe: Riga[] = [], ids = new Set<string>()
  let attese: number | null = null
  try {
    for (let offset = 0; ; offset += 500) {
      const { data, count, error } = await client.from(origine).select(colonne, { count: 'exact' }).order('id', { ascending: true }).range(offset, offset + 499)
      if (error || !Array.isArray(data)) return { stato: righe.length ? 'parziale' : 'errore', righe, limite: 'Lettura non disponibile o non autorizzata. Nessun aggiramento dei permessi.' }
      if (!Number.isSafeInteger(count) || count === null || count < 0 || (attese !== null && attese !== count)) return { stato: 'parziale', righe, limite: 'Completezza della lettura non certificata o archivio cambiato: aggiorna le letture.' }
      attese = count
      for (const r of data as unknown as Riga[]) {
        const id = typeof r.id === 'string' && r.id.trim() ? r.id : typeof r.id === 'number' && Number.isSafeInteger(r.id) ? String(r.id) : ''
        if (!id || ids.has(id)) return { stato: 'parziale', righe, limite: 'Identità mancanti/ripetute durante la paginazione: rileggere la fonte.' }
        ids.add(id); righe.push(r)
      }
      if (data.length < 500) return righe.length === attese ? { stato: 'pronta', righe } : { stato: 'parziale', righe, limite: 'Numero di record diverso dal conteggio atteso.' }
    }
  } catch { return { stato: righe.length ? 'parziale' : 'errore', righe, limite: 'Errore di caricamento: nessuno zero sostitutivo.' } }
}
export async function leggiFontiDitta(client: ClientLettura, profilo: Profilo = 'completo'): Promise<Fonti> {
  const pairs = await Promise.all(FONTI.map(async fonte => [fonte, await leggiFonte(client, fonte, profilo)] as const))
  const result = Object.fromEntries(pairs) as Fonti
  if (client.rpc && result.fatture_emesse.stato === 'pronta') {
    try {
      const r = await client.rpc('leggi_fonti_fiscali_impresa', {})
      const data = r.data as { completa?: boolean; righe?: Record<string, unknown>[] } | null
      if (!r.error && data?.completa === true && Array.isArray(data.righe)) {
        const map = new Map(data.righe.map(row => [row.id, row]))
        result.fatture_emesse = { ...result.fatture_emesse, righe: result.fatture_emesse.righe.map(row => ({ ...row, fonte_fiscale_impresa: map.get(row.id) ?? { valida: false, motivo: 'Fonte fiscale non compresa nella lettura autorizzata' } })) }
      }
    } catch { /* The existing document readers remain available; no private source is invented. */ }
  }
  // Invoice coverage includes allocations irrespective of the payment's date.
  // Reuse the authorized reader; never infer absence from a period-filtered cash list.
  if (client.rpc && result.fatture_emesse.stato === 'pronta') {
    const rows = result.fatture_emesse.righe
    const groups = [...new Set(rows.map(r => testo(r.contabilita_impresa_id)).filter(Boolean))]
    for (const impresa of groups) {
      const dates = rows.filter(r => r.contabilita_impresa_id === impresa && dataValida(r.data_fattura)).map(r => testo(r.data_fattura)).sort()
      if (!dates.length) continue
      try {
        const snapshot = await leggiIncassiImpresa({ rpc: client.rpc.bind(client) }, impresa, dates[0], dates[dates.length - 1])
        // Il registro include anche i rimborsi. Conserva solo i dati minimi della
        // stessa lettura autorizzata, senza ricavare le uscite dalle note di credito.
        if (groups.length === 1) result.fatture_emesse.rimborsi = {
          impresa, autore: snapshot.autore,
          movimenti: snapshot.pagamenti.filter(p => p.direzione === 'rimborso').map(p => ({
            id: p.id, data: p.data, centesimi: centesimi(p.importo)!,
          })),
        }
        const invoices = new Map(snapshot.fatture.map(f => [f.id, f]))
        result.fatture_emesse.righe = result.fatture_emesse.righe.map(r => {
          const f = invoices.get(testo(r.id))
          return r.contabilita_impresa_id === impresa && f && f.data === r.data_fattura && centesimi(f.totale) === centesimi(r.totale) && centesimi(f.storico_dichiarato) === centesimi(r.importo_incassato)
            ? { ...r, quote_finanziarie_impresa: { quote: f.quote, impronta: snapshot.impronta } } : r
        })
      } catch { /* Missing coverage remains unknown; no synthetic zero or anonymous fallback. */ }
    }
  }
  return result
}
