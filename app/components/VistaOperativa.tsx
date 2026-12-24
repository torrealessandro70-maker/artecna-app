'use client'

import { IconaApp, type NomeIcona } from '../design/IconaApp'
import { useCallback, useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'

// Reuse the existing main workspace and portal pattern. The originating tree
// stays mounted, so its selected site, tab and local work survive the return.
export default function VistaOperativa({ titolo, icona = 'FileText', contesto, attiva = true, visibile = true, etichettaRitorno = '← Torna al cantiere', onChiudi, occupata, ritornoFocusRef, scrollRef, children }: {
  titolo: string
  icona?: NomeIcona
  contesto?: string
  attiva?: boolean
  visibile?: boolean
  etichettaRitorno?: string
  onChiudi: () => void
  occupata?: boolean
  ritornoFocusRef?: RefObject<HTMLElement | null>
  // Posizione salvata dal chiamante prima di nascondere/smontare la vista:
  // nel cleanup il layout potrebbe aver già ridotto scrollTop a zero.
  scrollRef?: RefObject<number>
  children: ReactNode
}) {
  const area = typeof document === 'undefined' ? null : document.getElementById('area-lavoro-principale')
  const scrollOrigine = useRef(area?.scrollTop ?? 0)
  const intestazione = useRef<HTMLHeadingElement | null>(null)
  const ripristinaFocus = useCallback(() => {
    ritornoFocusRef?.current?.focus({ preventScroll: true })
  }, [ritornoFocusRef])
  useEffect(() => {
    if (!attiva || !visibile || !area) return
    const scroll = scrollOrigine.current
    intestazione.current?.focus({ preventScroll: true })
    area.scrollTo({ top: scrollRef?.current ?? 0 })
    return () => {
      area.scrollTo({ top: scroll })
      ripristinaFocus()
    }
  }, [area, attiva, visibile, ripristinaFocus, scrollRef])

  if (!attiva) return children

  const contenuto = <section hidden={!visibile} data-attivita-operativa={visibile ? true : undefined} aria-label={titolo}
    style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', overflowWrap: 'anywhere' }}>
    <header style={{ marginBottom: 20 }}>
      <button type="button" disabled={occupata} onClick={onChiudi} style={{ minHeight: 44, padding: '10px 16px', border: '1px solid var(--ao-border)', borderRadius: 'var(--ao-radius-small)', background: 'var(--ao-surface)', color: 'var(--ao-text)', font: 'inherit', cursor: occupata ? 'wait' : 'pointer' }}><IconaApp nome="ArrowLeft" /> {etichettaRitorno.replace(/^←\s*/, '')}</button>
      <h2 ref={intestazione} tabIndex={-1} style={{ marginBottom: 8 }}><IconaApp nome={icona} /> {titolo}</h2>
      {contesto && <p style={{ margin: 0, color: 'var(--ao-muted)' }}>{contesto}</p>}
    </header>
    {children}
    <style>{`
      #area-lavoro-principale:has(> [data-attivita-operativa]) > :not([data-attivita-operativa]) {
        display: none !important;
      }
      #area-lavoro-principale > [data-attivita-operativa]:has(~ [data-attivita-operativa]) {
        display: none !important;
      }
    `}</style>
  </section>
  return area ? createPortal(contenuto, area) : contenuto
}
