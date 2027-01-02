'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import SceltaData from './SceltaData'
import './festivi.css'

function modificabile(campo: EventTarget | null): campo is HTMLInputElement {
  return campo instanceof HTMLInputElement && (campo.type === 'date' || campo.type === 'datetime-local') && !campo.readOnly &&
    campo.isConnected && !campo.matches(':disabled') && !campo.hasAttribute('data-calendario-nativo')
}

// Rimangono in uso i campi originali, con convalida HTML, FormData, digitazione
// manuale e gli stessi gestori di modifica dei moduli React.
export default function CampiData() {
  const [campo, apri] = useState<HTMLInputElement | null>(null)
  useEffect(() => {
    if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return
    function mostra(e: MouseEvent | KeyboardEvent) {
      const input = e.target
      if (e.defaultPrevented || !modificabile(input)) return
      if ('key' in e) {
        if (e.key !== 'F4' && !(e.altKey && e.key === 'ArrowDown') && e.key !== ' ') return
      } else {
        // Sul desktop il testo resta modificabile per segmenti. Su touch si apre l’intero campo.
        if (e.button !== 0 || (e.detail && !matchMedia('(pointer: coarse)').matches &&
            input.getBoundingClientRect().right - e.clientX > 38)) return
      }
      e.preventDefault()
      apri(input)
    }
    document.documentElement.dataset.calendarioArtecna = ''
    document.addEventListener('click', mostra, true)
    document.addEventListener('keydown', mostra, true)
    return () => {
      delete document.documentElement.dataset.calendarioArtecna
      document.removeEventListener('click', mostra, true)
      document.removeEventListener('keydown', mostra, true)
    }
  }, [])
  return campo ? createPortal(<FinestraData campo={campo} chiudi={() => apri(null)} />, document.body) : null
}

function FinestraData({ campo, chiudi }: { campo: HTMLInputElement; chiudi: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialogo.current!
    d.showModal()
    d.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus({ preventScroll: true })
    return () => {
      d.close()
      if (campo.isConnected) campo.focus({ preventScroll: true })
    }
  }, [campo])

  function scegli(iso: string) {
    if (modificabile(campo) && campo.value !== iso) {
      const prova = campo.cloneNode(false) as HTMLInputElement
      prova.value = iso
      if (iso && (prova.value !== iso || !prova.validity.valid)) return
      const imposta = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      imposta.call(campo, iso)
      campo.dispatchEvent(new Event('input', { bubbles: true }))
      campo.dispatchEvent(new Event('change', { bubbles: true }))
    }
    chiudi()
  }

  return <dialog className="ao-scelta-data" aria-label="Scegli una data" ref={dialogo}
    onCancel={e => { e.preventDefault(); chiudi() }}
    onKeyDown={e => e.stopPropagation()}
    onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) chiudi() }}>
    <SceltaData campo={campo} scegli={scegli} chiudi={chiudi} />
  </dialog>
}
