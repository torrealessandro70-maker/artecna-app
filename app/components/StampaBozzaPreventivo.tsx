'use client'

import { useState } from 'react'
import { useIntestazione } from '../modello/Contesto'
import { IconaApp } from '../design/IconaApp'
import { apriStampa, preparaStampaBozza, stampaLavorazioni, type BozzaPreventivo } from '../engines/preventivo/stampa-voci'

export default function StampaBozzaPreventivo(props: BozzaPreventivo) {
  const azienda = useIntestazione()
  const [errore, setErrore] = useState('')
  const documento = preparaStampaBozza(props)
  function stampa() {
    if (typeof documento === 'string') return
    setErrore('')
    try {
      if (!apriStampa(stampaLavorazioni(documento, azienda))) setErrore('Consenti la finestra di stampa e riprova.')
    } catch {
      setErrore('Stampa non disponibile. Verifica le lavorazioni e riprova.')
    }
  }

  return (
    <div role="group" aria-label="Stampa della bozza" style={{ display: 'grid', justifyItems: 'start', gap: 6, marginBlock: 12 }}>
      <button data-guida="pr-stampa" type="button" disabled={typeof documento === 'string'} onClick={stampa}>
        <IconaApp nome="Printer" /> Stampa / Salva PDF
      </button>
      <small>{typeof documento === 'string' ? documento :
        'Stampa la bozza attuale senza salvarla nel Registro. Per il PDF scegli «Salva come PDF».'}</small>
      {errore && <p role="alert">{errore}</p>}
    </div>
  )
}
