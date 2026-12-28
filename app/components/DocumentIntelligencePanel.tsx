'use client'

import DocumentDestinationSelector from './DocumentDestinationSelector'
import DocumentUploadBox from './DocumentUploadBox'
import type { StatoProgressoOperazione } from './ProgressoOperazione'
import type { DocumentInsights } from '@/app/engines/document-intelligence'
import { DocumentUnderstandingCard } from './ui/DocumentUnderstandingCard'
import ControlloComputo, { type ConfermaVoce } from './ControlloComputo'
import { sommaComputo } from '../engines/document-parser/controllo-computo'
import { numeroComputo } from '../engines/document-parser/numeri-computo'

type Props = {
  progressoAnalisiDocumento?: StatoProgressoOperazione | null
  bloccato?: boolean
  mostraUpload?: boolean
  titolo?: string
  fileAnalisiDocumento: any
  nomeFileAnalisiDocumento: string
  testoEstrattoDocumento: string
  importoRilevatoDocumento: string
  vociAnalizzate: any[]
  documentInsights?: DocumentInsights
  onDocumentAction?: (actionId: string) => void
  caricaFileAnalisiDocumento: (file: File) => void | Promise<void>
  inputStyle: any
  accettaExcel?: boolean
  onConfermaVoce?: ConfermaVoce
  warningsAnalisiDocumento?: string[]
}

export default function DocumentIntelligencePanel({
  titolo = 'Document Intelligence',
  mostraUpload = true,
  progressoAnalisiDocumento,
  bloccato,
  fileAnalisiDocumento,
  nomeFileAnalisiDocumento,
  testoEstrattoDocumento,
  importoRilevatoDocumento,
  vociAnalizzate,
  documentInsights,
onDocumentAction,
  caricaFileAnalisiDocumento,
  inputStyle,
  accettaExcel = false,
  onConfermaVoce,
  warningsAnalisiDocumento = [],
}: Props) {
  const totaleVociAnalizzate = sommaComputo(vociAnalizzate || [])
  const rilevato = numeroComputo(importoRilevatoDocumento)
  const discordante = rilevato != null && vociAnalizzate.length > 0 && Math.abs(rilevato - totaleVociAnalizzate) > 0.010001

  return (
    <>
      {mostraUpload && <DocumentUploadBox
        titolo={titolo}
        nomeFileAnalisiDocumento={nomeFileAnalisiDocumento}
        caricaFileAnalisiDocumento={caricaFileAnalisiDocumento}
        inputStyle={inputStyle}
        accettaExcel={accettaExcel}
        progresso={progressoAnalisiDocumento}
        bloccato={bloccato}
      />}

      {fileAnalisiDocumento && (
        <div
          style={{
            padding: 12,
            border: '1px solid var(--ao-border)',
            borderRadius: 'var(--ao-radius)',
            background: 'var(--ao-surface)',
            marginBottom: 20,
          }}
        >
          <h3 style={{ marginTop: 0 }}>Risultato analisi</h3>
          {warningsAnalisiDocumento.length > 0 && (
            <div data-guida="so-avvisi" role="status" aria-live="polite">
              <strong>Avvisi di lettura</strong>
              <ul>{warningsAnalisiDocumento.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
            </div>
          )}

          <p data-guida="so-importo">
            <strong>Importo rilevato:</strong>{' '}
            {importoRilevatoDocumento || 'Non rilevato'}
          </p>

          <p data-guida="so-voci">
            <strong>Voci analizzate:</strong> {(vociAnalizzate || []).length}
          </p>

          <p data-guida="so-totale">
            <strong>Totale voci:</strong>{' '}
            {totaleVociAnalizzate.toLocaleString('it-IT', {
              style: 'currency',
              currency: 'EUR',
            })}
          </p>

          {discordante && <p role="status">Il totale delle lavorazioni è diverso dall’importo rilevato. Verifica eventuali righe mancanti, IVA o sconti.</p>}
          <ControlloComputo voci={vociAnalizzate} conferma={bloccato ? undefined : onConfermaVoce} />
          {testoEstrattoDocumento && (
            <details style={{ marginTop: 12 }}>
              <summary data-guida="so-testo-estratto" style={{ cursor: 'pointer' }}>
                Vedi testo estratto
              </summary>

              <pre
                style={{
                  whiteSpace: 'pre-wrap',
                  marginTop: 10,
                  padding: 12,
                  borderRadius: 8,
                  background: '#f8fafc',
                  maxHeight: 260,
                  overflow: 'auto',
                }}
              >
                {testoEstrattoDocumento}
              </pre>
            </details>
          )}
        </div>
      )}
<DocumentUnderstandingCard
  insights={documentInsights}
  onAction={onDocumentAction}
/>

<DocumentDestinationSelector insights={documentInsights} />
    </>
  )
}
