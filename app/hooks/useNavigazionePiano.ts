'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAvvisoModulo, useModulo } from '../components/avvio/ModuliAbbonamento'

// Home, Registro e la selezione multipla usano nomi diversi per la stessa destinazione.
export function moduloPagina(id: string) {
  if (id.startsWith('pagamenti-')) return 'pagamenti'
  if (id.startsWith('operai-') || id === 'timbrature') return 'operai'
  if (id === 'preventivi' || id === 'interventi' || id === 'manutenzioni') return 'registro'
  return id
}

const archivio = 'artecna_pagine_aperte'
function pagineSalvate(): string[] {
  try {
    const elenco: unknown = JSON.parse(localStorage.getItem(archivio) || '[]')
    return Array.isArray(elenco) ? elenco.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function useNavigazionePiano() {
  const incluso = useModulo()
  const avvisa = useAvvisoModulo()
  const consentita = useCallback((pagina: string) => incluso(moduloPagina(pagina)), [incluso])
  const [sezioneAttiva, apri] = useState('home')
  const [registroTab, scheda] = useState('cantieri')
  const [pagineAperte, aggiorna] = useState(() => pagineSalvate().filter(consentita))
  const iniziali = useRef(pagineAperte)
  const corrente = useRef({ incluso, avvisa })

  // Anche l'assistente vocale e gli eventi registrati prima di un cambio
  // di abbonamento devono leggere i permessi più recenti.
  useLayoutEffect(() => {
    corrente.current = { incluso, avvisa }
  }, [incluso, avvisa])

  const richiedi = useCallback((id: string) => {
    const modulo = moduloPagina(id)
    if (corrente.current.incluso(modulo)) return true
    corrente.current.avvisa(modulo)
    return false
  }, [])

  const setSezioneAttiva = useCallback((id: string) => {
    if (!richiedi(id)) return
    const { incluso } = corrente.current
    scheda(tab => incluso(moduloPagina(tab)) ? tab : 'cantieri')
    apri(id)
  }, [richiedi])

  const setRegistroTab = useCallback((id: string) => {
    if (richiedi(id)) scheda(id)
  }, [richiedi])

  // Un editor già aperto può essere completato. Dopo averlo chiuso non si
  // riapre né dal menu né dalle preferenze di un altro account sullo stesso PC.
  const setPagineAperte = useCallback((modifica: (prima: string[]) => string[]) => {
    const { incluso } = corrente.current
    aggiorna(prima => modifica(prima).filter(id => prima.includes(id) || incluso(moduloPagina(id))))
  }, [])
  useEffect(() => {
    if (pagineAperte === iniziali.current) return
    try {
      localStorage.setItem(archivio, JSON.stringify(pagineAperte))
    } catch { /* La selezione resta disponibile nella sessione. */ }
  }, [pagineAperte])

  return { consentita, richiedi, sezioneAttiva, setSezioneAttiva, registroTab, setRegistroTab, pagineAperte, setPagineAperte }
}
