'use client'

import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { leggiSpesa, PREFISSO_SPESA, suggerimentiMezzi, type VoceSpesa } from '../engines/fatture/speseMezzi'

async function leggiVoci(conStato: boolean, signal: AbortSignal) {
  const perRiga = new Map<string, { fatturaId: string; voce: VoceSpesa; mezzo: string }>()
  const perFattura = new Map<string, { voci: Set<string>; righe: number; totale?: number }>()
  const passo = 500
  for (let da = 0; ; da += passo) {
    const { data, error } = await supabase.from('fatture_fornitori_righe')
      .select('id,fattura_id,categoria_economica,cantiere,cantiere_id')
      .eq('categoria_economica', 'spesa_generale').like('cantiere', PREFISSO_SPESA + '%')
      .order('id').range(da, da + passo - 1).abortSignal(signal)
    if (error || !data) throw Error('Dettagli spese non disponibili')
    for (const r of data) {
      const spesa = leggiSpesa(r)
      if (!r.fattura_id || !spesa || perRiga.has(r.id)) continue
      const { voce, mezzo } = spesa
      perRiga.set(r.id, { fatturaId: r.fattura_id, voce, mezzo })
      const f = perFattura.get(r.fattura_id) ?? { voci: new Set<string>(), righe: 0 }
      f.voci.add([voce.nome, mezzo.trim()].filter(Boolean).join(' · '))
      f.righe++
      perFattura.set(r.fattura_id, f)
    }
    if (data.length < passo) break
  }
  // Lo stato della testata si riferisce alle quantità dei materiali. Distinguiamo
  // le fatture di sole spese da quelle miste senza cambiare lo stato registrato.
  if (conStato) {
    const ids = [...perFattura.keys()]
    for (let i = 0; i < ids.length; i += 50) {
      const { data, error } = await supabase.from('fatture_fornitori')
        .select('id,fatture_fornitori_righe(count)').in('id', ids.slice(i, i + 50)).abortSignal(signal)
      if (error) break
      for (const r of data || []) {
        const f = perFattura.get(r.id)
        if (f) f.totale = r.fatture_fornitori_righe?.[0]?.count
      }
    }
  }
  return { perRiga, perFattura, mezzi: suggerimentiMezzi(perRiga.values()) }
}

type Voci = Awaited<ReturnType<typeof leggiVoci>>
const vuoto: Voci = { perRiga: new Map(), perFattura: new Map(), mezzi: [] }
export function useSpeseFattura(fonte: readonly unknown[] | null, conStato = false) {
  const [stato, setStato] = useState<{ fonte: readonly unknown[]; voci: Voci; errore: boolean }>()
  useEffect(() => {
    if (!fonte?.length) return
    const controller = new AbortController()
    void leggiVoci(conStato, controller.signal).then(voci => {
      if (!controller.signal.aborted) setStato({ fonte, voci, errore: false })
    }).catch(() => {
      if (!controller.signal.aborted) setStato({ fonte, voci: vuoto, errore: true })
    })
    return () => controller.abort()
  }, [fonte, conStato])
  const attuale = stato?.fonte === fonte ? stato : undefined
  return { ...(attuale?.voci ?? vuoto), errore: !!attuale?.errore, caricamento: !!fonte?.length && !attuale }
}
