'use client'

import { useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { leggiFonteQuadernoPreventivo, type FonteQuadernoPreventivo } from '../engines/preventivo-generation/fonte-quaderno'
import QuadernoProgettiPanel from './QuadernoProgettiPanel'
import VistaOperativa from './VistaOperativa'

export type { FonteQuadernoPreventivo }

type Props = {
  progettoId?: string | null
  onSviluppa: (fonte: FonteQuadernoPreventivo) => void
  onChiudi: () => void
}

export default function QuadernoPreventivoPanel({ progettoId, onSviluppa, onChiudi }: Props) {
  const [selezionato, setSelezionato] = useState<{ id: string; titolo: string } | null>(null)
  const [creazione, setCreazione] = useState(false)
  const aperto = progettoId || selezionato?.id
  const attivo = useRef<string | undefined>(undefined)
  useEffect(() => {
    attivo.current = aperto
    return () => { attivo.current = undefined }
  }, [aperto])

  if (aperto) {
    const sviluppa = async (versione: string, invariato: () => boolean) => {
      const fonte = await leggiFonteQuadernoPreventivo(supabase, aperto, versione, () => attivo.current === aperto && invariato())
      if (attivo.current === aperto) onSviluppa(fonte)
    }
    return <QuadernoProgettiPanel key={aperto} supabase={supabase} attivo buttonPrimary={{}} buttonSecondary={{}}
      progettoInizialeId={aperto} onChiudi={progettoId ? onChiudi : () => setSelezionato(null)}
      preventivo={{ tipo: 'nuovo', titolo: selezionato?.titolo || 'Crea preventivo', ritornoArchivio: !progettoId, onSviluppaPreventivo: sviluppa }} />
  }

  return <VistaOperativa icona="NotebookPen" titolo="Preventivo da Quaderno" contesto="Strumenti · Crea preventivo"
    etichettaRitorno="Torna a Crea preventivo" onChiudi={onChiudi} occupata={creazione}>
    <div className="qw-surface field-owner">
      <p>Apri un Quaderno o creane uno. Scrivi negli appunti le lavorazioni e le misure, poi scegli «Salva e vai al preventivo».</p>
      <QuadernoProgettiPanel supabase={supabase} attivo buttonPrimary={{}} buttonSecondary={{}}
        selezione={{ modalita: 'apri', collegati: [], disabled: creazione, onCreazione: setCreazione, onSeleziona: setSelezionato }} />
    </div>
  </VistaOperativa>
}
