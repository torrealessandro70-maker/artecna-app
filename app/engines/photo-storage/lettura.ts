import type { SupabaseClient } from '@supabase/supabase-js'
import type { FotoCantiere } from '../../types'

export type AmbitoFoto = { tipo: 'rapportini' } | { tipo: 'cantiere'; id: string; nomeUnivoco?: string }

const campi = 'id,cantiere_id,cantiere,rapportino_id,allegato_v1_id,created_at,data_foto,categoria,nota,geolocalizzazione,file_path,file_url,thumbnail_url'
const dimensionePagina = 120

type Riga = Omit<FotoCantiere, 'immagine_base64'> & {
  id: string
  file_url?: string | null
  thumbnail_url?: string | null
  file_path?: string | null
  rapportino_id?: string | null
}

// I dati binari delle foto storiche non fanno parte dell'indice.
// Le proiezioni degli allegati privati non devono usare URL pubblici.
function normalizza(riga: Riga): FotoCantiere {
  if (riga.allegato_v1_id !== null) {
    return { ...riga, file_url: null, thumbnail_url: null, file_path: null, immagine_base64: '' } as FotoCantiere
  }
  return { ...riga, immagine_base64: riga.file_url || riga.thumbnail_url || '' }
}

export async function leggiIndiceFoto(client: SupabaseClient, ambito: AmbitoFoto, signal: AbortSignal) {
  async function leggiPagine(filtro: 'tutte' | 'id' | 'nome') {
    const righe: Riga[] = []
    for (let offset = 0; ; offset += dimensionePagina) {
      signal.throwIfAborted()
      let query = client.from('foto_cantiere').select(campi)
      if (ambito.tipo === 'cantiere') {
        if (filtro === 'id') query = query.eq('cantiere_id', ambito.id)
        else if (ambito.nomeUnivoco) query = query.is('cantiere_id', null).eq('cantiere', ambito.nomeUnivoco)
        else return righe
      }
      const { data, error } = await query
        .order('created_at', { ascending: false, nullsFirst: false })
        .order('id', { ascending: false })
        .range(offset, offset + dimensionePagina - 1)
        .abortSignal(signal)
      signal.throwIfAborted()
      if (error || !Array.isArray(data)) throw new Error('Elenco foto non disponibile')
      righe.push(...data)
      if (data.length < dimensionePagina) return righe
    }
  }

  const pagine = ambito.tipo === 'rapportini'
    ? [await leggiPagine('tutte')]
    : await Promise.all([leggiPagine('id'), leggiPagine('nome')])
  const uniche = new Map<string, Riga>()
  for (const righe of pagine) {
    for (const riga of righe) {
      if (ambito.tipo === 'cantiere' && (riga.cantiere_id
        ? riga.cantiere_id !== ambito.id
        : !ambito.nomeUnivoco || riga.cantiere !== ambito.nomeUnivoco)) continue
      uniche.set(riga.id, riga)
    }
  }
  return Array.from(uniche.values())
    .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '') || b.id.localeCompare(a.id))
    .map(normalizza)
}
