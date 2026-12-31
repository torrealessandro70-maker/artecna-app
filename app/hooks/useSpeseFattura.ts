'use client'

import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { contaClassificazione, type ClassificazioneFattura } from '../engines/fatture/statoRigheFattura'
import { leggiSpesa, PREFISSO_SPESA, suggerimentiMezzi, type VoceSpesa } from '../engines/fatture/speseMezzi'

async function leggiVoci(conStato: boolean | 'costi', signal: AbortSignal) {
  const costi = conStato === 'costi'
  const perRiga = new Map<string, { fatturaId: string; voce: VoceSpesa; mezzo: string; descrizione?: string }>()
  const perFattura = new Map<string, ClassificazioneFattura>()
  const lette = new Set<string>()
  const passo = 500
  let attese: number | null = null
  for (let da = 0; ; da += passo) {
    const righe = supabase.from('fatture_fornitori_righe')
    const query = costi
      ? righe.select('id,fattura_id,categoria_economica,cantiere,cantiere_id,descrizione', { count: 'exact' })
      : righe.select('id,fattura_id,categoria_economica,cantiere,cantiere_id')
    // Solo la lista fatture richiede anche le spese senza sottovoce e gli storni.
    const filtro = conStato === true
      ? query.in('categoria_economica', ['spesa_generale', 'storno_escluso'])
      : query.eq('categoria_economica', 'spesa_generale').like('cantiere', PREFISSO_SPESA + '%')
    const { data, count, error } = await filtro.order('id').range(da, da + passo - 1).abortSignal(signal)
    if (error || !data || signal.aborted) throw Error('Dettagli spese non disponibili')
    if (costi) {
      if (count === null || !Number.isSafeInteger(count) || (attese !== null && count !== attese)) throw Error('Conteggio spese non verificato')
      attese = count
    }
    for (const r of data) {
      const spesa = leggiSpesa(r)
      if (!r.id || !r.fattura_id || lette.has(r.id)) {
        if (costi || conStato === true) throw Error('Classificazione della spesa non verificata')
        continue
      }
      lette.add(r.id)
      if (!spesa) {
        if (costi) throw Error('Classificazione della spesa non verificata')
        if (conStato === true) contaClassificazione(perFattura, r.fattura_id, r.categoria_economica)
        continue
      }
      const { voce, mezzo } = spesa
      const descrizione = 'descrizione' in r && typeof r.descrizione === 'string' ? r.descrizione : undefined
      perRiga.set(r.id, { fatturaId: r.fattura_id, voce, mezzo, descrizione })
      contaClassificazione(perFattura, r.fattura_id, r.categoria_economica,
        [voce.nome, mezzo.trim()].filter(Boolean).join(' · '))
    }
    if (data.length < passo) break
  }
  // Lo stato della testata si riferisce alle quantità dei materiali. Distinguiamo
  // le fatture di sole spese da quelle miste senza cambiare lo stato registrato.
  if (costi && perRiga.size !== attese) throw Error('Classificazioni delle spese incomplete')
  if (conStato === true) {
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
export function useSpeseFattura(fonte: readonly unknown[] | null, conStato: boolean | 'costi' = false) {
  const [stato, setStato] = useState<{ fonte: readonly unknown[]; voci: Voci; errore: boolean }>()
  useEffect(() => {
    if (!fonte?.length) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      controller.abort()
      setStato({ fonte, voci: vuoto, errore: true })
    }, 30000)
    void leggiVoci(conStato, controller.signal).then(voci => {
      if (!controller.signal.aborted) setStato({ fonte, voci, errore: false })
    }).catch(() => {
      if (!controller.signal.aborted) setStato({ fonte, voci: vuoto, errore: true })
    }).finally(() => window.clearTimeout(timer))
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [fonte, conStato])
  const attuale = stato?.fonte === fonte ? stato : undefined
  return { ...(attuale?.voci ?? vuoto), errore: !!attuale?.errore, caricamento: !!fonte?.length && !attuale }
}
