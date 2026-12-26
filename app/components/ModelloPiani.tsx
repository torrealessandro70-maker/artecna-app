'use client'

import { useState } from 'react'
import FileDropZone from './FileDropZone'
import { leggiFilePiano } from '../engines/piani-sicurezza/leggi-file'
import { creaModello, datiAzienda, perDispositivo, profiloLocale } from '../engines/piani-sicurezza/modello'
import { potrebbeEssereSanitario } from '../engines/piani-sicurezza/attestati'
import type { Bozza, Campi, TipoPiano } from '../engines/piani-sicurezza/piano'
import css from './PianiSicurezza.module.css'

type Props = {
  tipo: TipoPiano, utenteId: string, dati: Bozza, occupato: boolean,
  aggiorna: (campi: Partial<Bozza>) => void,
  esegui: (azione: () => Promise<void>, messaggio: string) => Promise<void>
}

export default function ModelloPiani({ tipo, utenteId, dati, occupato, aggiorna, esegui }: Props) {
  const chiave = 'artecna:piani:impresa:v1:' + utenteId
  const [nota, informa] = useState('')
  const [aziende, memorizza] = useState<Campi[]>([])
  const [presente, ricorda] = useState(() => {
    try { return !!utenteId && !!localStorage.getItem(chiave) } catch { return false }
  })
  function usa(righe: Campi[], avvisi: string[]) {
    const nuovo = creaModello(righe, tipo, dati.campi.impresa)
    const letture = (dati.letture || []).filter(d => d.nome !== nuovo.nome)
    if (letture.length >= 30) throw Error('Rimuovi una lettura prima di aggiungere il profilo.')
    aggiorna({ letture: [...letture, { ...nuovo, avvisi: [...new Set([...nuovo.avvisi, ...avvisi])] }] })
    memorizza(righe)
    informa('Dati aziendali disponibili fra i suggerimenti. Nessun campo compilato è stato sostituito.')
  }
  async function importa(files: File[]) {
    memorizza([])
    const righe: Campi[] = []
    const avvisi: string[] = []
    try {
      if (files.length > 4) throw Error('Seleziona fino a quattro documenti per volta.')
      for (const file of files) {
        informa('Leggo il piano precedente…')
        const letto = await leggiFilePiano(file, informa)
        if (potrebbeEssereSanitario(letto.testo)) throw Error('Per i documenti del medico competente usa la sezione Corsi e visite.')
        righe.push(datiAzienda(letto.testo))
        avvisi.push(...letto.avvisi)
      }
      usa(righe, avvisi)
    } catch (e) { informa(e instanceof Error ? e.message : 'Piano non leggibile.') }
  }

  return <div className={css.modello}>
    <FileDropZone title="Usa un piano precedente" accept=".pdf,.docx,.txt,.jpg,.jpeg,.png,.webp" disabled={occupato}
      onFiles={files => void esegui(() => importa(files), 'Lettura del modello non riuscita.')}>
      <p className={css.nota}>Anche di un altro cantiere. Recupera solo dati aziendali da verificare. Committente, indirizzo del lavoro, squadra, ponteggio, procedure e firme restano nel vecchio piano.</p>
    </FileDropZone>
    <div className={css.azioni}>
      {!!utenteId && aziende.length > 0 && <button type="button" disabled={occupato} onClick={() => {
        if (!window.confirm('Ricordare i dati aziendali univoci e i nominativi dei referenti su questo browser? Usa solo un dispositivo riservato. L’eventuale profilo precedente sarà sostituito.')) return
        try {
          const profilo = perDispositivo(creaModello(aziende, 'pos', dati.campi.impresa))
          localStorage.setItem(chiave, profilo)
          ricorda(true)
          informa('Profilo memorizzato per questo account su questo browser. Puoi richiamarlo in un altro cantiere.')
        } catch { informa('Profilo non memorizzato. Verifica spazio e dati aziendali.') }
      }}>Ricorda impresa sul dispositivo</button>}
      {presente && <>
        <button type="button" disabled={occupato} onClick={() => {
          try { usa([profiloLocale(localStorage.getItem(chiave) || '')], []) }
          catch { informa('Profilo assente o impresa diversa. Importa il piano aggiornato.') }
        }}>Richiama impresa</button>
        <button type="button" disabled={occupato} onClick={() => {
          if (!window.confirm('Rimuovere il profilo aziendale da questo browser? Le bozze in corso restano invariate.')) return
          try { localStorage.removeItem(chiave); ricorda(false); informa('Profilo rimosso dal browser.') }
          catch { informa('Rimozione del profilo non riuscita.') }
        }}>Dimentica impresa</button>
      </>}
    </div>
    {nota && <p role="status">{nota}</p>}
  </div>
}
