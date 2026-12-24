'use client'

import { IconaApp } from '../design/IconaApp'
import type { CSSProperties } from 'react'

type Props = {
  clienteSopralluogo: string
  setClienteSopralluogo: (v: string) => void

  telefonoSopralluogo: string
  setTelefonoSopralluogo: (v: string) => void

  indirizzoSopralluogo: string
  setIndirizzoSopralluogo: (v: string) => void

  geolocalizzazioneSopralluogo: string
  setGeolocalizzazioneSopralluogo: (v: string) => void

  rilevaGeolocalizzazioneSopralluogo: () => void | Promise<void>

  dataSopralluogo: string
  setDataSopralluogo: (v: string) => void

  oraSopralluogo: string
  setOraSopralluogo: (v: string) => void

  promemoriaSopralluogo: string
  setPromemoriaSopralluogo: (v: string) => void

  tipoLavoroSopralluogo: string
  setTipoLavoroSopralluogo: (v: string) => void

  noteSopralluogo: string
  setNoteSopralluogo: (v: string) => void

  salvaSopralluogo: () => void | Promise<void>

  inputStyle: CSSProperties
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
}

export default function SopralluogoForm({
  clienteSopralluogo,
  setClienteSopralluogo,
  telefonoSopralluogo,
  setTelefonoSopralluogo,
  indirizzoSopralluogo,
  setIndirizzoSopralluogo,
  geolocalizzazioneSopralluogo,
  setGeolocalizzazioneSopralluogo,
  rilevaGeolocalizzazioneSopralluogo,
  dataSopralluogo,
  setDataSopralluogo,
  oraSopralluogo,
  setOraSopralluogo,
  promemoriaSopralluogo,
  setPromemoriaSopralluogo,
  tipoLavoroSopralluogo,
  setTipoLavoroSopralluogo,
  noteSopralluogo,
  setNoteSopralluogo,
  salvaSopralluogo,
  inputStyle,
  buttonPrimary,
  buttonSecondary,
}: Props) {
  return (
    <div style={{ display: 'grid', gap: 10, marginBottom: 20 }}>
      <input
        placeholder="Cliente"
        aria-label="Cliente" value={clienteSopralluogo}
        onChange={(e) => setClienteSopralluogo(e.target.value)}
      />

     <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
  <input
    placeholder="Telefono"
    aria-label="Telefono" value={telefonoSopralluogo}
    onChange={(e) => setTelefonoSopralluogo(e.target.value)}
    style={{ ...inputStyle, flex: 1 }}
  />

  <a
    href={telefonoSopralluogo ? `tel:${telefonoSopralluogo}` : '#'}
    onClick={(e) => {
      if (!telefonoSopralluogo) {
        e.preventDefault()
        alert('Inserisci prima un numero di telefono')
      }
    }}
    style={{
      ...buttonSecondary,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      textDecoration: 'none',
    }}
  >
    <IconaApp nome="Phone" /> Chiama
  </a>

  <a
    href={
      telefonoSopralluogo
        ? `https://wa.me/${telefonoSopralluogo.replace(/\D/g, '')}`
        : '#'
    }
    target="_blank"
    rel="noopener noreferrer"
    onClick={(e) => {
      if (!telefonoSopralluogo) {
        e.preventDefault()
        alert('Inserisci prima un numero di telefono')
      }
    }}
    style={{
      ...buttonSecondary,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      textDecoration: 'none',
    }}
  >
    <IconaApp nome="MessageCircle" /> WhatsApp
  </a>
</div>

     <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
  <input
    placeholder="Indirizzo"
    aria-label="Indirizzo" value={indirizzoSopralluogo}
    onChange={(e) => setIndirizzoSopralluogo(e.target.value)}
    style={{ ...inputStyle, flex: 1 }}
  />

  <a
    href={
      indirizzoSopralluogo
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            indirizzoSopralluogo
          )}`
        : '#'
    }
    target="_blank"
    rel="noopener noreferrer"
    onClick={(e) => {
      if (!indirizzoSopralluogo) {
        e.preventDefault()
        alert('Inserisci prima un indirizzo')
      }
    }}
    style={{
      ...buttonSecondary,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      textDecoration: 'none',
    }}
  >
    <IconaApp nome="Map" /> Apri mappa
  </a>
</div>

{indirizzoSopralluogo.trim() && (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      marginTop: -2,
      marginBottom: 6,
      padding: '8px 12px',
      borderRadius: 10,
      background: 'var(--ao-soft)',
      color: 'var(--ao-action)',
      fontSize: 14,
      fontWeight: 600,
    }}
  >
    <IconaApp nome="MapPin" /> {indirizzoSopralluogo}
  </div>
)}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <input
          placeholder="Geolocalizzazione"
          aria-label="Geolocalizzazione" value={geolocalizzazioneSopralluogo}
          onChange={(e) =>
            setGeolocalizzazioneSopralluogo(e.target.value)
          }
          style={{ flex: 1 }}
        />

        <button
          type="button"
          onClick={rilevaGeolocalizzazioneSopralluogo}
          style={buttonSecondary}
        >
          <IconaApp nome="MapPin" /> Usa posizione attuale
        </button>
      </div>

      <input
        type="date"
        aria-label="Data sopralluogo" value={dataSopralluogo}
        onChange={(e) => setDataSopralluogo(e.target.value)}
      />

      <div>
        <label>Ora appuntamento</label>

        <input
          type="time"
          aria-label="Ora appuntamento" value={oraSopralluogo}
          onChange={(e) => setOraSopralluogo(e.target.value)}
          style={inputStyle}
        />
      </div>

      <div>
        <label>Promemoria</label>

        <input
          type="text"
          placeholder="Es: chiamare cliente prima"
          aria-label="Promemoria" value={promemoriaSopralluogo}
          onChange={(e) =>
            setPromemoriaSopralluogo(e.target.value)
          }
          style={inputStyle}
        />
      </div>

      <input
        placeholder="Tipo lavoro"
        aria-label="Tipo lavoro" value={tipoLavoroSopralluogo}
        onChange={(e) =>
          setTipoLavoroSopralluogo(e.target.value)
        }
      />

      <textarea
        placeholder="Note sopralluogo"
        aria-label="Note sopralluogo" value={noteSopralluogo}
        onChange={(e) => setNoteSopralluogo(e.target.value)}
        style={{ minHeight: 100 }}
      />

      <button data-visual-action="primary"
        onClick={salvaSopralluogo}
        style={buttonPrimary}
      >
        <IconaApp nome="Save" /> Salva sopralluogo
      </button>
    </div>
  )
}