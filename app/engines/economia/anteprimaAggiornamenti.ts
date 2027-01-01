import type { SupabaseClient } from '@supabase/supabase-js'

type Client = Pick<SupabaseClient, 'rpc'>
type Riga = Record<string, unknown>
export type VoceInAttesa = {
  id: string
  titolo: string
  stato: 'Bozza' | 'Proposta'
  numero: number | null
  centesimi: number | null
  nota?: string
}
export type GruppoInAttesa = {
  voci: VoceInAttesa[]
  centesimi: number | null
  parziale: boolean
}

function verifica(valido: unknown): asserts valido {
  if (!valido) throw new Error('Dati di anteprima non verificabili')
}

function importo(valore: unknown) {
  verifica((typeof valore === 'string' || typeof valore === 'number') && /^-?\d+(\.\d{1,2})?$/.test(String(valore)))
  const centesimi = Math.round(Number(valore) * 100)
  verifica(Number.isSafeInteger(centesimi))
  return centesimi
}

function somma(a: number, b: number) {
  verifica(Number.isSafeInteger(a + b))
  return a + b
}

function riepilogo(voci: VoceInAttesa[]): GruppoInAttesa {
  const valorizzate = voci.filter(v => v.centesimi !== null)
  return {
    voci,
    centesimi: voci.length && !valorizzate.length ? null : valorizzate.reduce((s, v) => somma(s, v.centesimi!), 0),
    parziale: voci.some(v => !!v.nota),
  }
}

function identita(r: Riga, cantiereId: string) {
  verifica(r.cantiere_id === cantiereId && typeof r.id === 'string' && r.id.trim())
  verifica(r.numero === null || (typeof r.numero === 'number' && Number.isSafeInteger(r.numero) && r.numero > 0))
  const titolo = typeof r.titolo === 'string' ? r.titolo.trim() : ''
  return { id: r.id, numero: r.numero, titolo: titolo || 'Senza titolo' }
}

function conteggio(valore: unknown) {
  verifica(typeof valore === 'number' && Number.isSafeInteger(valore) && valore >= 0)
  return valore
}

// L'elenco cliente applica già prezzi, ricarichi, esclusioni e arrotondamento per riga.
function raccolteAperte(dati: unknown, cantiereId: string) {
  verifica(Array.isArray(dati))
  const voci: VoceInAttesa[] = []
  const ids = new Set<string>()
  for (const r of dati) {
    const voce = identita(r, cantiereId)
    verifica(!ids.has(voce.id))
    ids.add(voce.id)
    if (r.stato === 'chiusa') continue
    verifica(r.stato === 'bozza')
    const incluse = conteggio(r.numero_registrazioni) - conteggio(r.numero_escluse)
    const mancanti = conteggio(r.righe_non_valorizzate)
    verifica(incluse >= mancanti)
    const centesimi = r.totale === null ? null : importo(r.totale)
    verifica(incluse === mancanti ? centesimi === null : centesimi !== null && centesimi >= 0)
    const nota = !incluse ? 'Nessuna riga da addebitare' : mancanti
      ? (mancanti === 1 ? '1 riga senza prezzo' : mancanti + ' righe senza prezzo') : undefined
    voci.push({ ...voce, stato: 'Bozza', centesimi, nota })
  }
  return riepilogo(voci)
}

async function pagine(leggi: (da: number, a: number) => PromiseLike<{ data: unknown; error: unknown }>, signal: AbortSignal) {
  const righe: Riga[] = []
  const ids = new Set<string>()
  for (let da = 0; ; da += 200) {
    signal.throwIfAborted()
    const { data, error } = await leggi(da, da + 199)
    verifica(!error && Array.isArray(data))
    for (const r of data) {
      verifica(r?.id && (typeof r.id === 'string' || Number.isSafeInteger(r.id)) && !ids.has(String(r.id)))
      ids.add(String(r.id))
      righe.push(r)
    }
    if (data.length < 200) return righe
  }
}

function delta(lavoro: Riga, varianteId: string) {
  verifica(lavoro.variante_id === varianteId)
  const valore = importo(lavoro.delta_contratto)
  switch (lavoro.operazione) {
    case 'nuova':
    case 'aumento':
      verifica(valore > 0)
      break
    case 'riduzione_residua':
    case 'eliminazione_residua':
      verifica(valore < 0 && ((lavoro.riferimento_preventivo_lavorazione_id != null) !==
        (lavoro.riferimento_variante_lavorazione_id != null)))
      break
    default: throw new Error('Operazione variante sconosciuta')
  }
  return valore
}

async function variantiInAttesa(client: Client, cantiereId: string, contrattoId: string, signal: AbortSignal) {
  const testate = await pagine((da, a) => client.rpc('leggi_varianti_cantiere', { p_cantiere_id: cantiereId })
    .select('id,cantiere_id,preventivo_contrattuale_id,stato,numero,titolo')
    .eq('preventivo_contrattuale_id', contrattoId).in('stato', ['bozza', 'proposta'])
    .order('numero', { nullsFirst: false }).order('id').range(da, a).abortSignal(signal), signal)
  const voci: VoceInAttesa[] = []
  for (const r of testate) {
    if (r.preventivo_contrattuale_id !== contrattoId || (r.stato !== 'bozza' && r.stato !== 'proposta')) continue
    const voce = identita(r, cantiereId)
    const lavori = await pagine((da, a) => client.rpc('leggi_lavorazioni_variante', { p_variante_id: voce.id })
      .select('id,variante_id,operazione,delta_contratto,riferimento_preventivo_lavorazione_id,riferimento_variante_lavorazione_id')
      .order('numero_riga').order('id').range(da, a).abortSignal(signal), signal)
    verifica(lavori.length || r.stato === 'bozza')
    const centesimi = lavori.length ? lavori.reduce((s, l) => somma(s, delta(l, voce.id)), 0) : null
    voci.push({ ...voce, stato: r.stato === 'bozza' ? 'Bozza' : 'Proposta', centesimi,
      nota: lavori.length ? undefined : 'Nessuna lavorazione' })
  }
  return riepilogo(voci)
}

export async function leggiAnteprimaAggiornamenti(client: Client, cantiereId: string, contrattoId: string, signal: AbortSignal) {
  verifica(cantiereId && contrattoId)
  // Una conversione chiude la raccolta e crea la variante nella stessa transazione.
  // Leggendo prima le varianti non si conta due volte una conversione concorrente.
  const varianti = await variantiInAttesa(client, cantiereId, contrattoId, signal).catch(() => null)
  signal.throwIfAborted()
  const economia = await (async () => {
    const { data, error } = await client.rpc('leggi_raccolte_economia_cliente', { p_cantiere_id: cantiereId }).abortSignal(signal)
    verifica(!error)
    return raccolteAperte(data, cantiereId)
  })().catch(() => null)
  signal.throwIfAborted()
  const totale = economia && varianti ? riepilogo([...economia.voci, ...varianti.voci]) : null
  return { economia, varianti, totale }
}
