'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'

// Per i documenti storici l'XML è la fonte del tipo fiscale (incluse le TD04).
// La vista restituisce solo il tipo documento ricavato dal server, mai i file originali.
const campi = 'id,fornitore,numero_fattura,data_fattura,tipo_documento,importo_totale,nome_file,stato,created_at,tipo_xml'

async function leggiRegistro(controller: AbortController) {
  const passo = 500
  const ids = new Set<string>()
  const fatture = []
  let totale: number | null = null
  for (;;) {
    const da: number = fatture.length
    const limite = setTimeout(() => controller.abort(), 25000)
    try {
      const { data, error, count } = await supabase.from('artecna_fornitori_sintesi_v1')
        .select(campi, da === 0 ? { count: 'exact' } : {})
        .order('created_at', { ascending: false }).order('id', { ascending: false })
        .range(da, da + passo - 1).abortSignal(controller.signal)
      if (controller.signal.aborted || error || !Array.isArray(data)) throw Error('Lettura non riuscita')
      if (da === 0) totale = count
      for (const f of data) {
        if (!f.id || ids.has(f.id)) throw Error('Registro cambiato durante la lettura')
        ids.add(f.id)
        fatture.push(f)
      }
      if (totale === null ? data.length < passo : fatture.length === totale) return fatture
      if (!data.length || (totale !== null && fatture.length > totale)) throw Error('Lettura incompleta')
    } finally {
      clearTimeout(limite)
    }
  }
}

type Richiesta = { controller: AbortController; esito: Promise<boolean> }
type Motivo = 'avvio' | 'ingresso' | 'ricarica' | 'scrittura'
export type StatoRegistroFornitori = 'caricamento' | 'pronto' | 'errore'

export function useRegistroFornitori() {
  const [fattureFornitori, setFatture] = useState<Awaited<ReturnType<typeof leggiRegistro>>>([])
  const [statoRegistroFornitori, setStato] = useState<StatoRegistroFornitori>('caricamento')
  const attiva = useRef<Richiesta | null>(null)
  const ultimoElenco = useRef(0)

  useEffect(() => () => {
    attiva.current?.controller.abort()
    attiva.current = null
  }, [])

  const aggiornaRegistroFornitori = useCallback((motivo: Motivo = 'ricarica') => {
    // All'apertura condividi la lettura iniziale. Dopo un salvataggio rileggi i dati dal server.
    if (attiva.current) {
      if (motivo !== 'scrittura') return attiva.current.esito
      attiva.current.controller.abort()
    } else if (motivo === 'ingresso' && Date.now() - ultimoElenco.current < 60000) {
      return Promise.resolve(true)
    }
    const controller = new AbortController()
    setStato('caricamento')
    const esito = leggiRegistro(controller).then(fatture => {
      if (attiva.current?.controller !== controller) return false
      setFatture(fatture)
      ultimoElenco.current = fatture.length ? Date.now() : 0
      setStato('pronto')
      return true
    }).catch(() => {
      if (attiva.current?.controller === controller) {
        ultimoElenco.current = 0
        setStato('errore')
      }
      return false
    }).finally(() => {
      if (attiva.current?.controller === controller) attiva.current = null
    })
    attiva.current = { controller, esito }
    return esito
  }, [])

  return { fattureFornitori, statoRegistroFornitori, aggiornaRegistroFornitori }
}
