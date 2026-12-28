'use client'

import { useId, useRef, useState, type ComponentProps } from 'react'
import PreventiviEconomiaPanel from './PreventiviEconomiaPanel'
import DocumentIntelligencePanel from './DocumentIntelligencePanel'
import { controlloRichiesto } from '../engines/document-parser/controllo-computo'
import AnalisiDocumentoFocus from './AnalisiDocumentoFocus'
import ProgressoOperazione from './ProgressoOperazione'
import AccordoContrattualePanel from './AccordoContrattualePanel'

export type EsitoArchiviazionePreventivo = {
  id: string
  importo: number
  voci: number
  erroreLavorazioni?: string
}

export type DocumentiPanelProps = {
  ricaricaContratto?: () => Promise<void>
  selezionaPreventivoContrattuale: (cantiereId: string, preventivoId: string) => Promise<void>
  preventivi: Omit<ComponentProps<typeof PreventiviEconomiaPanel>, 'cantiereScheda'>
  analisi: ComponentProps<typeof DocumentIntelligencePanel>
  archiviaPreventivoAnalizzato: (file: File, cantiereId: string) => Promise<EsitoArchiviazionePreventivo>
strutturaPreventivoEsistente: (
  preventivoId: string,
  cantiereId: string,
) => Promise<{
  id: string
  importo: number
  voci: number
  riutilizzato: boolean
}>
  correggiTotaleAnalisi: (valore: string) => void
  caricaFilePreventivo: (file: File) => Promise<void>
}

type Props = {
  cantiere: { id: string; nome: string; preventivo_contrattuale_id?: string | null }
  panelProps: DocumentiPanelProps
}

export default function DocumentiCantierePanel({ cantiere, panelProps: p }: Props) {
  const [dragAttivo, setDragAttivo] = useState(false)
  const [analisiAperta, setAnalisiAperta] = useState(false)
  const aperturaAnalisiRef = useRef<HTMLButtonElement | null>(null)
  const [fileSelezionato, setFileSelezionato] = useState<File | null>(null)
  const [azioneInCorso, setAzioneInCorso] =
  useState<'preventivo' | 'analisi' | 'struttura' | null>(null)
  const verificaRichiesta = p.analisi.vociAnalizzate.some(controlloRichiesto)
  const [analisiAvviata, setAnalisiAvviata] = useState(false)
  const [archiviato, setArchiviato] = useState<EsitoArchiviazionePreventivo | null>(null)
  const [errore, setErrore] = useState('')
  const occupato = useRef(false)
  const inputId = useId()
const normalizzaNomeFile = (valore: unknown) =>
  String(valore || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')

const importoAnalizzato = Number(
  String(p.analisi.importoRilevatoDocumento || '')
    .replace(/\./g, '')
    .replace(',', '.')
)

const preventiviCompatibili = analisiAvviata && fileSelezionato
  ? p.preventivi.preventivi.filter((preventivo: any) => {
      const stessoCantiere =
        preventivo.cantiere_id === cantiere.id ||
        (!preventivo.cantiere_id && preventivo.cantiere === cantiere.nome)

      const stessoFile =
        normalizzaNomeFile(preventivo.nome_file) ===
        normalizzaNomeFile(fileSelezionato.name)

      const importoPreventivo = Number(preventivo.importo_totale)

      const stessoImporto =
        Number.isFinite(importoAnalizzato) &&
        Number.isFinite(importoPreventivo) &&
        Math.round(importoAnalizzato * 100) ===
          Math.round(importoPreventivo * 100)

      return stessoCantiere && stessoFile && stessoImporto
    })
  : []

const preventivoEsistente =
  preventiviCompatibili.length === 1 &&
  typeof preventiviCompatibili[0]?.id === 'string'
    ? preventiviCompatibili[0]
    : null
  const selezionaFile = (file: File | undefined) => {
    if (!file || occupato.current) return
    setFileSelezionato(file)
    setAnalisiAvviata(false)
    setArchiviato(null)
    setErrore('')
  }
  const esegui = async (
  azione: 'preventivo' | 'analisi' | 'struttura',
) => {
    if (!fileSelezionato || occupato.current) return
    occupato.current = true
    setAzioneInCorso(azione)
    setErrore('')
    try {
if (azione === 'struttura') {
  if (!preventivoEsistente?.id) {
    throw new Error(
      'Preventivo esistente non identificato in modo univoco.',
    )
  }

  const esito = await p.strutturaPreventivoEsistente(
    preventivoEsistente.id,
    cantiere.id,
  )

  setArchiviato({
    id: esito.id,
    importo: esito.importo,
    voci: esito.voci,
  })
}
else
      if (azione === 'preventivo') {
        if (analisiAvviata) setArchiviato(await p.archiviaPreventivoAnalizzato(fileSelezionato, cantiere.id))
        else await p.caricaFilePreventivo(fileSelezionato)
      }
      else {
        setAnalisiAvviata(true)
        await p.analisi.caricaFileAnalisiDocumento(fileSelezionato)
      }
    } catch (error) {
      if (azione === 'analisi') setAnalisiAvviata(false)
      setErrore(error instanceof Error ? error.message : 'Operazione non completata.')
    } finally {
      occupato.current = false
      setAzioneInCorso(null)
    }
  }
  return (
    <section aria-label="Documenti del cantiere" style={{ padding: 20, border: '1px solid var(--ao-divider)', borderRadius: 'var(--ao-radius)', background: 'var(--ao-surface)', minWidth: 0 }}>
      <h3 style={{ margin: '0 0 16px', fontSize: 22 }}>Documenti del cantiere</h3>
      {!analisiAperta && <button type="button" ref={aperturaAnalisiRef} data-guida="ca-apri-analisi" onClick={() => setAnalisiAperta(true)} style={{ minHeight: 44, marginBottom: 12 }}>Analizza documento</button>}
      <div style={{ display: 'grid', gap: 20, minWidth: 0 }}>
        <AnalisiDocumentoFocus guidaCantiere inlineChiusa aperta={analisiAperta} onChiudi={() => setAnalisiAperta(false)}
          occupata={azioneInCorso !== null || p.analisi.progressoAnalisiDocumento?.stato === 'in_corso'}
          contesto={cantiere.nome} ritornoFocusRef={aperturaAnalisiRef}
          progresso={p.analisi.progressoAnalisiDocumento && <ProgressoOperazione progresso={p.analisi.progressoAnalisiDocumento} />}>
        {analisiAvviata && !analisiAperta && <button type="button" data-guida="ca-apri-analisi" onClick={() => setAnalisiAperta(true)}>Apri analisi documento</button>}
        <div onDragOver={(e) => { e.preventDefault(); if (!occupato.current) setDragAttivo(true) }}
          onDragLeave={() => setDragAttivo(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragAttivo(false)
            selezionaFile(e.dataTransfer.files[0])
          }}
          aria-busy={azioneInCorso !== null}
          style={{ padding: 16, minWidth: 0, border: dragAttivo ? '2px solid var(--ao-action)' : '2px dashed var(--ao-border)', borderRadius: 12, background: dragAttivo ? 'var(--ao-soft)' : 'var(--ao-soft)' }}>
          <label htmlFor={inputId} style={{ display: 'block', fontSize: 18, fontWeight: 700, marginBottom: 12 }}>
            {fileSelezionato ? 'Cambia file' : 'Carica documento'}
          </label>
          <input data-guida="ca-carica-documento" id={inputId} type="file" accept=".pdf,.xlsx,.xls,.jpg,.jpeg,.png,.webp"
            disabled={azioneInCorso !== null} style={{ maxWidth: '100%', minHeight: 44 }}
            onChange={(e) => { selezionaFile(e.target.files?.[0]); e.target.value = '' }} />
          <p style={{ color: 'var(--ao-muted)' }}>Seleziona o trascina un file, poi scegli cosa farne.</p>
          {fileSelezionato && <>
            <p style={{ overflowWrap: 'anywhere' }}><strong>File selezionato:</strong> {fileSelezionato.name}</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 12 }}>
              {!analisiAvviata && <div>
                <button type="button" disabled={azioneInCorso !== null} data-guida="ca-archivia" onClick={() => esegui('preventivo')}
                  style={{ minHeight: 44, padding: '10px 16px', borderRadius: 8, border: '1px solid var(--ao-border)', background: 'var(--ao-surface)', cursor: 'pointer' }}>Archivia come preventivo</button>
                <p style={{ color: 'var(--ao-muted)', fontSize: 14 }}>Registra il documento tra i preventivi del cantiere e lo rende disponibile al flusso economico/SAL.</p>
              </div>}
              {analisiAperta && <div>
                <button type="button" disabled={azioneInCorso !== null || analisiAvviata} data-guida="ca-analizza" onClick={() => esegui('analisi')}
                  style={{ minHeight: 44, padding: '10px 16px', borderRadius: 8, border: '1px solid var(--ao-border)', background: 'var(--ao-surface)', cursor: 'pointer' }}>Analizza documento</button>
                <p style={{ color: 'var(--ao-muted)', fontSize: 14 }}>Legge il documento ed estrae testo, importi e voci senza registrarlo automaticamente come preventivo.</p>
              </div>}
            </div>
          </>}
         {azioneInCorso && (
  <p role="status">
    {azioneInCorso === 'preventivo'
      ? 'Archiviazione in corso…'
      : azioneInCorso === 'struttura'
        ? 'Collegamento lavorazioni in corso…'
        : 'Analisi in corso…'}
  </p>
)}
        </div>
        <section aria-label="Risultato analisi documento" style={{ display: analisiAperta ? undefined : 'none', minWidth: 0, overflowX: 'auto' }}>
          <h4 style={{ margin: '0 0 12px', fontSize: 18 }}>Analisi documento</h4>
          {analisiAvviata ? <>
            <p style={{ overflowWrap: 'anywhere' }}><strong>File analizzato:</strong> {p.analisi.nomeFileAnalisiDocumento}</p>
            <DocumentIntelligencePanel {...p.analisi} mostraUpload={false} bloccato={!!archiviato || azioneInCorso !== null}
              documentInsights={p.analisi.documentInsights ? {
                ...p.analisi.documentInsights,
                actions: p.analisi.documentInsights.actions.filter((action) => action.id !== 'register-preventivo'),
              } : undefined} />
            {archiviato ? <div role="status">
              <strong>Preventivo archiviato</strong>
              <p>{p.preventivi.formatMoney(archiviato.importo)} — ID: {archiviato.id}</p>
              {archiviato.erroreLavorazioni ? <p role="alert">{archiviato.erroreLavorazioni}</p>
                : <p>{archiviato.voci > 0 ? `${archiviato.voci} lavorazioni salvate` : 'Nessuna lavorazione strutturata disponibile.'}</p>}
            </div> : <div>
  <label>
    Totale da archiviare (modificabile)
    <input
      type="text"
      inputMode="decimal"
      data-guida="ca-correggi" value={p.analisi.importoRilevatoDocumento}
      disabled={azioneInCorso !== null}
      onChange={(e) => p.correggiTotaleAnalisi(e.target.value)}
      style={p.analisi.inputStyle}
    />
  </label>

  <p>
    {p.analisi.vociAnalizzate.length > 0
      ? `${p.analisi.vociAnalizzate.length} lavorazioni riconosciute.`
      : 'Nessuna lavorazione strutturata disponibile.'}
  </p>

  {preventivoEsistente ? (
    <div
      style={{
        marginTop: 12,
        padding: 14,
        border: '1px solid var(--ao-border)',
        borderRadius: 10,
        background: 'var(--ao-soft)',
      }}
    >
      <strong>Preventivo esistente rilevato</strong>

      <p style={{ margin: '8px 0' }}>
        {preventivoEsistente.nome_file || fileSelezionato?.name}
        {' — '}
        {p.preventivi.formatMoney(
          Number(preventivoEsistente.importo_totale || 0),
        )}
      </p>

      <p style={{ margin: '8px 0' }}>
        {p.analisi.vociAnalizzate.length} lavorazioni riconosciute.
        Saranno collegate al preventivo esistente senza crearne uno nuovo.
      </p>

      <button
        type="button"
        disabled={
          azioneInCorso !== null ||
          verificaRichiesta || p.analisi.vociAnalizzate.length === 0
        }
        data-guida="ca-collega-voci" onClick={() => esegui('struttura')}
        style={{ minHeight: 44, padding: '10px 16px' }}
      >
        Collega lavorazioni al preventivo esistente
      </button>
    </div>
  ) : (
    <button
      type="button"
      disabled={azioneInCorso !== null || verificaRichiesta || !p.analisi.vociAnalizzate.length}
      data-guida="ca-archivia" onClick={() => esegui('preventivo')}
      style={{ minHeight: 44, padding: '10px 16px' }}
    >
      Archivia come preventivo
    </button>
  )}
</div>}
          </> : <p style={{ color: 'var(--ao-muted)' }}>Seleziona un file e scegli Analizza documento per visualizzare il risultato.</p>}
        </section>
        </AnalisiDocumentoFocus>
        <section aria-label="Preventivi del cantiere" style={{ minWidth: 0, overflowX: 'auto' }}>
          <h4 style={{ margin: '0 0 12px', fontSize: 18 }}>Documenti / Preventivi del cantiere</h4>
          <AccordoContrattualePanel key={cantiere.id} cantiereId={cantiere.id} onSalvato={async () => {
            await p.preventivi.caricaEconomia()
            await p.ricaricaContratto?.()
          }} />
          <PreventiviEconomiaPanel {...p.preventivi} cantiereScheda={cantiere.nome}
            contratto={{ cantiereId: cantiere.id, preventivoId: cantiere.preventivo_contrattuale_id,
              seleziona: p.selezionaPreventivoContrattuale }}
            preventivi={p.preventivi.preventivi.filter((preventivo) => preventivo.cantiere_id === cantiere.id || (!preventivo.cantiere_id && preventivo.cantiere === cantiere.nome))} />
        </section>
      </div>
    </section>
  )
}
