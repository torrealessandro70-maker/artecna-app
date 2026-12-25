import { preservaPerimetroMiglioraTesto } from '../../utils/perimetroMiglioraTesto'

export function avvisoPrezzo(_testo: string, prezzo: number, _um?: string, media?: number | null) {
  if (!media || !prezzo) return ''
  const differenza = (prezzo / media - 1) * 100
  return Math.abs(differenza) > 30
    ? `⚠️ Prezzo circa ${Math.abs(differenza).toFixed(0)}% ${differenza > 0 ? 'sopra' : 'sotto'} la media ARTECNA/Catania`
    : '✅ Prezzo in linea con la memoria prezzi ARTECNA'
}

export async function miglioraDescrizione(descrizione: string, signal?: AbortSignal) {
  const r = await fetch('/api/migliora-voce-ai', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ descrizione }), signal,
  })
  const data = await r.json()
  if (!r.ok || !preservaPerimetroMiglioraTesto(descrizione, data.descrizione)) throw Error('Testo non verificato')
  return data.descrizione
}
