import { richiestaAI } from '../../../lib/richiestaAI'
import { verificaRipetizioni } from '../price-resolution/scelta-prezzo'
import type { PriceKnowledgeItem } from '../price-resolution/types'
import { voceLibera } from './manuale'
import { creaPrezziQuaderno, verificaPreparazione } from './prezzi-variante'
import { tariffeIntegrativo } from './tariffe-integrativo'

const istruzioni = [
  'Preventivo da Quaderno. Proponi solo le lavorazioni presenti negli appunti.',
  'Il listino serve al confronto. Non dedurre attività, materiali, mani o finiture dalle tariffe.',
  'Per ogni lavorazione, anche senza prezzo, copia in descrizione le parole esatte prima delle misure, senza numerazione.',
  'Una sola voce per ciascuna lavorazione. Non aggiungere specifiche o prestazioni accessorie. Usa la quantità netta confermata senza raddoppiarla. Non scrivere prezzi nella descrizione.',
  'Riporta unità e quantità nei campi dedicati. Usa 0 per le quantità mancanti e per tutti i prezzi, che verranno verificati in revisione.',
  'Distingui lavabile e traspirante. Non aggiungere rasatura o fissativo senza richiesta esplicita e non separare un fondo già incluso.',
].join(' ')

const oggetto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const testo = (v: unknown) => typeof v === 'string' ? v.trim() : ''

function leggiRighe(risposta: unknown) {
  if (!oggetto(risposta) || !Array.isArray(risposta.voci) || !risposta.voci.length || risposta.voci.length > 1000) {
    throw Error('Nessuna proposta AI utilizzabile. Controlla gli appunti nel Quaderno e riprova.')
  }
  return risposta.voci.map((v: unknown, i: number) => {
    if (!oggetto(v) || !testo(v.descrizione)) throw Error(`La voce AI ${i + 1} non ha una descrizione valida.`)
    const quantita = v.quantita ?? 0
    if (typeof quantita !== 'number' || !Number.isFinite(quantita) || quantita < 0 || quantita >= 1e12) {
      throw Error(`La quantità della voce AI ${i + 1} non è valida. Controlla le misure e riprova.`)
    }
    return { descrizione: testo(v.descrizione), unita_misura: testo(v.unita_misura), quantita }
  })
}

// Nessun salvataggio. Storico e memoria restano locali e il modello non può
// impostare prezzi, provenienze, identificativi o conferme di revisione.
export async function generaDaQuaderno(fonte: { titolo: string; testo: string }, prezzi: readonly PriceKnowledgeItem[],
  memoria: readonly PriceKnowledgeItem[], storico: readonly PriceKnowledgeItem[], signal?: AbortSignal) {
  const appunti = fonte.testo
  if (!appunti.trim()) throw Error('Scrivi nel Quaderno le lavorazioni e le misure prima di chiedere le proposte AI.')
  signal?.throwIfAborted()
  const richiesta = {
    sopralluogo: { origine: 'quaderno', tipo_lavoro: istruzioni, note: appunti },
    foto: [],
    prezzi_riferimento: tariffeIntegrativo(appunti, prezzi),
  }
  let risposta: unknown
  try {
    const r = await richiestaAI('/api/genera-preventivo-ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(richiesta), signal,
    })
    if (!r.ok) throw Error()
    risposta = await r.json()
  } catch {
    signal?.throwIfAborted()
    throw Error('Il servizio AI non ha completato la generazione. Riprova o aggiungi le voci manualmente.')
  }
  signal?.throwIfAborted()
  const righe = leggiRighe(risposta)
  const risolvi = creaPrezziQuaderno(appunti, righe.map(v => v.descrizione), prezzi, memoria, storico)
  const voci = righe.map(v => {
    const esito = risolvi(v.descrizione, v.unita_misura, v.quantita, true)
    return { ...voceLibera(), ...v, ...esito, descrizione: esito.descrizioneFonte ?? v.descrizione,
      note: esito.calcoloFonte ?? '', daQuadernoAi: true }
  })
  const avvisi: string[] = []
  if (voci.some(v => !v.quantita || !v.unita_misura)) avvisi.push('Completa le quantità o le unità di misura mancanti.')
  if (voci.some(v => !v.prezzo_unitario)) avvisi.push('Verifica i prezzi a zero confrontando le fonti disponibili.')
  if (verificaRipetizioni(voci).some(Boolean)) avvisi.push('Controlla le possibili voci duplicate prima di aggiungerle.')
  if (verificaPreparazione(voci)) avvisi.push('Controlla rasatura con stucco dolce e fissativo per pareti e soffitto. Verifica se il fondo è già incluso.')
  return { voci, avvisi }
}
