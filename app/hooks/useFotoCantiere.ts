'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type SetStateAction } from 'react'
import { supabase } from '../../lib/supabaseClient'
import type { FotoCantiere } from '../types'
import { leggiIndiceFoto, type AmbitoFoto } from '../engines/photo-storage/lettura'
import { conAnteprimeStoriche } from '../engines/photo-storage/anteprimeStoriche'

export type StatoFoto = 'inattivo' | 'caricamento' | 'pronto' | 'errore'
type Elenco = { ambito: AmbitoFoto; stato: StatoFoto; foto: FotoCantiere[] }
const vuoto: FotoCantiere[] = []

export function useFotoCantiere(rapportini: boolean, id?: string, nomeUnivoco?: string) {
  const ambito = useMemo<AmbitoFoto | null>(() => {
    if (rapportini) return { tipo: 'rapportini' }
    return id ? { tipo: 'cantiere', id, nomeUnivoco } : null
  }, [rapportini, id, nomeUnivoco])
  const [elenco, setElenco] = useState<Elenco | null>(null)
  const corrente = useRef<AmbitoFoto | null>(null)
  const richiesta = useRef<AbortController | null>(null)

  const caricaFotoCantiere = useCallback(async () => {
    if (!ambito || corrente.current !== ambito) return
    richiesta.current?.abort()
    const controller = new AbortController()
    richiesta.current = controller
    setElenco(prev => ({ ambito, stato: 'caricamento', foto: prev?.ambito === ambito ? prev.foto : vuoto }))
    try {
      const elencoFoto = await leggiIndiceFoto(supabase, ambito, controller.signal)
      const foto = ambito.tipo === 'cantiere'
        ? await conAnteprimeStoriche(supabase, elencoFoto, ambito.id, controller.signal)
        : elencoFoto
      if (!controller.signal.aborted) setElenco({ ambito, stato: 'pronto', foto })
    } catch {
      if (controller.signal.aborted) return
      controller.abort()
      setElenco(prev => prev?.ambito === ambito ? { ...prev, stato: 'errore' } : prev)
    } finally {
      if (richiesta.current === controller) richiesta.current = null
    }
  }, [ambito])

  useEffect(() => {
    if (ambito?.tipo !== 'cantiere') return
    const aggiorna = () => void caricaFotoCantiere()
    window.addEventListener('artecna-anteprime-storiche', aggiorna)
    return () => window.removeEventListener('artecna-anteprime-storiche', aggiorna)
  }, [ambito, caricaFotoCantiere])

  useEffect(() => {
    corrente.current = ambito
    // Ignora i montaggi già superati prima di avviare una lettura.
    let attivo = true
    queueMicrotask(() => {
      if (!attivo) return
      if (ambito) void caricaFotoCantiere()
      else setElenco(null)
    })
    return () => {
      attivo = false
      corrente.current = null
      richiesta.current?.abort()
    }
  }, [ambito, caricaFotoCantiere])

  const setFotoCantiere = useCallback((azione: SetStateAction<FotoCantiere[]>) => {
    setElenco(prev => prev && prev.ambito === ambito ? {
      ...prev, foto: typeof azione === 'function' ? azione(prev.foto) : azione,
    } : prev)
  }, [ambito])

  const attuale = elenco?.ambito === ambito ? elenco : null
  const statoFoto: StatoFoto = !ambito ? 'inattivo' : attuale?.stato ?? 'caricamento'
  return { fotoCantiere: attuale?.foto ?? vuoto, setFotoCantiere, statoFoto, caricaFotoCantiere }
}
