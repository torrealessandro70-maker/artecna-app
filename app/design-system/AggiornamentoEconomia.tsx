'use client'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { EVENTO_FATTURE_AGGIORNATE } from '../engines/contabilita-ditta/modificaFattura'
import { statoLetture } from './lettureEconomia'
import type { Fonti } from '../engines/contabilita-ditta/riepilogo'
import type { ExtraM1 } from '../engines/contabilita-ditta/contabilitaGenerale'

const Contesto = createContext<{ revisione: number; aggiorna: () => void } | null>(null)
export const useAggiornamento = () => useContext(Contesto)

export function AggiornamentoEconomia({ children }: { children: ReactNode }) {
  const [revisione, setRevisione] = useState(0)
  const aggiorna = useCallback(() => setRevisione(n => n + 1), [])
  const valore = useMemo(() => ({ revisione, aggiorna }), [revisione, aggiorna])
  useEffect(() => {
    const eventi = ['online', EVENTO_FATTURE_AGGIORNATE, 'artecna-incassi-lordi-aggiornati',
      'artecna-clienti-incassi-aggiornati', 'artecna-fornitori-pagamenti-aggiornati', 'artecna-storico-incassi-aggiornato']
    eventi.forEach(e => window.addEventListener(e, aggiorna))
    return () => eventi.forEach(e => window.removeEventListener(e, aggiorna))
  }, [aggiorna])
  return <Contesto.Provider value={valore}>{children}</Contesto.Provider>
}

export function StatoAggiornamento({ fonti, extra, attesaIncassi, erroreIncassi }: {
  fonti: Fonti; extra: ExtraM1; attesaIncassi: boolean; erroreIncassi: boolean
}) {
  const comando = useAggiornamento()
  const { attesa, problemi } = statoLetture(fonti, extra, attesaIncassi, erroreIncassi)
  const [ora, setOra] = useState('')
  const pronto = !attesa.length && !problemi.length
  useEffect(() => {
    if (!pronto) return
    const id = window.setTimeout(() => setOra(new Date().toLocaleTimeString('it-IT')), 0)
    return () => window.clearTimeout(id)
  }, [pronto, fonti, extra, comando?.revisione])
  if (!comando) return null
  return <div className="ds-aggiorna-economia">
    <button type="button" onClick={comando.aggiorna}><RefreshCw size={16} aria-hidden="true"/>Aggiorna dati</button>
    <div role="status" aria-live="polite">
      {attesa.length > 0 && <span>Caricamento di {attesa.join(', ')}… </span>}
      {problemi.length > 0 && <span>{problemi.length > 4
        ? 'Più registri non sono raggiungibili. Controlla la connessione e premi Aggiorna dati.'
        : 'Lettura incompleta per ' + problemi.join(', ') + '. Premi Aggiorna dati.'}</span>}
      {pronto && ora && <span>Dati aggiornati alle {ora}</span>}
    </div>
  </div>
}
