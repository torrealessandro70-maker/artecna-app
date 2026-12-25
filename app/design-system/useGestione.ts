'use client'
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { letturaEntro } from './lettureEconomia'
import { impreseContabili } from '../engines/contabilita-ditta/incassiImpresa'
import type { ClientLettura } from '../engines/contabilita-ditta/lettura'
import type { Periodo } from '../engines/contabilita-ditta/riepilogo'
import type { HomeSnapshot } from '../home/data'
import { indicizza, registro, type Cantiere } from '../home/registroBluenext'
import { totaliGestionali, type LetturaGestione } from './totaliGestionali'
import type { Modello } from './contratti'

export const CantieriGestione = createContext<Cantiere[]>([])
type ArchivioLetto = {
  client: ClientLettura
  autore: string
  origine: HomeSnapshot['fonti']
  dati?: Omit<LetturaGestione, 'cantieri'>
  errore?: string
}

// Il medesimo archivio privato di Fatture e acconti. Nessuna importazione o scrittura.
export function useGestione(client: ClientLettura | undefined, snapshot: HomeSnapshot, periodo: Periodo,
  modello: Modello, letturaGestione?: LetturaGestione) {
  const { fonti, incassi, extra } = snapshot
  const cantieri = useContext(CantieriGestione)
  const [letto, setLetto] = useState<ArchivioLetto>()
  const autore = incassi?.autore
  const attivo = fonti.fatture_emesse.stato === 'pronta' && !fonti.fatture_emesse.limite
  useEffect(() => {
    if (letturaGestione || !attivo || !client?.rpc || !autore) return
    const origine = { client, autore, origine: fonti }
    const lettore = { rpc: client.rpc.bind(client) }
    let valido = true
    async function carica() {
      const imprese = await impreseContabili(lettore)
      if (imprese.length !== 1) throw Error()
      const impresa = imprese[0].id
      const { archivio } = await registro(lettore, origine.autore, impresa)
      const docs = await indicizza(archivio)
      return { impresa, archivio, docs }
    }
    void letturaEntro(carica(), 15000).then(dati => {
      if (valido) setLetto({ ...origine, dati })
    }).catch(() => {
      if (valido) setLetto({ ...origine, errore: 'Storico di fatture e acconti non disponibile. Aggiorna le letture della ditta.' })
    })
    return () => { valido = false }
  }, [attivo, autore, client, fonti, letturaGestione])
  return useMemo(() => {
    const corrente = letto && letto.client === client && letto.autore === autore && letto.origine === fonti ? letto : undefined
    const dati = letturaGestione ?? (corrente?.dati && { ...corrente.dati, cantieri })
    const errore = incassi?.errore || corrente?.errore
    if (!dati || !modello.incassiClienti || !attivo || errore) {
      const inAttesa = !errore && (fonti.fatture_emesse.stato === 'caricamento' ||
        (attivo && !!client?.rpc && (!autore || !corrente || !incassi?.dati)))
      return { gestione: null, caricamento: inAttesa, messaggio: errore || (inAttesa ? 'Aggiornamento delle letture…' : 'Fatture e acconti non disponibili. Verifica le fonti della ditta.') }
    }
    try {
      if (extra.spese?.archivio && extra.spese.archivio.impresa !== dati.impresa) throw Error('Impresa del registro spese da verificare.')
      const gestione = totaliGestionali(dati, { fonti, incassi, extra, fotografia: '' }, periodo, modello)
      return { gestione, caricamento: false, messaggio: dati.archivio.fonti.length ? '' : 'Storico assente. Il totale comprende solo gli incassi sulle fatture registrate.' }
    } catch (e) {
      return { gestione: null, caricamento: false, messaggio: e instanceof Error ? e.message : 'Aggiorna le fonti della ditta.' }
    }
  }, [letto, client, autore, attivo, cantieri, fonti, incassi, extra, periodo, modello, letturaGestione])
}
