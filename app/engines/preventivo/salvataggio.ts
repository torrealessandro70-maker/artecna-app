import type { SupabaseClient } from '@supabase/supabase-js'
import type { PreventivoCantiere } from '../../types'
import { inCentesimi, totaleVociExcel } from './excel-layout'

type Documento = PreventivoCantiere & { id: string }
type Modifica = Pick<Documento, 'descrizione_ai' | 'json_voci_ai'> &
  Partial<Pick<Documento, 'note' | 'cantiere' | 'cantiere_id' | 'cliente_ai' | 'nome_file' | 'data_preventivo'>>

const conflitto = 'Il preventivo è cambiato o non è più disponibile. Riaprilo dal Registro prima di continuare.'
const percorso = 'json_voci_ai->0->>revisione_artecna'
const inAttesa = 'creazione_cantiere:'

// Metadato della prima voce, senza aggiungere righe né cambiare lo schema.
// Il filtro sull'indice 0 protegge anche da due modifiche di pari importo.
export function numeroRevisione(p: Pick<PreventivoCantiere, 'json_voci_ai'>) {
  const n = p.json_voci_ai?.[0]?.revisione_artecna
  return Number.isSafeInteger(n) && n > 0 ? n as number : 0
}

export function approvazioneInCorso(p: Pick<PreventivoCantiere, 'stato_preventivo'>) {
  return p.stato_preventivo?.startsWith(inAttesa) === true
}

function firma(dati: unknown) {
  // L'ordine delle chiavi di un oggetto jsonb può cambiare alla rilettura.
  return JSON.stringify(dati, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v)
}

function conNumero(voci: NonNullable<Documento['json_voci_ai']>, numero: number) {
  return voci.map((v, i) => {
    const copia = { ...v }
    delete copia.revisione_artecna
    if (i === 0 && numero) copia.revisione_artecna = numero
    return copia
  })
}

export function verificaImporto(p: PreventivoCantiere) {
  const voci = p.json_voci_ai
  if (!Array.isArray(voci) || !voci.length) throw Error('Aggiungi almeno una lavorazione.')
  const totale = totaleVociExcel(voci, p.natura === 'integrativo')
  const salvato = Number(p.importo_totale)
  if (p.importo_totale == null || !Number.isFinite(salvato) || !Number.isFinite(totale) ||
      inCentesimi(salvato) !== inCentesimi(totale))
    throw Error('Le voci e il totale del Registro non coincidono. Verifica e salva la revisione.')
  return totale
}

export async function leggiConfermato(db: SupabaseClient, atteso: Documento): Promise<Documento> {
  const { data, error } = await db.from('preventivi_cantiere').select('*').eq('id', atteso.id).single()
  if (error || !data || data.id !== atteso.id) throw Error(conflitto)
  const campi = ['json_voci_ai', 'descrizione_ai', 'importo_totale', 'stato_preventivo', 'approvato',
    'cantiere', 'cantiere_id', 'nome_file', 'cliente_ai', 'telefono_ai', 'indirizzo_ai', 'data_preventivo', 'origine_ai', 'natura', 'note'] as const
  if (campi.some(k => firma(data[k] ?? null) !== firma(atteso[k] ?? null))) throw Error(conflitto)
  return data
}

async function aggiorna(db: SupabaseClient, base: Documento, valori: Partial<Documento> & { data_approvazione?: string }) {
  if (base.approvato !== false || base.natura === 'integrativo') throw Error(conflitto)
  const rev = numeroRevisione(base)
  let q = db.from('preventivi_cantiere').update(valori).eq('id', base.id).eq('approvato', false)
    .eq('origine_ai', base.origine_ai === true)
  q = base.cantiere_id == null ? q.is('cantiere_id', null) : q.eq('cantiere_id', base.cantiere_id)
  q = base.stato_preventivo == null ? q.is('stato_preventivo', null) : q.eq('stato_preventivo', base.stato_preventivo)
  q = base.importo_totale == null ? q.is('importo_totale', null) : q.eq('importo_totale', base.importo_totale)
  q = rev ? q.eq(percorso, String(rev)) : q.is(percorso, null)
  const { data, error } = await q.select('*').single()
  if (error || !data || data.id !== base.id) throw Error(error?.code === 'P2001' ? error.message : conflitto)
  if (Object.entries(valori).some(([k, v]) => firma(data[k]) !== firma(v))) throw Error(conflitto)
  return data as Documento
}

export async function salvaVersione(db: SupabaseClient, base: Documento | null, proposta: Modifica, nuovoId?: string): Promise<Documento> {
  const voci = proposta.json_voci_ai
  if (!Array.isArray(voci) || !voci.length) throw Error('Aggiungi almeno una lavorazione.')
  const importo_totale = totaleVociExcel(voci)
  if (!Number.isFinite(importo_totale)) throw Error('Verifica quantità e prezzi delle lavorazioni.')
  if (base && (base.natura === 'integrativo' || base.approvato !== false || approvazioneInCorso(base)))
    throw Error('Questa revisione è bloccata. Puoi esportare la copia salvata dal Registro.')
  const rev = base ? numeroRevisione(base) : 0
  const valori = { ...proposta, importo_totale, json_voci_ai: conNumero(voci, rev + 1), stato_preventivo: 'revisionato' }
  if (base) {
    const corrente = await leggiConfermato(db, base)
    const confronto = { ...proposta, importo_totale, json_voci_ai: conNumero(voci, rev) }
    if (rev && Object.entries(confronto).every(([k, v]) => firma(corrente[k as keyof Documento]) === firma(v))) return corrente
    return aggiorna(db, corrente, valori)
  }
  if (!nuovoId) throw Error('Identificativo del preventivo mancante.')
  const record = { ...valori, id: nuovoId, origine_ai: false, approvato: false }
  const { data, error } = await db.from('preventivi_cantiere').insert(record).select('*').single()
  if (error || !data || Object.entries(record).some(([k, v]) => firma(data[k]) !== firma(v)))
    throw Error('Salvataggio non confermato. Controlla il Registro prima di riprovare.')
  return data
}

export async function registraEsportazione(db: SupabaseClient, p: Documento) {
  if (p.stato_preventivo === 'definitivo_excel_generato') return p
  if (p.stato_preventivo !== 'revisionato') throw Error(conflitto)
  return aggiorna(db, p, { stato_preventivo: 'definitivo_excel_generato' })
}

export async function approvaConCantiere(db: SupabaseClient, atteso: Documento, oggi: string) {
  if (atteso.natura === 'integrativo' || !atteso.origine_ai || atteso.approvato !== false || !atteso.cantiere?.trim())
    throw Error('Il preventivo non è disponibile per la creazione di un cantiere.')
  if (atteso.cantiere_id) throw Error('Preventivo già associato a un cantiere. Controlla il Registro.')
  let p = await leggiConfermato(db, atteso)
  const importo = verificaImporto(p)
  const campi = 'id,origine_preventivo_id,preventivo,nome'
  const { data: esistente, error } = await db.from('cantieri').select(campi).eq('origine_preventivo_id', p.id).maybeSingle()
  if (error) throw Error('Impossibile verificare il cantiere di origine. Riprova dal Registro.')
  // L'UUID riservato resta uguale anche se si perde la risposta all'inserimento.
  // Dopo un'interruzione si riprende la stessa operazione, mai un secondo cantiere.
  const ripresa = approvazioneInCorso(p)
  const id = ripresa ? p.stato_preventivo!.slice(inAttesa.length) : crypto.randomUUID()
  if (esistente && esistente.id !== id) throw Error('Esiste già un cantiere per questo preventivo. Controlla il Registro.')
  const precedente = p
  if (!ripresa) p = await aggiorna(db, p, { stato_preventivo: inAttesa + id })
  const sospeso = 'Approvazione da completare. Riapri il Registro e scegli “Completa approvazione”.'
  let cantiere = esistente
  if (!cantiere) {
    const inserito = await db.from('cantieri').insert({
      id, nome: p.cantiere, preventivo: importo, data_inizio_lavori: oggi,
      origine_preventivo_id: p.id, lavori_conclusi: false,
    }).select(campi).single()
    if (inserito.error) {
      // Un rifiuto esplicito del database permette di riaprire la bozza.
      // Con esito di rete incerto si conserva la prenotazione.
      if (!ripresa && /^(22|23|42|P0)\w{3}$/.test(inserito.error.code) && inserito.error.code !== '23505') {
        await aggiorna(db, p, { stato_preventivo: precedente.stato_preventivo })
        throw Error('Cantiere non creato. Il preventivo resta da approvare. ' + inserito.error.message)
      }
      throw Error(sospeso)
    }
    cantiere = inserito.data
  }
  if (!cantiere || cantiere.id !== id || cantiere.origine_preventivo_id !== p.id ||
      cantiere.nome !== p.cantiere || Number(cantiere.preventivo) !== importo)
    throw Error('Cantiere non verificato. Controlla il Registro prima di completare l’approvazione.')
  try {
    return await aggiorna(db, p, { cantiere_id: id, approvato: true, stato_preventivo: 'approvato', data_approvazione: oggi })
  } catch {
    throw Error(sospeso)
  }
}
