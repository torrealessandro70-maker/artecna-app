'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { StatoFoto } from '../hooks/useFotoCantiere'

export function StatoElencoFoto({ stato, ricarica, children }: {
  stato?: StatoFoto
  ricarica: () => void | Promise<void>
  children?: ReactNode
}) {
  if (stato === 'caricamento') return <span role="status">Caricamento elenco foto…</span>
  if (stato === 'errore') return (
    <div role="alert">
      Impossibile aggiornare le foto.{' '}
      <button type="button" onClick={() => void ricarica()}>Riprova caricamento foto</button>
    </div>
  )
  return stato === 'inattivo' ? null : children
}

// Anche le anteprime private iniziano la lettura solo vicino alla zona visibile.
// Una volta mostrata, l'immagine resta montata mentre si scorre la galleria.
export function AnteprimaInVista({ children }: { children: ReactNode }) {
  const spazio = useRef<HTMLDivElement>(null)
  const [visibile, setVisibile] = useState(false)
  useEffect(() => {
    const nodo = spazio.current
    if (!nodo || typeof IntersectionObserver === 'undefined') return
    const osservatore = new IntersectionObserver(voci => {
      if (!voci.some(v => v.isIntersecting)) return
      osservatore.disconnect()
      setVisibile(true)
    }, { rootMargin: '200px 0px' })
    osservatore.observe(nodo)
    return () => osservatore.disconnect()
  }, [])
  return (
    <div ref={spazio} style={{ minHeight: 180 }}>
      {(visibile || typeof IntersectionObserver === 'undefined') && children}
    </div>
  )
}

// Le foto storiche prive di URL possono avere solo l'immagine nella riga.
export function FotoStorica({ client, id, apri }: {
  client: SupabaseClient
  id: string
  apri: (src: string) => void
}) {
  const [src, setSrc] = useState<string | null>(null)
  const [tentativo, riprova] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    async function leggi() {
      try {
        const { data, error } = await client.from('foto_cantiere').select('immagine_base64')
          .eq('id', id).is('allegato_v1_id', null).abortSignal(controller.signal).maybeSingle()
        const valore = data?.immagine_base64
        if (!controller.signal.aborted) setSrc(!error && typeof valore === 'string' ? valore : '')
      } catch {
        if (!controller.signal.aborted) setSrc('')
      }
    }
    void leggi()
    return () => controller.abort()
  }, [client, id, tentativo])
  if (src === null) return <span role="status">Caricamento foto…</span>
  if (!src) return (
    <button type="button" onClick={() => { setSrc(null); riprova(n => n + 1) }}>Riprova a caricare la foto</button>
  )
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt="Foto cantiere" src={src} decoding="async" onClick={() => apri(src)} onError={() => setSrc('')}
    style={{ width: '100%', height: 180, objectFit: 'contain', cursor: 'pointer' }} />
}
