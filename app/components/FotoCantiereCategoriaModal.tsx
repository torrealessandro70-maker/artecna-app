'use client'

import { useState, type CSSProperties } from 'react'

type Props = {
  popupCategoriaFotoCantiere: boolean
  fotoDaCaricare: string[]
  categoriaFotoDaSalvare: string
  setCategoriaFotoDaSalvare: (v: string) => void
  setPopupCategoriaFotoCantiere: (v: boolean) => void
  setCategoriaFoto: (v: string) => void
  salvaFotoCantiere: () => boolean | Promise<boolean>
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
}

export default function FotoCantiereCategoriaModal({
  popupCategoriaFotoCantiere,
  fotoDaCaricare,
  categoriaFotoDaSalvare,
  setCategoriaFotoDaSalvare,
  setPopupCategoriaFotoCantiere,
  setCategoriaFoto,
  salvaFotoCantiere,
  buttonPrimary,
  buttonSecondary,
}: Props) {
  const [salvataggioInCorso, setSalvataggioInCorso] = useState(false)


  if (!popupCategoriaFotoCantiere) return null

  const byte = fotoDaCaricare.reduce((totale, foto) => {
    const lunghezza = foto.length - foto.indexOf(',') - 1
    const riempimento = foto.endsWith('==') ? 2 : foto.endsWith('=') ? 1 : 0
    return totale + Math.max(0, Math.floor(lunghezza * 3 / 4) - riempimento)
  }, 0)
  const dimensione = (byte / 1000000).toLocaleString('it-IT', { maximumFractionDigits: 2 })

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15,23,42,0.55)',
        zIndex: 30000,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
      }}
    >
      <div
        style={{
          background: 'var(--ao-surface)',
          borderRadius: 'var(--ao-radius)',
          width: '100%',
          maxWidth: 420,
          maxHeight: '92dvh',
          overflowY: 'auto',
          padding: 20,
          boxShadow: '0 20px 45px rgba(0,0,0,0.25)',
        }}
      >
        <h3 style={{ marginTop: 0 }}>Classifica foto cantiere</h3>

        <p style={{ color: 'var(--ao-muted)' }}>
          <strong>{fotoDaCaricare.length} foto · {dimensione} MB</strong><br />
          Gli originali saranno salvati nella cartella collegata. Online invierai solo le anteprime private, fino a 100 KB ciascuna.
        </p>
        <p style={{ fontSize: 14 }}>Verifica la destinazione in Impostazioni → Backup foto. Conserva una seconda copia degli originali.</p>
        <select aria-label="Categoria foto"
          value={categoriaFotoDaSalvare}
          onChange={(e) => setCategoriaFotoDaSalvare(e.target.value)}
          style={{
            width: '100%',
            padding: 10,
            borderRadius: 8,
            border: '1px solid var(--ao-border)',
            marginTop: 10,
          }}
        >
          <option value="prima">Prima</option>
          <option value="durante">Durante</option>
          <option value="dopo">Dopo</option>
          <option value="problema">Problema</option>
        </select>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 10,
            marginTop: 20,
          }}
        >
          <button
            type="button"
            onClick={() => setPopupCategoriaFotoCantiere(false)}
            style={buttonSecondary}
          >
            Annulla
          </button>

          <button data-visual-action="primary"
            type="button"
            disabled={salvataggioInCorso}
            onClick={async () => {
              setSalvataggioInCorso(true)

              try {
                setCategoriaFoto(categoriaFotoDaSalvare)
                const salvata = await salvaFotoCantiere()
                if (salvata) setPopupCategoriaFotoCantiere(false)
              } finally {
                setSalvataggioInCorso(false)
              }
            }}
            style={{
              ...buttonPrimary,
              opacity: salvataggioInCorso ? 0.65 : 1,
              cursor: salvataggioInCorso ? 'wait' : 'pointer',
            }}
          >
            {salvataggioInCorso ? 'Salvataggio...' : 'Conferma e salva'}
          </button>
        </div>
      </div>
    </div>
  )
}
