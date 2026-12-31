'use client'

import { useEffect, useRef, useState } from 'react'
import { bozzaAgendaIntervento } from './interventoAgenda'
import type { AttivitaAgenda } from './utils'

export type AvvioIntervento = { bozza: AttivitaAgenda; chiudi: () => void }

export function useAgendaIntervento(utente: string | null, inAgenda: boolean, apri: () => boolean): AvvioIntervento | undefined {
  const [avvio, setAvvio] = useState<{utente:string; bozza:AttivitaAgenda} | null>(null)
  const naviga = useRef(apri)
  useEffect(()=>{ naviga.current = apri },[apri])

  useEffect(()=>{
    if (!utente) return
    let richiesta = 0
    const prepara = async (e:Event) => {
      const n = ++richiesta
      const bozza = await bozzaAgendaIntervento(utente,(e as CustomEvent<unknown>).detail).catch(()=>null)
      if (n!==richiesta) return
      if (!bozza) {
        window.alert('Impossibile preparare la bozza. Riapri l’intervento e verifica i dati.')
        return
      }
      if (naviga.current()) setAvvio({utente,bozza})
    }
    window.addEventListener('artecna:agenda-intervento',prepara)
    return ()=>{ richiesta++; window.removeEventListener('artecna:agenda-intervento',prepara) }
  },[utente])

  if (!avvio) return
  if (avvio.utente!==utente || !inAgenda) {
    setAvvio(null)
    return
  }
  return {bozza:avvio.bozza, chiudi:()=>setAvvio(null)}
}
