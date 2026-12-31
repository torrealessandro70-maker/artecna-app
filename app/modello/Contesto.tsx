'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { neutra, type Intestazione } from './tipi'
import { intestazione, leggiRegistro, propria, type Impresa, type Registro, type Scrittura } from './registro'

type Gestione = {
  attuale: Intestazione
  originale: boolean
  registro: Registro | null
  errore: boolean
  aggiorna: () => Promise<void>
  salva: (s: Scrittura) => Promise<void>
}
const Contesto = createContext<Gestione | null>(null)
export function useIntestazione() { return useContext(Contesto)?.attuale ?? neutra }
export function useGestione() { return useContext(Contesto) }

export default function ModelloAziendale({db,account,chiave,titolare,children}: Impresa & {db:SupabaseClient;children:ReactNode}) {
  const impresa = useMemo(() => ({account,chiave,titolare}),[account,chiave,titolare])
  const [registro, mostra] = useState<Registro | null>(null)
  const [errore, avvisa] = useState(false)
  const numero = useRef(0)
  const corrente = useRef<Registro | null>(null)
  const scrittura = useRef(false)
  const aggiorna = useCallback(async () => {
    if (scrittura.current) return
    const id = ++numero.current
    try {
      const letto = await leggiRegistro(db, impresa, corrente.current?.versione)
      if (numero.current !== id) return
      if (letto) {
        corrente.current = letto
        mostra(letto)
      }
      avvisa(false)
    } catch {
      if (id === numero.current) avvisa(true)
    }
  },[db,impresa])

  const salva = useCallback(async (s: Scrittura) => {
    if (scrittura.current || !corrente.current) throw Error('Attendi il caricamento del modello.')
    scrittura.current = true
    ++numero.current
    try {
      const r = await leggiRegistro(db, impresa, undefined, s)
      if (!r) throw Error('Salvataggio non confermato. Riapri il modello.')
      corrente.current = r
      mostra(r)
      avvisa(false)
    } finally { scrittura.current = false }
  },[db,impresa])

  useEffect(() => {
    let attivo = true
    const invalida = () => { numero.current++ }
    const controlla = () => { if (attivo && !document.hidden) void aggiorna() }
    queueMicrotask(() => { if (attivo) void aggiorna() })
    document.addEventListener('visibilitychange', controlla)
    window.addEventListener('online', controlla)
    const timer = window.setInterval(controlla,120000)
    return () => {
      attivo = false
      invalida()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', controlla)
      window.removeEventListener('online', controlla)
    }
  },[aggiorna])

  const valore = useMemo(() => ({ attuale:intestazione(impresa,registro), originale:propria(impresa),
    registro, errore, aggiorna, salva }),[impresa,registro,errore,aggiorna,salva])
  if (!registro && !errore) return <div role="status">Caricamento intestazione aziendale…</div>
  return <Contesto.Provider value={valore}>
    {errore && <div role="alert" style={{padding:10,background:'var(--ao-surface, white)',color:'var(--ao-text, #173858)'}}>
      Intestazione aziendale da verificare. Prima di stampare aggiorna il modello.{' '}
      <button type="button" onClick={()=>void aggiorna()}>Riprova</button>
    </div>}
    {children}
  </Contesto.Provider>
}
