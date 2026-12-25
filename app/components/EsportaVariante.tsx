'use client'

import { useRef, useState } from 'react'
import { saveAs } from 'file-saver'
import { IconaApp } from '../design/IconaApp'
import { PrecisioneExcelInsufficiente } from '../engines/preventivo/excel-layout'
import {
  datiAnteprimaVariante, excelSingolaVariante, preparaEsportazioneVariante, stampaSingolaVariante,
  varianteEsportabile, type AnteprimaVariante, type DatiEsportaVariante
} from '../engines/varianti/esportaVariante'

export function EsportaAnteprimaVariante(props: AnteprimaVariante) {
  const dati = datiAnteprimaVariante(props)
  if (!dati) return <small>Per esportare la bozza servono solo nuove lavorazioni con descrizione, unità di misura, quantità e prezzo positivi.</small>
  return <EsportaVariante {...dati} />
}

export default function EsportaVariante(dati: DatiEsportaVariante) {
  const [errore, setErrore] = useState('')
  const [inCorso, setInCorso] = useState(false)
  const blocco = useRef(false)
  if (!varianteEsportabile(dati)) return null

  function stampa() {
    setErrore('')
    let finestra: Window | null = null
    try {
      const pagina = stampaSingolaVariante(preparaEsportazioneVariante(dati))
      finestra = window.open('', '_blank')
      if (!finestra) {
        setErrore('Consenti la finestra di stampa e riprova.')
        return
      }
      finestra.opener = null
      finestra.document.open()
      finestra.document.write(pagina)
      finestra.document.close()
      finestra.focus()
      finestra.print()
    } catch {
      finestra?.close()
      setErrore('Stampa non disponibile. Ricarica le lavorazioni e verifica cantiere, prezzi e totale.')
    }
  }

  async function scarica() {
    if (blocco.current) return
    blocco.current = true
    setInCorso(true)
    setErrore('')
    try {
      const documento = preparaEsportazioneVariante(dati)
      const buffer = await excelSingolaVariante(documento)
      saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), documento.nomeFile)
    } catch (e) {
      setErrore(e instanceof PrecisioneExcelInsufficiente
        ? 'Excel perderebbe precisione su questi importi. Usa «Stampa / Salva PDF» per conservare i valori corretti.'
        : 'Excel non disponibile. Ricarica le lavorazioni e verifica cantiere, prezzi e totale.')
    } finally {
      setInCorso(false)
      blocco.current = false
    }
  }

  return (
    <div role="group" aria-label="Esporta questa variante" style={{ marginBlock: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button type="button" disabled={inCorso} onClick={() => void scarica()}>
          <IconaApp nome="Save" /> {inCorso ? 'Preparazione Excel…' : 'Scarica Excel'}
        </button>
        <button type="button" disabled={inCorso} onClick={stampa}>
          <IconaApp nome="Printer" /> Stampa / Salva PDF
        </button>
      </div>
      <small>{dati.anteprima ? <strong>Bozza non salvata. </strong> : 'Solo le lavorazioni salvate di questa variante. '}
        Per il PDF scegli «Salva come PDF» nella finestra di stampa.</small>
      {errore && <p role="alert">{errore}</p>}
    </div>
  )
}
