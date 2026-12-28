'use client'

import { useCallback, useEffect, useState, type ComponentType } from 'react'
import { createPortal } from 'react-dom'
import { CircleHelp } from 'lucide-react'

export type Area = 'agenda' | 'attivita' | 'rapportini' | 'sopralluoghi' | 'quaderno' | 'preventivi'
export type Origine = { area?: Area; contesto?: string }
export type Richiesta = Origine & { origine: HTMLButtonElement }
type Props = Richiesta & { chiudi: () => void }

const areaPerTitolo: Record<string, Area | undefined> = {
  Agenda: 'agenda', Attività: 'attivita', Rapportini: 'rapportini',
  Sopralluoghi: 'sopralluoghi', Quaderno: 'quaderno', 'Crea preventivo': 'preventivi',
}
const evento = 'artecna-apri-guida'

export default function PulsanteGuida({ area, contesto }: Origine) {
  return <button type="button" className="ao-guida-apri" aria-label="Guida della pagina"
    aria-haspopup="dialog" title="Guida della pagina" onClick={e => {
      e.stopPropagation()
      window.dispatchEvent(new CustomEvent<Richiesta>(evento, {
        detail: { area, contesto, origine: e.currentTarget },
      }))
    }}>
    <CircleHelp size={20} aria-hidden="true" /><span>Guida</span>
  </button>
}

// Un solo punto di montaggio, anche se il percorso attraversa più finestre.
export function GuidaBarra({ titolo }: { titolo: string }) {
  const [richiesta, apri] = useState<Richiesta | null>(null)
  const [Pannello, carica] = useState<ComponentType<Props> | null>(null)
  const [errore, segnala] = useState(false)
  const [sessione, incrementa] = useState(0)
  const chiudi = useCallback(() => apri(null), [])
  const area = areaPerTitolo[titolo]

  useEffect(() => {
    const mostra = (e: Event) => {
      const origine = (e as CustomEvent<Richiesta>).detail
      incrementa(n => n + 1)
      apri(origine)
      segnala(false)
      void import('./Guida').then(m => carica(() => m.default)).catch(() => segnala(true))
    }
    window.addEventListener(evento, mostra)
    return () => window.removeEventListener(evento, mostra)
  }, [])

  return <>
    <PulsanteGuida area={area} />
    {richiesta && createPortal(Pannello
      ? <Pannello key={sessione} {...richiesta} chiudi={chiudi} />
      : <div className="ao-guida-caricamento" role="status">
          {errore ? 'Guida non disponibile. Controlla la rete e riprova.' : 'Apertura guida…'}
          <button type="button" onClick={() => apri(null)}>Chiudi</button>
        </div>, document.body)}
  </>
}
