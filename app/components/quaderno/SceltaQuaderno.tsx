'use client'

import { ArrowRight, Box, PencilRuler } from 'lucide-react'
import css from './SceltaQuaderno.module.css'

type Cambio = { pronto: boolean; apri3D: () => void }

export function SceltaQuaderno({ pronto, stato, apri2D, apri3D }: Cambio & { stato: string; apri2D: () => void }) {
  return <section className={css.scelta} aria-label="Scegli il Quaderno">
    <h3>Come vuoi lavorare?</h3>
    <div className={css.opzioni}>
      <button type="button" onClick={apri2D}>
        <PencilRuler aria-hidden="true" size={28} />
        <strong>Quaderno 2D <ArrowRight size={20} aria-hidden="true" /></strong>
        <span>Prendi appunti, disegna la pianta e aggiungi misure e foto al sopralluogo.</span>
      </button>
      <button type="button" onClick={apri3D} disabled={!pronto}>
        <Box aria-hidden="true" size={28} />
        <strong>Quaderno 3D <ArrowRight size={20} aria-hidden="true" /></strong>
        <span>Crea un disegno con nome o riapri uno dei disegni salvati nel sopralluogo.</span>
      </button>
    </div>
    <p>Puoi cambiare in qualsiasi momento. In 3D puoi importare una copia delle stanze rettangolari calibrate del foglio attivo. Usa «Disegni 3D» per passare da un disegno all’altro. Ritrovi tutti i disegni con lo stesso account su PC, tablet o telefono.</p>
    {!pronto && <p role="status">{stato || 'Apertura del sopralluogo…'}</p>}
  </section>
}

export function CambioQuaderno({ pronto, inPausa, apri3D }: Cambio & { inPausa: boolean }) {
  return <div className={css.cambio}>
    <strong>Quaderno 2D</strong>
    <button type="button" disabled={!pronto} onClick={apri3D}>
      <Box size={18} aria-hidden="true" /> {inPausa ? 'Riprendi 3D' : 'Passa al 3D'}
    </button>
  </div>
}
