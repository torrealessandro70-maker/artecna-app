'use client'

import { IconaApp } from '../design/IconaApp'
import type { CSSProperties } from 'react'

type Props = {
  mostraGestioneFotoSopralluogo: boolean
  setMostraGestioneFotoSopralluogo: (v: boolean) => void

  mostraFotoPreventivoSopralluogo: boolean
  setMostraFotoPreventivoSopralluogo: (v: boolean) => void

  setPopupFotoSopralluogo: (v: boolean) => void

  buttonPrimary: CSSProperties
}

export default function SopralluogoToolbar({
  mostraGestioneFotoSopralluogo,
  setMostraGestioneFotoSopralluogo,
  mostraFotoPreventivoSopralluogo,
  setMostraFotoPreventivoSopralluogo,
  setPopupFotoSopralluogo,
  buttonPrimary,
}: Props) {
  return (
    <div
      style={{
        display: 'flex',
        gap: 10,
        flexWrap: 'wrap',
        marginTop: 16,
        marginBottom: 16,
      }}
    >
      <button data-visual-action="primary"
        type="button"
        onClick={() => setPopupFotoSopralluogo(true)}
        style={{
          ...buttonPrimary,
          backgroundColor: 'var(--ao-emphasis)',
        }}
      >
        <IconaApp nome="Camera" /> Carica foto sopralluogo
      </button>

      <button data-visual-action="primary"
        type="button"
        onClick={() => {
          setMostraGestioneFotoSopralluogo(
            !mostraGestioneFotoSopralluogo
          )
          setMostraFotoPreventivoSopralluogo(false)
        }}
        style={{
          ...buttonPrimary,
          backgroundColor: 'var(--ao-emphasis)',
        }}
      >
        {mostraGestioneFotoSopralluogo
          ? 'Nascondi gestione foto'
          : <><IconaApp nome="Trash2" /> Gestisci / elimina foto</>}
      </button>

      <button data-visual-action="primary"
        type="button"
        onClick={() => {
          setMostraFotoPreventivoSopralluogo(
            !mostraFotoPreventivoSopralluogo
          )
          setMostraGestioneFotoSopralluogo(false)
        }}
        style={{
          ...buttonPrimary,
          backgroundColor: 'var(--ao-emphasis)',
        }}
      >
        {mostraFotoPreventivoSopralluogo
          ? 'Nascondi foto preventivo'
          : <><IconaApp nome="Images" /> Foto da usare nel preventivo</>}
      </button>
    </div>
  )
}