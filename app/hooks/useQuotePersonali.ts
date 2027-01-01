'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ClientNoteCredito } from '../engines/fatture/note-credito'
import { EVENTO_QUOTE, indiceQuote, leggiQuotePersonali, leggiScontiMateriali, stessoIndice, type IndiceQuote } from '../engines/fatture/quotePersonali'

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
    // Il confronto degli XML è più costoso della lettura delle percentuali.
    // Condividi anche la promessa in corso solo nei rientri ravvicinati.
    let sconti: ReturnType<typeof leggiScontiMateriali> | undefined
    let scadenzaSconti = 0
    const leggi = (forzaSconti = false) => {
      const numero = ++richiesta
      const errore = () => {
        if (numero !== richiesta) return
        sconti = undefined
        setStato({ client, versione, indice: null, errore: true })
      }
      window.clearTimeout(timer)
      timer = window.setTimeout(errore, 20000)
      const quote = leggiQuotePersonali(client)
      const adesso = Date.now()
      if (!sconti || forzaSconti || adesso >= scadenzaSconti) {
        sconti = leggiScontiMateriali(client)
        scadenzaSconti = adesso + 60000
      }
      void Promise.all([quote, sconti]).then(([righe, scontate]) => {
        if (numero !== richiesta) return
        const indice = indiceQuote(righe, scontate)
        // Al ritorno non azzerare una bozza di addebito se nulla è cambiato.
        setStato(old => {
          if (old?.client === client && old.versione === versione && old.indice && stessoIndice(old.indice, indice)) return old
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
      leggi(evento.type === 'online')
    }
    window.addEventListener(EVENTO_QUOTE, riprova)
    window.addEventListener('artecna:rettifiche-fornitori', riprova)
    window.addEventListener('online', alRientro)
    window.addEventListener('focus', alRientro)
    window.addEventListener('pageshow', alRientro)
    document.addEventListener('visibilitychange', alRientro)
    leggi()
    return () => {
      richiesta++
      window.clearTimeout(timer)
      window.removeEventListener(EVENTO_QUOTE, riprova)
      window.removeEventListener('artecna:rettifiche-fornitori', riprova)
      window.removeEventListener('online', alRientro)
      window.removeEventListener('focus', alRientro)
      window.removeEventListener('pageshow', alRientro)
      document.removeEventListener('visibilitychange', alRientro)
    }
  }, [client, versione, condiviso, riprova])
  const lettura = condiviso ?? (stato?.client === client && stato.versione === versione ? stato : null)
  return { indice: lettura?.indice ?? null, errore: !!lettura?.errore, riprova }
}
