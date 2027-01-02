'use client'

import { useEffect, useRef, useState } from 'react'
import { bozzaAgendaIntervento, bozzaAgendaManutenzione, type DatiInterventoAgenda } from './interventoAgenda'
import type { PianoManutenzione } from '../../engines/interventi/manutenzioni'
import type { AttivitaAgenda } from './utils'

export type AvvioRegistro = { bozza: AttivitaAgenda; chiudi: () => void }
export type DestinazioneManutenzione = { id: string; scadenza?: string; chiudi: () => void }

// Passaggio diretto tra le due viste. Nessun dato del cliente in URL o storage.
export function useAgendaRegistro(utente: string | null, area: string, apriAgenda: () => boolean) {
  const [avvio, setAvvio] = useState<{utente:string; bozza:AttivitaAgenda} | null>(null)
  const [piano, setPiano] = useState<{utente:string; id:string; scadenza?:string} | null>(null)
  const richiesta = useRef(0)
  useEffect(()=>()=>{ richiesta.current++ },[utente,area])

  async function prepara(crea: (user:string)=>Promise<AttivitaAgenda | null>) {
    if (!utente) return
    const n = ++richiesta.current
    const bozza = await crea(utente).catch(()=>null)
    if (n!==richiesta.current) return
    if (!bozza) {
      window.alert('Impossibile preparare la bozza. Riapri la scheda e verifica i dati.')
      return
    }
    if (apriAgenda()) setAvvio({utente,bozza})
  }

  if (avvio && (avvio.utente!==utente || area!=='agenda')) setAvvio(null)
  if (piano && (piano.utente!==utente || area!=='manutenzioni')) setPiano(null)
  return {
    avvio: avvio ? {bozza:avvio.bozza, chiudi:()=>setAvvio(null)} : undefined,
    daIntervento: (d:DatiInterventoAgenda)=>prepara(user=>bozzaAgendaIntervento(user,d)),
    daManutenzione: (p:PianoManutenzione)=>prepara(user=>bozzaAgendaManutenzione(user,p)),
    seleziona: (id:string, scadenza?:string)=>{ if (utente) setPiano({utente,id,scadenza}) },
    destinazione: piano ? {id:piano.id, scadenza:piano.scadenza, chiudi:()=>setPiano(null)} : undefined,
  }
}
