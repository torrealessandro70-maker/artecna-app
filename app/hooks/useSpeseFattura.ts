'use client'

import { useState, useEffect } from 'react'
import { useChiamate } from './useChiamate'
import type { Impiego } from '../engines/interventi/chiamate'
import { supabase } from '../../lib/supabaseClient'
import { leggiDisponibilitaMaterialiFattura } from '../engines/economia/fattureMateriali'
import { contaAssegnate, contaClassificazione, type ClassificazioneFattura } from '../engines/fatture/statoRigheFattura'
import { attiva, leggiPersonali, nomeUso, type SpesaPersonale } from '../engines/fatture/spesePersonali'
import { leggiSpesa, PREFISSO_SPESA, suggerimentiMezzi, type VoceSpesa } from '../engines/fatture/speseMezzi'

async function leggiVoci(conStato: boolean | 'costi', signal: AbortSignal, impieghi?: ReadonlyMap<string,Impiego>) {
  const costi = conStato === 'costi'
  const perRiga = new Map<string, { fatturaId: string; voce: VoceSpesa; mezzo: string; descrizione?: string }>()
  const perFattura = new Map<string, ClassificazioneFattura>()
  const personali = conStato === true ? await leggiPersonali(supabase) : new Map<string,SpesaPersonale>()
  for (const voce of personali.values()) {
    if (!attiva(voce)) continue
    const uso=impieghi?.get(voce.riga_id)
    const parziale=uso && uso.usata<uso.originale
    const titolo=uso ? 'Interventi su chiamata' : nomeUso[voce.tipo]
    contaClassificazione(perFattura, voce.fattura_id, 'spesa_generale', titolo, voce.riga_id)
    const f = perFattura.get(voce.fattura_id)!
    f.personali ??= new Set<string>()
    f.personali.add(voce.riga_id)
    if (parziale && uso.origine==='personale') f.voci.add('Spese personali')
    if (voce.tipo === 'da_verificare' && (!uso || parziale)) f.sospese = (f.sospese ?? 0) + 1
  }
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
      if (attiva(personali.get(r.id))) continue
      const spesa = leggiSpesa(r)
      if (!r.id || !r.fattura_id || lette.has(r.id)) {
        if (costi || conStato === true) throw Error('Classificazione della spesa non verificata')
        continue
      }
      lette.add(r.id)
      if (!spesa) {
        if (costi) throw Error('Classificazione della spesa non verificata')
        if (conStato === true) contaClassificazione(perFattura, r.fattura_id, r.categoria_economica, undefined, r.id)
        continue
      }
      const { voce, mezzo } = spesa
      const descrizione = 'descrizione' in r && typeof r.descrizione === 'string' ? r.descrizione : undefined
      perRiga.set(r.id, { fatturaId: r.fattura_id, voce, mezzo, descrizione })
      contaClassificazione(perFattura, r.fattura_id, r.categoria_economica,
        [voce.nome, mezzo.trim()].filter(Boolean).join(' · '), r.id)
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
        .select('id,stato,fatture_fornitori_righe(count)').in('id', ids.slice(i, i + 50)).abortSignal(signal)
      if (error) break
      for (const r of data || []) {
        const f = perFattura.get(r.id)
        if (!f) continue
        f.totale = r.fatture_fornitori_righe?.[0]?.count
        if (f.totale && f.righe < f.totale && r.stato !== 'da_assegnare') {
          f.assegnate = r.stato === 'parzialmente_assegnata' || r.stato === 'assegnata' ? 'verifica' : null
        }
      }
    }
  }
  return { perRiga, perFattura, personali, mezzi: suggerimentiMezzi(perRiga.values()) }
}

type Voci = Awaited<ReturnType<typeof leggiVoci>>
const vuoto: Voci = { perRiga: new Map(), perFattura: new Map(), personali: new Map(), mezzi: [] }
export function useSpeseFattura(fonte: readonly unknown[] | null, conStato: boolean | 'costi' = false, noteCredito?: ReadonlySet<string>) {
  const chiamate=useChiamate()
  const impieghi=conStato===true ? chiamate?.impieghi : undefined
  const [stato, setStato] = useState<{ fonte: readonly unknown[]; voci: Voci; errore: boolean }>()
  useEffect(() => {
    if (!fonte?.length) return
    const controller = new AbortController()
    let ultime: Voci | undefined
    const aggiorna = (voci: Voci) => {
      ultime = voci
      setStato({ fonte, voci, errore: false })
    }
    const timer = window.setTimeout(() => {
      controller.abort()
      if (!ultime) return setStato({ fonte, voci: vuoto, errore: true })
      const perFattura = new Map(ultime.perFattura)
      for (const [id, f] of perFattura) {
        if (f.assegnate === 'verifica') perFattura.set(id, { ...f, assegnate: null })
      }
      aggiorna({ ...ultime, perFattura })
    }, 30000)
    void leggiVoci(conStato, controller.signal, impieghi).then(async voci => {
      if (controller.signal.aborted) return
      aggiorna(voci)
      if (conStato !== true) return
      // Leggi i residui solo sulle fatture miste con movimenti. Un errore su
      // un documento non deve nascondere le classificazioni di tutti gli altri.
      const miste = [...voci.perFattura].filter(([id, f]) => f.assegnate === 'verifica' && !noteCredito?.has(id))
      for (let i = 0; i < miste.length; i += 4) {
        const perFattura = new Map(voci.perFattura)
        await Promise.all(miste.slice(i, i + 4).map(async ([id, f]) => {
          try {
            const dati = await leggiDisponibilitaMaterialiFattura(supabase, id, null)
            perFattura.set(id, { ...f, assegnate: contaAssegnate(f, dati) })
          } catch {
            perFattura.set(id, { ...f, assegnate: null })
          }
        }))
        if (controller.signal.aborted) return
        voci = { ...voci, perFattura }
        aggiorna(voci)
      }
    }).catch(() => {
      if (!controller.signal.aborted) setStato({ fonte, voci: vuoto, errore: true })
    }).finally(() => window.clearTimeout(timer))
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [fonte, conStato, noteCredito, impieghi])
  const attuale = stato?.fonte === fonte ? stato : undefined
  return { ...(attuale?.voci ?? vuoto), errore: !!attuale?.errore, caricamento: !!fonte?.length && !attuale }
}
