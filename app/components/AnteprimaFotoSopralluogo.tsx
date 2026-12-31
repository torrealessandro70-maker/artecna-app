'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useRef, useState } from 'react'
import { rifiutaRichiesta } from '../../lib/quoteTraffico'
import { leggiOriginaleSopralluogo } from './fotoSopralluogoSuRichiesta'

type Foto = { id?: string; sopralluogo_id?: string; immagine_base64: string }
type Props = { db: SupabaseClient; foto: Foto; nome: string; apri: (originale: string) => void }

// La prima miniatura di ogni foto richiede una conversione. Limita la concorrenza
// anche tra gallerie e salta le foto uscite dallo schermo durante l’attesa.
const coda: (() => void)[] = []
let attive = 0

async function anteprima(db: SupabaseClient, fotoId: string, sopralluogoId: string, signal: AbortSignal) {
  if (attive >= 2) await new Promise<void>(via => coda.push(via))
  else attive++
  try {
    signal.throwIfAborted()
    const { data, error } = await db.auth.getSession()
    if (error || !data.session) throw Error()
    signal.throwIfAborted()
    const percorso = '/api/sopralluoghi/anteprima'
    if (rifiutaRichiesta(new URL(percorso, window.location.origin), 'POST')) throw Error()
    const risposta = await fetch(percorso, {
      method: 'POST', mode: 'same-origin', cache: 'no-store', redirect: 'error', signal,
      headers: { Authorization: 'Bearer ' + data.session.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fotoId, sopralluogoId }),
    })
    if (!risposta.ok || risposta.headers.get('content-type')?.split(';')[0] !== 'image/webp') throw Error()
    return await risposta.blob()
  } finally {
    const prossima = coda.shift()
    if (prossima) prossima()
    else attive--
  }
}

export default function AnteprimaFotoSopralluogo({ db, foto, nome, apri }: Props) {
  const pulsante = useRef<HTMLButtonElement>(null)
  const originale = useRef<AbortController | null>(null)
  const [url, setUrl] = useState('')
  const [errore, setErrore] = useState(false)
  const [apertura, setApertura] = useState<'pronta' | 'attesa' | 'errore'>('pronta')
  const { id, sopralluogo_id: fascicolo, immagine_base64: locale } = foto

  useEffect(() => {
    const elemento = pulsante.current
    if (!elemento || locale) return
    if (!id || !fascicolo || typeof IntersectionObserver === 'undefined') {
      const timer = window.setTimeout(() => setErrore(true), 0)
      return () => window.clearTimeout(timer)
    }
    let richiesta: AbortController | undefined
    let sorgente = ''
    const vista = new IntersectionObserver(eventi => {
      if (!eventi.at(-1)?.isIntersecting) {
        richiesta?.abort()
        richiesta = undefined
        return
      }
      if (richiesta || sorgente) return
      richiesta = new AbortController()
      const { signal } = richiesta
      void anteprima(db, id, fascicolo, signal).then(blob => {
        if (signal.aborted) return
        vista.disconnect()
        sorgente = URL.createObjectURL(blob)
        setUrl(sorgente)
      }).catch(() => {
        if (!signal.aborted) {
          vista.disconnect()
          setErrore(true)
        }
      })
    })
    vista.observe(elemento)
    return () => {
      vista.disconnect()
      richiesta?.abort()
      if (sorgente) URL.revokeObjectURL(sorgente)
    }
  }, [db, id, fascicolo, locale])

  useEffect(() => () => originale.current?.abort(), [id, fascicolo, db])
  async function mostra() {
    if (originale.current) return
    const richiesta = new AbortController()
    originale.current = richiesta
    setApertura('attesa')
    try {
      const immagine = await leggiOriginaleSopralluogo(db, foto, richiesta.signal)
      if (!richiesta.signal.aborted) {
        setApertura('pronta')
        if (pulsante.current?.getClientRects().length) apri(immagine)
      }
    } catch {
      if (!richiesta.signal.aborted) setApertura('errore')
    } finally { originale.current = null }
  }

  return <>
    <button ref={pulsante} type="button" aria-label={'Apri originale · ' + nome}
      data-guida="so-anteprima-foto" aria-busy={apertura === 'attesa'} disabled={apertura === 'attesa'}
      onClick={() => void mostra()} style={{
        display: 'block', width: '100%', height: 180, padding: 0, border: 0,
        color: 'var(--ao-text)', background: 'var(--ao-soft)', cursor: 'pointer',
      }}>
      {(locale || url) && !errore
        /* eslint-disable-next-line @next/next/no-img-element */
        ? <img src={locale || url} alt={nome} onError={() => setErrore(true)}
            style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
        : <span>{errore ? 'Anteprima non disponibile' : 'Preparazione anteprima…'}<br />Apri originale</span>}
    </button>
    {apertura === 'attesa' && <p role="status">Apertura originale…</p>}
    {apertura === 'errore' && <p role="alert">Foto non disponibile. Tocca di nuovo per riprovare.</p>}
  </>
}
