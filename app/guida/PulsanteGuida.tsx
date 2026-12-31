'use client'

import { useCallback, useEffect, useState, type ComponentType } from 'react'
import { createPortal } from 'react-dom'
import { CircleHelp } from 'lucide-react'

export type Area = 'agenda' | 'attivita' | 'rapportini' | 'sopralluoghi' | 'quaderno' | 'preventivi' | 'cantieri' | 'varianti' | 'sal' | 'pos' | 'pimus' | 'fattureFornitori'
export type Origine = { area?: Area; contesto?: string }
export type Richiesta = Origine & { origine: HTMLButtonElement }
type Props = Richiesta & { chiudi: () => void }

const areaPerTitolo: Record<string, Area | undefined> = {
  Agenda: 'agenda', Attività: 'attivita', Rapportini: 'rapportini',
  Sopralluoghi: 'sopralluoghi', Quaderno: 'quaderno', 'Crea preventivo': 'preventivi',
  'Crea POS': 'pos', 'Crea PiMUS': 'pimus',
}
const evento = 'artecna-apri-guida'

// Nel SAL reale il blur di una cella modificata invia la riga al server.
// I comandi della guida lasciano il focus all'editor fino a una scelta esplicita.
function bozzaSalAttiva() {
  return document.activeElement?.hasAttribute('data-guida-sal-bozza')
}
export function mantieniBozzaSal(e: {preventDefault: () => void}) {
  if (bozzaSalAttiva()) e.preventDefault()
}

export default function PulsanteGuida({ area, contesto }: Origine) {
  return <button type="button" className="ao-guida-apri" aria-label="Guida della pagina"
    onPointerDown={mantieniBozzaSal} onMouseDown={mantieniBozzaSal}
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
  const area = titolo.startsWith('Cantieri · ') ? 'cantieri' : areaPerTitolo[titolo]
  const [avviso, avvisa] = useState(false)

  useEffect(() => {
    let timer = 0
    const nascondi = () => avvisa(false)
    const mostra = (e: Event) => {
      window.clearTimeout(timer)
      if (bozzaSalAttiva()) {
        avvisa(true)
        timer = window.setTimeout(nascondi, 7500)
        return
      }
      nascondi()
      const origine = (e as CustomEvent<Richiesta>).detail
      incrementa(n => n + 1)
      apri(origine)
      segnala(false)
      void import('./Guida').then(m => carica(() => m.default)).catch(() => segnala(true))
    }
    window.addEventListener(evento, mostra)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener(evento, mostra)
    }
  }, [])

  return <>
    <PulsanteGuida area={area} />
    {avviso && createPortal(<div className="ao-guida-caricamento ao-guida-bozza" role="status">
      Modifica SAL in sospeso. Uscire dalla cella avvia il salvataggio. Verifica la modifica o ripristina il valore iniziale prima di aprire la guida.
    </div>, document.body)}
    {richiesta && createPortal(Pannello
      ? <Pannello key={sessione} {...richiesta} chiudi={chiudi} />
      : <div className="ao-guida-caricamento" role="status">
          {errore ? 'Guida non disponibile. Controlla la rete e riprova.' : 'Apertura guida…'}
          <button type="button" onClick={() => apri(null)}>Chiudi</button>
        </div>, document.body)}
  </>
}
