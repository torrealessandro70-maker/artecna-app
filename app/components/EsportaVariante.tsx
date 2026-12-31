'use client'

import { useEffect, useRef, useState } from 'react'
import { useIntestazione } from '../modello/Contesto'
import { Share2 } from 'lucide-react'
import { condividiVariante } from '../engines/varianti/condividiVariante'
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
  const azienda = useIntestazione()
  const [indirizzo, setIndirizzo] = useState<string>()
  const [testoConfermato, setTestoConfermato] = useState<string>()
  const includi = !!testoConfermato && testoConfermato === info?.intervento
  const [errore, setErrore] = useState('')
  const [azione, setAzione] = useState<'excel' | 'pdf' | null>(null)
  const [avviso, setAvviso] = useState('')
  const [pronto, setPronto] = useState<{ pagina: string; file: File } | null>(null)
  const inCorso = azione !== null
  const blocco = useRef(false)
  const attivo = useRef(false)
  useEffect(() => {
    attivo.current = true
    return () => { attivo.current = false }
  }, [])
  if (!varianteEsportabile(dati)) return null

  function preparaPdf() {
    const documento = preparaEsportazioneVariante({ ...dati, data: dataStampa ?? dati.data }, azienda)
    const pagina = stampaSingolaVariante(documento, {
      ...info, indirizzo: indirizzo ?? info?.indirizzo, includiIntervento: includi
    })
    return { pagina, nome: documento.nomeFile.replace(/\.xlsx$/, '.pdf') }
  }

  function stampa() {
    setErrore('')
    setAvviso('')
    setPronto(null)
    try {
      if (!apriStampa(preparaPdf().pagina)) setErrore('Consenti la finestra di stampa e riprova.')
    } catch {
      setErrore('Stampa non disponibile. Ricarica le lavorazioni e verifica cantiere, prezzi e totale.')
    }
  }

  async function condividi(soloDownload = false) {
    if (blocco.current) return
    blocco.current = true
    setAzione('pdf')
    setErrore('')
    setAvviso('')
    setPronto(null)
    try {
      const { pagina, nome } = preparaPdf()
      // Un secondo tocco usa subito il file pronto solo se la stampa è ancora identica.
      let file = pronto?.pagina === pagina && pronto.file.name === nome ? pronto.file : null
      if (!file) {
        const { generaPdfVariante } = await import('../engines/varianti/pdfVariante')
        if (!attivo.current) return
        const pdf = await generaPdfVariante(pagina)
        file = new File([pdf], nome, { type: 'application/pdf' })
      }
      if (!attivo.current) return
      if (soloDownload) {
        saveAs(file, nome)
        return
      }
      const esito = await condividiVariante(file, navigator, f => saveAs(f, f.name))
      if (esito === 'scaricato') {
        setAvviso('Condivisione diretta non disponibile. Trovi il PDF nei download per allegarlo manualmente.')
      } else if (esito === 'riprova') {
        setPronto({ pagina, file })
        setAvviso('PDF pronto. Premi di nuovo «Condividi» oppure scarica il PDF.')
      }
    } catch {
      setErrore('Impossibile condividere il PDF. Riprova oppure usa «Stampa / Salva PDF».')
    } finally {
      setAzione(null)
      blocco.current = false
    }
  }

  async function scarica() {
    if (blocco.current) return
    blocco.current = true
    setAzione('excel')
    setAvviso('')
    setPronto(null)
    setErrore('')
    try {
      const documento = preparaEsportazioneVariante(dati, azienda)
      const buffer = await excelSingolaVariante(documento)
      saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), documento.nomeFile)
    } catch (e) {
      setErrore(e instanceof PrecisioneExcelInsufficiente
        ? 'Excel perderebbe precisione su questi importi. Usa «Stampa / Salva PDF» per conservare i valori corretti.'
        : 'Excel non disponibile. Ricarica le lavorazioni e verifica cantiere, prezzi e totale.')
    } finally {
      setAzione(null)
      blocco.current = false
    }
  }

  return (
    <div role="group" aria-label="Esporta questa variante" style={{ marginBlock: 12 }}>
      <details style={{ marginBottom: 8 }}>
        <summary data-guida="va-stampa-dati">Dati per la stampa PDF</summary>
        <label>Indirizzo del cantiere
          <input data-guida="va-indirizzo" disabled={inCorso} value={indirizzo ?? info?.indirizzo ?? ''} style={{ display: 'block', width: '100%', maxWidth: 480 }}
            onChange={e => setIndirizzo(e.target.value)} />
        </label>
        {info?.intervento && <>
          <label><input data-guida="va-includi" disabled={inCorso} type="checkbox" checked={includi} onChange={e => setTestoConfermato(e.target.checked ? info.intervento : undefined)} />
            {' '}Includi descrizione dell’intervento ed eventuali esclusioni</label>
          <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{info.intervento}</p>
        </>}
        <small>Queste scelte valgono per la stampa e la condivisione del PDF. Il Registro resta invariato.</small>
      </details>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button data-guida="va-excel" type="button" disabled={inCorso} onClick={() => void scarica()}>
          <IconaApp nome="Save" /> {azione === 'excel' ? 'Preparazione Excel…' : 'Scarica Excel'}
        </button>
        <button data-guida="va-stampa" type="button" disabled={inCorso} onClick={stampa}>
          <IconaApp nome="Printer" /> Stampa / Salva PDF
        </button>
        <button data-guida="va-condividi" type="button" disabled={inCorso} onClick={() => void condividi()}>
          <Share2 className="ao-icona" size="1.1em" strokeWidth={1.8} aria-hidden="true" />
          {azione === 'pdf' ? 'Preparazione PDF…' : 'Condividi'}
        </button>
        {pronto && <button data-guida="va-pdf" type="button" disabled={inCorso} onClick={() => void condividi(true)}>
          <IconaApp nome="Save" /> Scarica PDF
        </button>}
      </div>
      <small>{dati.anteprima ? <strong>Bozza non salvata. </strong> : 'Solo le lavorazioni salvate di questa variante. '}
        Per il PDF scegli «Salva come PDF» nella finestra di stampa.</small>
      {avviso && <p role="status">{avviso}</p>}
      {errore && <p role="alert">{errore}</p>}
    </div>
  )
}
