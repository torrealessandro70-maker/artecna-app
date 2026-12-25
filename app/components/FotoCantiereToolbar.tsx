'use client'

import { IconaApp } from '../design/IconaApp'
import { useRef, type CSSProperties, type ChangeEvent } from 'react'

type Props = {
  contestuale?: boolean
  caricaFotoDaInput: (e: ChangeEvent<HTMLInputElement>) => void
  cameraFotoCantiereAttiva: boolean
  setCameraFotoCantiereAttiva: (v: boolean) => void
  rilevaPosizioneFoto: () => void | Promise<void>
  fotoDaCaricare: string[]
  categoriaFoto: string
  setCategoriaFotoDaSalvare: (v: string) => void
  setPopupCategoriaFotoCantiere: (v: boolean) => void
  esportaPdfFotoCantiere: () => void | Promise<void>
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
}

export default function FotoCantiereToolbar({
  contestuale = false,
  caricaFotoDaInput,
  cameraFotoCantiereAttiva,
  setCameraFotoCantiereAttiva,
  rilevaPosizioneFoto,
  fotoDaCaricare,
  categoriaFoto,
  setCategoriaFotoDaSalvare,
  setPopupCategoriaFotoCantiere,
  esportaPdfFotoCantiere,
  buttonPrimary,
  buttonSecondary,
}: Props) {
  const selezioneFileRef = useRef<HTMLInputElement>(null)
  const fotocameraNativaRef = useRef<HTMLInputElement>(null)

  return (
    <>
      <h3 style={{ marginTop: 0 }}>{contestuale ? 'Foto del cantiere' : <><IconaApp nome="Camera" /> Foto cantiere</>}</h3>
      <p style={{ fontSize: 14, color: 'var(--ao-muted)', margin: '0 0 14px' }}>
        Per aggiungere nuove foto o aprire gli originali, usa il PC con la cartella collegata in Impostazioni → Backup foto.
        Sugli altri dispositivi puoi consultare le anteprime.
      </p>

      <div
        style={{
          display: 'flex',
          gap: 10,
          flexWrap: 'wrap',
          marginBottom: 12,
          alignItems: 'center',
        }}
      >
        <input
          ref={fotocameraNativaRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={caricaFotoDaInput}
          style={{ display: 'none' }}
        />

        <button data-visual-action="primary"
          type="button"
          onClick={() => fotocameraNativaRef.current?.click()}
          style={buttonPrimary}
        >
          <IconaApp nome="Camera" /> Scatta con fotocamera
        </button>

        {contestuale ? (
          <>
            <input ref={selezioneFileRef} type="file" accept="image/*" multiple
              onChange={caricaFotoDaInput} style={{ display: 'none' }} />
            <button data-visual-action="primary" type="button" onClick={() => selezioneFileRef.current?.click()}
              style={{ ...buttonPrimary, minHeight: 44 }}>
              <IconaApp nome="Plus" /> Aggiungi foto
            </button>
          </>
        ) : (
        <label style={{ ...buttonSecondary, cursor: 'pointer' }}>
          <IconaApp nome="Images" /> Scegli dalla galleria
          <input
          type="file"
          accept="image/*"
          multiple
          onChange={caricaFotoDaInput}
            style={{ display: 'none' }}
          />
        </label>
        )}

        <button
          type="button"
          onClick={() =>
            setCameraFotoCantiereAttiva(!cameraFotoCantiereAttiva)
          }
          style={buttonSecondary}
        >
          {cameraFotoCantiereAttiva
            ? 'Chiudi fotocamera web'
            : 'Fotocamera web'}
        </button>

        <button
          type="button"
          onClick={rilevaPosizioneFoto}
          style={buttonSecondary}
        >
          <IconaApp nome="MapPin" /> Geolocalizza
        </button>

       {fotoDaCaricare.length > 0 && (
  <button data-visual-action="primary"
    type="button"
    onClick={() => {
      setCategoriaFotoDaSalvare(categoriaFoto || 'durante')
      setPopupCategoriaFotoCantiere(true)
    }}
    style={buttonPrimary}
  >
    Classifica e salva {fotoDaCaricare.length} foto
  </button>
)}

        <button
          type="button"
          onClick={esportaPdfFotoCantiere}
          style={buttonSecondary}
        >
          <IconaApp nome="FileText" /> Esporta PDF foto
        </button>
      </div>
    </>
  )
}
