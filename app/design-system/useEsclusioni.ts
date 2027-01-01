'use client'

import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ClientLettura } from '../engines/contabilita-ditta/lettura'
import type { ArchivioIva } from '../engines/contabilita-ditta/prospettoIva'
import { EVENTO_QUOTE } from '../engines/fatture/quotePersonali'
import { QuotePersonali } from '../hooks/useQuotePersonali'
import type { Modello } from './contratti'
import { leggiEsclusioni } from './leggiEsclusioni'
import type { Esclusioni } from './risultatoImpresa'

export function useEsclusioni(client: ClientLettura | undefined, quadro: Modello['fornitori'],
  iva: ArchivioIva, identita: string) {
  const condiviso = useContext(QuotePersonali)
  const [versione, aggiorna] = useState(0)
  const riprovaQuote = useCallback(() => aggiorna(v => v + 1), [])
  const lettura = useMemo(() => ({ client, quadro, iva, identita, versione, condiviso }),
    [client, quadro, iva, identita, versione, condiviso])
  const [stato, salva] = useState<{ lettura: typeof lettura; dati: Esclusioni | null }>()
  useEffect(() => {
    window.addEventListener(EVENTO_QUOTE, riprovaQuote)
    // Una modifica sul telefono può cambiare IVA o quantità trasferita
    // lasciando invariata la percentuale ditta. Accorpa i rientri ravvicinati.
    let ultimo = Date.now()
    const rientro = (e: Event) => {
      if (e.type === 'pageshow' && !(e as PageTransitionEvent).persisted) return
      if (document.hidden || !navigator.onLine || (e.type !== 'online' && Date.now() - ultimo < 60000)) return
      ultimo = Date.now()
      riprovaQuote()
    }
    const eventi = ['online', 'focus', 'pageshow']
    eventi.forEach(nome => window.addEventListener(nome, rientro))
    document.addEventListener('visibilitychange', rientro)
    return () => {
      window.removeEventListener(EVENTO_QUOTE, riprovaQuote)
      eventi.forEach(nome => window.removeEventListener(nome, rientro))
      document.removeEventListener('visibilitychange', rientro)
    }
  }, [riprovaQuote])
  useEffect(() => {
    if (!lettura.identita || (lettura.condiviso && !lettura.condiviso.indice && !lettura.condiviso.errore)) return
    const richiesta = new AbortController()
    const { signal } = richiesta
    const timer = window.setTimeout(() => {
      richiesta.abort()
      salva({ lettura, dati: null })
    }, 20000)
    void leggiEsclusioni(lettura.client, lettura.quadro, lettura.iva, signal).then(
      dati => { if (!signal.aborted) salva({ lettura, dati }) },
      () => { if (!signal.aborted) salva({ lettura, dati: null }) },
    ).finally(() => window.clearTimeout(timer))
    return () => { richiesta.abort(); window.clearTimeout(timer) }
  }, [lettura])
  const corrente = stato?.lettura === lettura ? stato : undefined
  return { esclusioni: corrente?.dati ?? null, erroreQuote: corrente?.dati === null, riprovaQuote }
}
