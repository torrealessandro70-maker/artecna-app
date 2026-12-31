'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ClientNoteCredito } from '../engines/fatture/note-credito'
import { EVENTO_QUOTE, indiceQuote, leggiQuotePersonali, type IndiceQuote } from '../engines/fatture/quotePersonali'

type StatoQuote = { indice: IndiceQuote | null; errore: boolean }
export const QuotePersonali = createContext<StatoQuote | null>(null)

// Una lettura condivisa fra i pannelli. Nessuna cache tra sessioni o aziende.
export function useQuotePersonali(client: ClientNoteCredito) {
  const condiviso = useContext(QuotePersonali)
  const [versione, setVersione] = useState(0)
  const [stato, setStato] = useState<(StatoQuote & { client: ClientNoteCredito; versione: number }) | null>(null)
  const riprova = useCallback(() => setVersione(v => v + 1), [])
  useEffect(() => {
    if (condiviso) return
    let richiesta = 0
    let timer: number | undefined
    let ultimoRientro = 0
    const leggi = () => {
      const numero = ++richiesta
      const errore = () => {
        if (numero === richiesta) setStato({ client, versione, indice: null, errore: true })
      }
      window.clearTimeout(timer)
      timer = window.setTimeout(errore, 20000)
      void leggiQuotePersonali(client).then(righe => {
        if (numero !== richiesta) return
        const indice = indiceQuote(righe)
        // Al ritorno non azzerare una bozza di addebito se nulla è cambiato.
        setStato(old => {
          if (old?.client === client && old.versione === versione && old.indice?.size === indice.size &&
              righe.every(r => old.indice?.get(r.riga_id) === r.quota)) return old
          return { client, versione, indice, errore: false }
        })
      }).catch(errore).finally(() => { if (numero === richiesta) window.clearTimeout(timer) })
    }
    const alRientro = (evento: Event) => {
      if (evento.type === 'pageshow' && !(evento as PageTransitionEvent).persisted) return
      if (evento.type !== 'online' && (document.hidden || !navigator.onLine)) return
      // Un solo giro per la sequenza visibilitychange, pageshow e focus.
      const adesso = Date.now()
      if (adesso - ultimoRientro < 1000) return
      ultimoRientro = adesso
      leggi()
    }
    window.addEventListener(EVENTO_QUOTE, riprova)
    window.addEventListener('online', alRientro)
    window.addEventListener('focus', alRientro)
    window.addEventListener('pageshow', alRientro)
    document.addEventListener('visibilitychange', alRientro)
    leggi()
    return () => {
      richiesta++
      window.clearTimeout(timer)
      window.removeEventListener(EVENTO_QUOTE, riprova)
      window.removeEventListener('online', alRientro)
      window.removeEventListener('focus', alRientro)
      window.removeEventListener('pageshow', alRientro)
      document.removeEventListener('visibilitychange', alRientro)
    }
  }, [client, versione, condiviso, riprova])
  const lettura = condiviso ?? (stato?.client === client && stato.versione === versione ? stato : null)
  return { indice: lettura?.indice ?? null, errore: !!lettura?.errore, riprova }
}
