'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { anniDisponibili, annoCorrente, totaleDocumenti, type CampoTotale, type PeriodoFatture } from '../engines/fatture/anniFatture'
import type { Riga } from '../engines/contabilita-ditta/riepilogo'

export function usePeriodoFatture(intervallo = false) {
  const [corrente, setCorrente] = useState(() => annoCorrente())
  const [scelta, seleziona] = useState<PeriodoFatture | null>(null)
  useEffect(() => {
    const aggiorna = () => setCorrente(annoCorrente())
    // Il 1° gennaio in Italia è in vigore l’ora solare. Ricontrolla anche al
    // risveglio del telefono, senza interrogare il server.
    const capodanno = Date.UTC(corrente + 1, 0, 1, -1)
    let timer: number
    function programma() {
      const attesa = capodanno - Date.now()
      if (attesa <= 0) aggiorna()
      else timer = window.setTimeout(programma, Math.min(2147483647, attesa))
    }
    programma()
    window.addEventListener('focus', aggiorna)
    document.addEventListener('visibilitychange', aggiorna)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', aggiorna)
      document.removeEventListener('visibilitychange', aggiorna)
    }
  }, [corrente])
  const periodo: PeriodoFatture = intervallo ? 'intervallo' : scelta ?? corrente
  return { corrente, periodo, seleziona: (anno: PeriodoFatture) => seleziona(anno === corrente ? null : anno) }
}

type Props = {
  archivio: readonly Riga[]
  selezionate: readonly Riga[]
  visibili: readonly Riga[]
  campo: CampoTotale
  corrente: number
  periodo: PeriodoFatture
  seleziona: (anno: PeriodoFatture) => void
  stile: CSSProperties
  messaggio?: string
}

const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' })

function Sintesi({ righe, campo }: { righe: readonly Riga[]; campo: CampoTotale }) {
  const cent = totaleDocumenti(righe, campo)
  return <>{righe.length === 1 ? '1 documento' : righe.length + ' documenti'} · <strong>
    {cent === null ? 'Totale da verificare' : 'Totale ' + euro.format(cent / 100)}
  </strong></>
}

export default function SelettoreAnnoFatture({ archivio, selezionate, visibili, campo,
  corrente, periodo, seleziona, stile, messaggio }: Props) {
  const { anni, senzaData } = anniDisponibili(archivio, corrente)
  const pulsante = (valore: PeriodoFatture, titolo: string) => (
    <button key={valore} type="button" aria-pressed={periodo === valore}
      style={{ ...stile, minHeight: 44, padding: '7px 13px' }}
      onClick={() => seleziona(valore)}>{titolo}</button>
  )
  const titolo = periodo === 'tutti' ? 'Tutti gli anni' : periodo === 'senza-data' ? 'Senza data'
    : periodo === 'intervallo' ? 'Intervallo selezionato' : periodo === 'arretrati' ? 'Anni precedenti da assegnare'
      : periodo === 'verifica' ? 'Anni precedenti da verificare' : periodo
  return <div style={{ background: 'var(--ao-soft)', padding: 12, borderRadius: 'var(--ao-radius)', marginBottom: 12 }}>
    <div role="group" aria-label="Anno fattura" className="e9-registry-tools"
      style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
      <strong>Anno fattura</strong>
      {anni.map(anno => pulsante(anno, String(anno)))}
      {pulsante('tutti', 'Tutti gli anni')}
      {(senzaData > 0 || periodo === 'senza-data') && pulsante('senza-data', 'Senza data (' + senzaData + ')')}
    </div>
    <div role="status" style={{ marginTop: 10, fontVariantNumeric: 'tabular-nums' }}>
      {messaggio || <>
        <strong>{titolo}</strong> · <Sintesi righe={selezionate} campo={campo} />
        {visibili.length !== selezionate.length && <div>Risultati della ricerca · <Sintesi righe={visibili} campo={campo} /></div>}
      </>}
    </div>
  </div>
}
