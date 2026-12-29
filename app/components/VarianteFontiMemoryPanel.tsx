'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { IconaApp } from '../design/IconaApp'
import AppuntiVarianteBozza from './AppuntiVarianteBozza'
import QuadernoProgettiPanel from './QuadernoProgettiPanel'
import VarianteFontiVisivePanel from './VarianteFontiVisivePanel'
import { leggiFontiCollegate, previewVariante, type FonteQuadernoCollegata } from '../engines/sopralluogo-memory/previewVariante'

type Props = {
  supabase: SupabaseClient
  cantiereId: string
  onAppuntiSalvati: (testo: string) => void
  onSviluppaPreventivo?: () => void
  variante: { id: string; stato: 'bozza'; titolo: string | null; descrizione: string; preventivo_contrattuale_id: string | null }
}

async function leggiDaServer(supabase: SupabaseClient, id: string) {
  const r = await supabase.rpc('leggi_fonti_memory_variante', { p_variante_id: id })
  if (r.error) throw r.error
  return leggiFontiCollegate(r.data)
}

export default function VarianteFontiMemoryPanel({ supabase, cantiereId, variante, onAppuntiSalvati, onSviluppaPreventivo }: Props) {
  const [fonti, setFonti] = useState<FonteQuadernoCollegata[] | null>(null)
  const [errore, setErrore] = useState('')
  const [busy, setBusy] = useState(false)
  const [archivio, setArchivio] = useState(false)
  const [aperto, setAperto] = useState<string | null>(null)
  const attivo = useRef(false)
  const richiesta = useRef(0)
  const scrittura = useRef(false)
  const ritornoPreventivo = useRef(false)
  const carica = useCallback(() => {
    const token = ++richiesta.current
    return leggiDaServer(supabase, variante.id).then(lette => {
      if (attivo.current && token === richiesta.current) { setFonti(lette); setErrore('') }
    }).catch(() => {
      if (attivo.current && token === richiesta.current) { setFonti(null); setErrore('Fonti non disponibili. Aggiorna per verificarne lo stato.') }
    })
  }, [supabase, variante.id])
  useEffect(() => {
    attivo.current = true
    void carica()
    return () => { attivo.current = false }
  }, [carica])

  // Il portale del Quaderno deve prima ripristinare lo scorrimento della variante.
  useEffect(() => {
    if (aperto !== null || !ritornoPreventivo.current) return
    ritornoPreventivo.current = false
    onSviluppaPreventivo?.()
  }, [aperto, onSviluppaPreventivo])

  async function tornaAlPreventivo(versione: string, invariato: () => boolean) {
    const collegata = fonti?.find(f => f.id === aperto)
    if (scrittura.current || !collegata?.disponibile || !invariato()) throw new Error('Verifica il Quaderno prima di continuare.')
    const token = ++richiesta.current
    scrittura.current = true
    setBusy(true)
    try {
      if (!collegata.aggiornato || collegata.updated_at !== versione) {
        const r = await supabase.rpc('modifica_fonte_memory_variante', {
          p_variante_id: variante.id, p_source_id: collegata.id, p_azione: 'aggiorna', p_versione: versione,
        })
        if (r.error) throw r.error
      }
      const lette = await leggiDaServer(supabase, variante.id)
      const attuale = lette.find(f => f.id === collegata.id)
      if (!attivo.current || token !== richiesta.current) return
      if (!attuale?.disponibile || !attuale.aggiornato || attuale.updated_at !== versione) {
        throw new Error('Versione della fonte non confermata')
      }
      setFonti(lette)
      setErrore('')
    } catch {
      throw new Error('Non ho potuto verificare il collegamento alla variante. Il Quaderno resta aperto. Controlla le fonti prima di continuare.')
    } finally {
      scrittura.current = false
      if (attivo.current) setBusy(false)
    }
    if (!invariato()) throw new Error('Ci sono nuove modifiche. Salva di nuovo per continuare.')
    ritornoPreventivo.current = true
    setAperto(null)
  }

  async function modifica(id: string, azione: 'collega' | 'scollega' | 'aggiorna', versione?: string) {
    if (scrittura.current || fonti === null) return
    scrittura.current = true; setBusy(true); setErrore('')
    try {
      const r = await supabase.rpc('modifica_fonte_memory_variante', {
        p_variante_id: variante.id, p_source_id: id, p_azione: azione, p_versione: versione ?? null,
      })
      if (r.error) throw r.error
      if (attivo.current) await carica()
    } catch (error) {
      if (attivo.current) {
        if (azione === 'collega' && error && typeof error === 'object' && 'code' in error && error.code === '23505') {
          setErrore('Questo Quaderno è già collegato alla Variante')
          return
        }
        setFonti(null)
        setErrore('Operazione non confermata. Aggiorna le fonti prima di riprovare; nessun tentativo automatico.')
      }
    } finally {
      scrittura.current = false
      if (attivo.current) setBusy(false)
    }
  }

  const preview = fonti && previewVariante(variante, cantiereId, variante.preventivo_contrattuale_id, fonti)
  const unica = fonti?.length === 1 ? fonti[0] : null
  const bloccato = busy || aperto !== null
  const apriQuaderno = (id: string) => { setArchivio(false); setAperto(id) }
  return <section aria-label="Fonti del preventivo integrativo">
    <h3>Fonti del preventivo integrativo</h3>
    {unica && <p><button data-guida="va-quaderno" type="button" data-visual-action="primary" disabled={bloccato || !unica.disponibile}
      onClick={() => apriQuaderno(unica.id)}><IconaApp nome="NotebookPen" /> Apri Quaderno</button>{' '}
      {unica.titolo || 'Senza titolo'}</p>}
    <h4>Contesto contrattuale</h4>
    <p>Preventivo contrattuale: {variante.preventivo_contrattuale_id || 'Non disponibile'}</p>
    <button data-guida="va-collega-quaderno" type="button" disabled={bloccato || fonti === null} aria-expanded={archivio} onClick={() => setArchivio(v => !v)}>+ Collega Quaderno</button>{' '}
    <button data-guida="va-aggiorna-fonti" type="button" disabled={bloccato} onClick={() => void carica()}>Aggiorna fonti</button>{' '}
    <AppuntiVarianteBozza cantiereId={cantiereId} supabase={supabase} variante={variante} disabilitato={bloccato} onSalvati={onAppuntiSalvati} />
    {errore && <p role="alert">{errore}</p>}
    {fonti === null && !errore && <p role="status">Caricamento fonti…</p>}
    {archivio && <div aria-label="Selezione dall’Archivio Quaderno">
      <button data-guida="va-chiudi-archivio" type="button" disabled={busy} onClick={() => setArchivio(false)}>Chiudi archivio</button>
      <QuadernoProgettiPanel supabase={supabase} attivo buttonPrimary={{}} buttonSecondary={{}}
        selezione={{ collegati: (fonti ?? []).map(f => f.id), disabled: busy || fonti === null, onCreazione: setBusy,
          onSeleziona: p => void modifica(p.id, 'collega', p.updated_at) }} />
    </div>}
    <ul>{fonti?.map(f => <li key={f.id}>
      <strong>{f.titolo || 'Senza titolo'}</strong> — Ultima modifica: {f.updated_at}
      <p>{!f.disponibile ? 'Quaderno temporaneamente non disponibile' : f.aggiornato ? 'Aggiornato' : 'Quaderno modificato dopo il collegamento'}</p>
      <p>Versione collegata: {f.source_version}</p>
      {!unica && <button data-guida="va-quaderno" type="button" disabled={bloccato || !f.disponibile} onClick={() => apriQuaderno(f.id)}><IconaApp nome="NotebookPen" /> Apri Quaderno</button>}{' '}
      <button data-guida="va-scollega-quaderno" type="button" disabled={bloccato} onClick={() => void modifica(f.id, 'scollega')}>Scollega</button>{' '}
      {!f.aggiornato && <button data-guida="va-aggiorna-riferimento" type="button" disabled={bloccato || !f.disponibile}
        onClick={() => void modifica(f.id, 'aggiorna', f.updated_at)}>Aggiorna riferimento</button>}
    </li>)}</ul>
    {aperto && <div aria-label="Quaderno collegato">
      <QuadernoProgettiPanel key={aperto} supabase={supabase} attivo buttonPrimary={{}} buttonSecondary={{}} progettoInizialeId={aperto}
        preventivo={{ tipo: 'variante', titolo: fonti?.find(f => f.id === aperto)?.titolo, onSviluppaPreventivo: onSviluppaPreventivo ? tornaAlPreventivo : undefined }}
        onChiudi={() => { if (!scrittura.current) { setAperto(null); void carica() } }} />
    </div>}
    {preview && <section data-guida="va-anteprima-fonti" aria-label="Anteprima fonti AI">
      <h4>Fonti narrative — anteprima Memory</h4>
      <p>Fonti narrative — questa anteprima non esegue richieste AI.</p>
      <p>Si usa il contenuto salvato attuale dei Quaderni. Il riferimento conservato non consente di ricostruire versioni storiche.</p>
      {!variante.descrizione.trim() && fonti?.length === 0 && <p>Nessuna fonte narrativa disponibile.</p>}
      {fonti?.some(f => !f.disponibile) && <p role="status">Anteprima parziale: fonti temporaneamente non disponibili escluse.</p>}
      <ul>{preview.fonti.map((f, i) => <li key={i}>
        {f.origine} — {f.source_type === 'nota' ? f.titolo || 'Senza titolo' : 'Descrizione'} — ID: {f.source_id} — Versione: {f.source_version || 'Non disponibile'}
      </li>)}</ul>
      <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{preview.testoUnificato}</pre>
    </section>}
    <VarianteFontiVisivePanel key={variante.id} supabase={supabase} varianteId={variante.id} narrativaToken={JSON.stringify([variante.descrizione, fonti])} />
  </section>
}
