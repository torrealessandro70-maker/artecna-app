'use client'

import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { daIndirizzo, descrivi, festivita, iniziale, italia, type Calendari, type Sito, type Zona } from './festivita'

type Contesto = { dati: Calendari; perNome: Map<string, string>; indirizzi: Map<string, Zona> }
const ContestoFestivi = createContext<Contesto>({ dati: iniziale(italia), perNome: new Map(), indirizzi: new Map() })

export function Festivi({ dati, cantieri, children }: { dati: Calendari; cantieri: readonly Sito[]; children: ReactNode }) {
  const indice = useMemo(() => {
    const perNome = new Map<string, string>(), indirizzi = new Map<string, Zona>()
    for (const c of cantieri) {
      if (!c.id) continue
      perNome.set(c.nome, perNome.has(c.nome) ? '' : c.id)
      const zona = daIndirizzo(c.indirizzo)
      if (zona) indirizzi.set(c.id, zona)
    }
    return { perNome, indirizzi }
  }, [cantieri])
  const valore = useMemo(() => ({ dati, ...indice }), [dati, indice])
  return <ContestoFestivi.Provider value={valore}>{children}</ContestoFestivi.Provider>
}

export function useFestivi(cantiereId?: string, nomeCantiere?: string, comune?: string) {
  const { dati, perNome, indirizzi } = useContext(ContestoFestivi)
  const id = cantiereId || (nomeCantiere && perNome.get(nomeCantiere)) || ''
  const locale = daIndirizzo(comune)
  const zona = (sito: string) => sito && Object.hasOwn(dati.cantieri, sito) ? dati.cantieri[sito] : indirizzi.get(sito) || locale || dati.sede
  return {
    id, luogo: descrivi(zona(id)),
    festa: (iso: string, sito = id) => festivita(iso, zona(sito), dati.extra),
  }
}
