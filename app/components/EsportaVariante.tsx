'use client'

import { useRef, useState } from 'react'
import { saveAs } from 'file-saver'
import { IconaApp } from '../design/IconaApp'
import type { DatiStampaVariante } from '../engines/varianti/stampaSingolaVariante'
import { apriStampa } from '../engines/preventivo/stampa-voci'
import { PrecisioneExcelInsufficiente } from '../engines/preventivo/excel-layout'
import {
  datiAnteprimaVariante, excelSingolaVariante, preparaEsportazioneVariante, stampaSingolaVariante,
  varianteEsportabile, type AnteprimaVariante, type DatiEsportaVariante
} from '../engines/varianti/esportaVariante'

export function EsportaAnteprimaVariante(props: AnteprimaVariante & { data?: string; stampa?: DatiStampaVariante }) {
  const dati = datiAnteprimaVariante(props)
  if (!dati) return <small>Per esportare la bozza servono solo nuove lavorazioni con descrizione, unità di misura, quantità e prezzo positivi.</small>
  return <EsportaVariante {...dati} dataStampa={props.data} stampa={props.stampa} />
}

export default function EsportaVariante({ stampa: info, dataStampa, ...dati }: DatiEsportaVariante & {
  stampa?: DatiStampaVariante
  dataStampa?: string
}) {
  const [indirizzo, setIndirizzo] = useState<string>()
  const [testoConfermato, setTestoConfermato] = useState<string>()
  const includi = !!testoConfermato && testoConfermato === info?.intervento
  const [errore, setErrore] = useState('')
  const [inCorso, setInCorso] = useState(false)
  const blocco = useRef(false)
  if (!varianteEsportabile(dati)) return null

  function stampa() {
    setErrore('')
    try {
      const documento = preparaEsportazioneVariante({ ...dati, data: dataStampa ?? dati.data })
      const pagina = stampaSingolaVariante(documento, {
        ...info, indirizzo: indirizzo ?? info?.indirizzo, includiIntervento: includi
      })
      if (!apriStampa(pagina)) setErrore('Consenti la finestra di stampa e riprova.')
    } catch {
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
      <details style={{ marginBottom: 8 }}>
        <summary>Dati per la stampa PDF</summary>
        <label>Indirizzo del cantiere
          <input value={indirizzo ?? info?.indirizzo ?? ''} style={{ display: 'block', width: '100%', maxWidth: 480 }}
            onChange={e => setIndirizzo(e.target.value)} />
        </label>
        {info?.intervento && <>
          <label><input type="checkbox" checked={includi} onChange={e => setTestoConfermato(e.target.checked ? info.intervento : undefined)} />
            {' '}Includi descrizione dell’intervento ed eventuali esclusioni</label>
          <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{info.intervento}</p>
        </>}
        <small>Queste scelte valgono solo per la stampa e non modificano il Registro.</small>
      </details>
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
