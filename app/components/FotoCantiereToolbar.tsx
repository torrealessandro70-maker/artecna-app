'use client'

import { IconaApp } from '../design/IconaApp'
import { useId, useRef, useState, type CSSProperties, type ChangeEvent, type DragEvent, type ReactNode } from 'react'

type Props = {
  contestuale?: boolean
  comandoSpostaFoto?: ReactNode
  caricaFotoDaInput: (files: File[]) => Promise<string>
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
  comandoSpostaFoto,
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

  const istruzioni = useId()
  const [trascinamento, setTrascinamento] = useState(false)
  const [letture, setLetture] = useState(0)
  const [esito, setEsito] = useState('')

  const aggiungi = async (files: File[]) => {
    if (!files.length) return
    setLetture(n => n + 1)
    try {
      setEsito(await caricaFotoDaInput(files))
    } catch {
      setEsito('Lettura non riuscita. Riprova a selezionare le foto.')
    } finally {
      setLetture(n => n - 1)
    }
  }

  const scegli = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.currentTarget.files ?? [])
    e.currentTarget.value = ''
    void aggiungi(files)
  }

  const trascina = (e: DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'copy'
    setTrascinamento(true)
  }

  return (
    <>
      <h3 style={{ marginTop: 0 }}>{contestuale ? 'Foto del cantiere' : <><IconaApp nome="Camera" /> Foto cantiere</>}</h3>
      <p style={{ fontSize: 14, color: 'var(--ao-muted)', margin: '0 0 14px' }}>
        Per aggiungere nuove foto o aprire gli originali, usa il PC con la cartella collegata in Impostazioni → Backup foto.
        Sugli altri dispositivi puoi consultare le anteprime.
      </p>

      {contestuale && (
        <div
          onDragEnter={trascina}
          onDragOver={trascina}
          onDragLeave={e => {
            if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return
            setTrascinamento(false)
          }}
          onDrop={e => {
            e.preventDefault()
            e.stopPropagation()
            setTrascinamento(false)
            void aggiungi(Array.from(e.dataTransfer.files))
          }}
          style={{
            display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center',
            marginBottom: 12, padding: 12, borderRadius: 'var(--ao-radius)',
            border: '2px dashed ' + (trascinamento ? 'var(--ao-accent)' : 'var(--ao-border)'),
            background: trascinamento ? 'var(--ao-soft)' : 'var(--ao-surface)',
          }}
        >
          <input ref={selezioneFileRef} type="file" accept="image/*" multiple
            onChange={scegli} style={{ display: 'none' }} />
          <button data-visual-action="primary" type="button" aria-describedby={istruzioni}
            onClick={() => selezioneFileRef.current?.click()} style={{ ...buttonPrimary, minHeight: 44 }}>
            <IconaApp nome="Plus" /> Aggiungi foto
          </button>
          <span id={istruzioni} style={{
            display: 'inline-flex', gap: 8, alignItems: 'center', fontSize: 14,
            color: trascinamento ? 'var(--ao-accent)' : 'var(--ao-muted)',
          }}>
            <IconaApp nome="Images" />
            {trascinamento ? 'Rilascia qui le foto' : 'Trascina qui una o più foto'}
          </span>
        </div>
      )}
      <div role="status" style={{ fontSize: 14, color: 'var(--ao-text)', marginBottom: letture || esito ? 10 : 0 }}>
        {letture ? 'Controllo delle foto in corso…' : esito}
      </div>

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
          onChange={scegli}
          style={{ display: 'none' }}
        />

        <button data-visual-action="primary"
          type="button"
          onClick={() => fotocameraNativaRef.current?.click()}
          style={buttonPrimary}
        >
          <IconaApp nome="Camera" /> Scatta con fotocamera
        </button>

        {!contestuale && (
          <label style={{ ...buttonSecondary, cursor: 'pointer' }}>
            <IconaApp nome="Images" /> Scegli dalla galleria
            <input type="file" accept="image/*" multiple onChange={scegli} style={{ display: 'none' }} />
          </label>
        )}

        {!letture && comandoSpostaFoto}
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
            disabled={letture > 0}
            onClick={() => {
              setEsito('')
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
