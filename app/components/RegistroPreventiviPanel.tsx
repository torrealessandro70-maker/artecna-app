'use client'
import { approvazioneInCorso, numeroRevisione } from '../engines/preventivo/salvataggio'
import { IconaApp } from '../design/IconaApp'
import { FileText, FileSpreadsheet, Pencil, Trash2, Check, Save, X } from 'lucide-react'

import QuoteWorkspace from '../quotes/QuoteWorkspace'
import { origin, state, originLabels, stateLabels, daQuaderno } from '../quotes/preferences'
import type { DocumentoManuale } from './PreventivoManualePanel'
import { Fragment, type CSSProperties, type ReactNode } from 'react'

type Props = {
  occupato?: boolean
  apriManuale: (p: DocumentoManuale) => void
  preventivi: any[]
  registroCerca: string
  mostraRegistroPreventiviCaricati: boolean
  setMostraRegistroPreventiviCaricati: (v: boolean) => void

  preventivoRegistroEdit: string | null
  setPreventivoRegistroEdit: (v: string | null) => void

  preventivoRegistroCantiere: string
  setPreventivoRegistroCantiere: (v: string) => void

  preventivoRegistroNomeFile: string
  setPreventivoRegistroNomeFile: (v: string) => void

  preventivoRegistroImporto: string
  setPreventivoRegistroImporto: (v: string) => void

  preventivoRegistroNote: string
  setPreventivoRegistroNote: (v: string) => void

  ordinaPreventiviCampo: string
  ordinaPreventiviDirezione: 'asc' | 'desc'
  setOrdinaPreventiviCampo: (v: any) => void
  setOrdinaPreventiviDirezione: (v: any) => void
  ordinaRegistro: (...args: any[]) => void

  parseImporto: (v: any) => number
  formatMoney: (v: any) => string

  generaExcelDaPreventivoAi: (p: any) => void | Promise<void>
  approvaPreventivoAiECreaCantiere: (p: any) => void | Promise<void>
  salvaModificaRegistroPreventivo: (id: any) => void | Promise<void>
  eliminaPreventivoCantiere: (id: any) => void | Promise<void>

  setVociPreventivoAi: (v: any[]) => void
  setVociPreventivoAiOriginali: (v: any[]) => void
  setDescrizionePreventivoAi: (v: string) => void
  setPreventivoAiGenerato: (v: any) => void
  setMostraRevisionePreventivoAi: (v: boolean) => void
  mostraRevisionePreventivoAi: boolean
  preventivoAiGenerato: any | null
  pannelloRevisione: ReactNode

  excelBox: CSSProperties
  excelToolbar: CSSProperties
  excelTable: CSSProperties
  excelTh: CSSProperties
  excelTd: CSSProperties
  excelInput: CSSProperties
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
}

export default function RegistroPreventiviPanel({
  occupato,
  apriManuale,
  preventivi,
  registroCerca,
  mostraRegistroPreventiviCaricati,
  setMostraRegistroPreventiviCaricati,
  preventivoRegistroEdit,
  setPreventivoRegistroEdit,
  preventivoRegistroCantiere,
  setPreventivoRegistroCantiere,
  preventivoRegistroNomeFile,
  setPreventivoRegistroNomeFile,
  preventivoRegistroImporto,
  setPreventivoRegistroImporto,
  preventivoRegistroNote,
  setPreventivoRegistroNote,
  ordinaPreventiviCampo,
  ordinaPreventiviDirezione,
  setOrdinaPreventiviCampo,
  setOrdinaPreventiviDirezione,
  ordinaRegistro,
  parseImporto,
  formatMoney,
  generaExcelDaPreventivoAi,
  approvaPreventivoAiECreaCantiere,
  salvaModificaRegistroPreventivo,
  eliminaPreventivoCantiere,
  setVociPreventivoAi,
  setVociPreventivoAiOriginali,
  setDescrizionePreventivoAi,
  setPreventivoAiGenerato,
  setMostraRevisionePreventivoAi,
  mostraRevisionePreventivoAi,
  preventivoAiGenerato,
  pannelloRevisione,
  excelBox,
  excelToolbar,
  excelTable,
  excelTh,
  excelTd,
  excelInput,
  buttonPrimary,
  buttonSecondary,
}: Props) {
  const preventiviOrdinati = [...preventivi]
    .filter(
      (p) =>
        String(p.cantiere || '')
          .toLowerCase()
          .includes(registroCerca.toLowerCase()) ||
        String(p.nome_file || '')
          .toLowerCase()
          .includes(registroCerca.toLowerCase())
    )
    .sort((a, b) => {
      const valoreA = (a as any)[ordinaPreventiviCampo] || ''
      const valoreB = (b as any)[ordinaPreventiviCampo] || ''

      if (typeof valoreA === 'number') {
        return ordinaPreventiviDirezione === 'asc'
          ? valoreA - valoreB
          : valoreB - valoreA
      }

      return ordinaPreventiviDirezione === 'asc'
        ? String(valoreA).localeCompare(String(valoreB))
        : String(valoreB).localeCompare(String(valoreA))
    })
  function testataBloccata(p: typeof preventivi[number]) {
    return occupato || approvazioneInCorso(p) || (p.json_voci_ai?.length > 0 && p.approvato)
  }
  function testataModificata(p: typeof preventivi[number]) {
    return preventivoRegistroCantiere !== (p.cantiere || '') ||
      preventivoRegistroNomeFile !== (p.nome_file || '') || preventivoRegistroNote !== (p.note || '')
  }
  const preventivoFocusId = mostraRevisionePreventivoAi
    ? String(preventivoAiGenerato?.id || '')
    : ''
  const modalitaFocus = Boolean(preventivoFocusId && pannelloRevisione)
  const preventivoInFocus = preventivi.find(
    (preventivo) => String(preventivo.id) === preventivoFocusId
  )
 const preventiviFiltrati = modalitaFocus
  ? preventivoInFocus
    ? [preventivoInFocus]
    : []
  : preventiviOrdinati

  return (
    <QuoteWorkspace documents={preventivi} focused={modalitaFocus} sort={ordinaPreventiviCampo} direction={ordinaPreventiviDirezione} onSort={field => ordinaRegistro(field, setOrdinaPreventiviCampo, setOrdinaPreventiviDirezione, ordinaPreventiviCampo)}>
    <div className="qw-surface qw-register" style={excelBox}>
      <div style={excelToolbar}>
        <strong><FileText size={16} aria-hidden="true" /> Registro preventivi caricati</strong>
      </div>

      {modalitaFocus ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            marginTop: 15,
            padding: 14,
            border: '1px solid #fbbf24',
            borderRadius: 12,
            background: 'var(--ao-warning-bg)',
          }}
        >
          <strong style={{ color: 'var(--ao-warning)', fontSize: 17 }}>
            Stai revisionando:{' '}
            {preventivoInFocus?.nome_file || preventivoInFocus?.cantiere || 'Preventivo AI'}
          </strong>
          <button data-guida="pr-tutti" data-visual-action="primary"
            type="button"
            onClick={() => setMostraRevisionePreventivoAi(false)}
            style={{
              ...buttonPrimary,
              minHeight: 50,
              padding: '11px 18px',
              fontSize: 16,
            }}
          >
            Mostra tutti i preventivi
          </button>
        </div>
      ) : (
        <button data-guida="pr-mostra"
          type="button"
          onClick={() =>
            setMostraRegistroPreventiviCaricati(
              !mostraRegistroPreventiviCaricati
            )
          }
          style={{
            ...buttonSecondary,
            marginTop: 15,
          }}
        >
          {mostraRegistroPreventiviCaricati
            ? 'Nascondi registro preventivi caricati'
            : <><IconaApp nome="FolderOpen" /> Mostra registro preventivi caricati</>}
        </button>
      )}

      <div style={{ overflowX: 'auto' }}>
        <table className="qw-archive-table" style={excelTable}>
          <thead>
            <tr>
              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'cantiere',
                    setOrdinaPreventiviCampo,
                    setOrdinaPreventiviDirezione,
                    ordinaPreventiviCampo
                  )
                }
              ><button data-guida="pr-ordina-cantiere" type="button" className="e9-sort-control">
                Cantiere 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'nome_file',
                    setOrdinaPreventiviCampo,
                    setOrdinaPreventiviDirezione,
                    ordinaPreventiviCampo
                  )
                }
              ><button data-guida="pr-ordina-file" type="button" className="e9-sort-control">
                Nome file 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'importo_totale',
                    setOrdinaPreventiviCampo,
                    setOrdinaPreventiviDirezione,
                    ordinaPreventiviCampo
                  )
                }
              ><button data-guida="pr-ordina-importo" type="button" className="e9-sort-control">
                Importo 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'note',
                    setOrdinaPreventiviCampo,
                    setOrdinaPreventiviDirezione,
                    ordinaPreventiviCampo
                  )
                }
              ><button data-guida="pr-ordina-note" type="button" className="e9-sort-control">
                Note 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th style={excelTh}>Azioni</th>
            </tr>
          </thead>

          <tbody>
            {preventiviFiltrati.map((p, i) => (
              <Fragment key={p.id || i}>
              <tr data-quote-row="true" data-q-origin={origin(p)} data-q-state={state(p)}
                style={{
                  backgroundColor:
                    preventivoRegistroEdit === String(p.id)
                      ? 'var(--ao-soft)'
                      : 'var(--ao-surface)',
                }}
              >
                <td style={excelTd}>
                  {preventivoRegistroEdit === String(p.id) ? (
                    <input data-guida="pr-testata-cantiere"
                      readOnly={testataBloccata(p)}
                      value={preventivoRegistroCantiere}
                      onChange={(e) =>
                        setPreventivoRegistroCantiere(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    p.cantiere || '-'
                  )}
                </td>

                <td style={excelTd}>
                  {preventivoRegistroEdit === String(p.id) ? (
                    <input data-guida="pr-testata-file"
                      readOnly={testataBloccata(p)}
                      value={preventivoRegistroNomeFile}
                      onChange={(e) =>
                        setPreventivoRegistroNomeFile(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    <>{p.nome_file || '-'}<span className={'qw-badge qw-state-'+state(p)}>{stateLabels[state(p)]}</span><span className="qw-badge">{daQuaderno(p) ? (origin(p) === 'ai' ? 'Quaderno · AI' : 'Quaderno') : originLabels[origin(p)]}</span></>
                  )}
                  {numeroRevisione(p) > 0 && <small className="qw-badge">Revisione {numeroRevisione(p)}</small>}
                  {approvazioneInCorso(p) && <small>Approvazione da completare</small>}
                  {!daQuaderno(p) && !p.origine_ai && ((p.provenienza_generazione?.origine === 'manuale') || (Array.isArray(p.json_voci_ai) && p.json_voci_ai.some((v: { origine_documento?: string }) => v.origine_documento === 'manuale'))) && <small> · Origine: manuale</small>}
                </td>

                <td style={excelTd}>
                  {preventivoRegistroEdit === String(p.id) && !p.json_voci_ai?.length ? (
                    <input data-guida="pr-testata-importo"
                      value={preventivoRegistroImporto}
                      onChange={(e) =>
                        setPreventivoRegistroImporto(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    formatMoney(parseImporto(p.importo_totale))
                  )}
                </td>

                <td style={excelTd}>
                  {preventivoRegistroEdit === String(p.id) ? (
                    <input data-guida="pr-testata-note"
                      readOnly={testataBloccata(p)}
                      value={preventivoRegistroNote}
                      onChange={(e) =>
                        setPreventivoRegistroNote(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    p.note || '-'
                  )}
                </td>

                <td style={excelTd}>
                  {p.natura === 'integrativo' ? <div>
                    <p>Preventivo Integrativo — documento della Variante, non un nuovo contratto</p>
                    <p>Variante: {p.variante_id} · Contratto: {p.preventivo_contrattuale_id}</p>
                    <button data-guida="pr-excel-integrativo" type="button" onClick={() => generaExcelDaPreventivoAi(p)} style={buttonSecondary}>Genera Excel Integrativo</button>
                  </div> : preventivoRegistroEdit === String(p.id) ? (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {testataModificata(p) && <small>Salva o annulla le modifiche alla testata per continuare.</small>}
                      {!p.origine_ai && !p.approvato && Array.isArray(p.json_voci_ai) && p.json_voci_ai.some((v: { origine_documento?: string }) => v.origine_documento === 'manuale') && <button data-guida="pr-riapri" type="button" disabled={occupato || testataModificata(p)} onClick={() => apriManuale(p)} style={buttonSecondary}>{daQuaderno(p) ? 'Riapri preventivo' : 'Revisione manuale'}</button>}
                      {!p.origine_ai && ['manuale', 'rapido'].includes(p.json_voci_ai?.[0]?.origine_documento) && <button data-guida="pr-esporta" type="button" disabled={occupato || testataModificata(p)} onClick={() => generaExcelDaPreventivoAi(p)} style={buttonSecondary}>Genera Excel</button>}
                      {p.origine_ai && (
                        <>
                          <button data-guida="pr-esporta-ai" data-visual-action="primary"
                            disabled={occupato || testataModificata(p)}
                            onClick={() => generaExcelDaPreventivoAi(p)}
                            style={{
                              ...buttonPrimary,
                              backgroundColor: 'var(--ao-emphasis)',
                            }}
                          >
                            <FileSpreadsheet size={16} aria-hidden="true" /> Genera Excel AI
                          </button>

                          <button data-guida="pr-revisione" disabled={occupato || testataModificata(p)}
                            onClick={() => {
                              const originali = JSON.parse(
                                JSON.stringify(p.json_voci_ai || [])
                              )

                              setVociPreventivoAi(originali)
                              setVociPreventivoAiOriginali(originali)
                              setDescrizionePreventivoAi(
                                p.descrizione_ai || ''
                              )
                              setPreventivoAiGenerato(p)
                              setMostraRevisionePreventivoAi(true)
                            }}
                            style={{
                              ...buttonSecondary,
                              backgroundColor: 'var(--ao-warning-bg)',
                              color: 'var(--ao-warning)',
                            }}
                          >
                            <IconaApp nome="Bot" /> Revisione AI
                          </button>
                        </>
                      )}

                      {p.origine_ai && !p.approvato && (
                        <button data-guida="pr-approva" data-visual-action="primary"
                          disabled={occupato || testataModificata(p)}
                          onClick={() => approvaPreventivoAiECreaCantiere(p)}
                          style={{
                            ...buttonPrimary,
                            backgroundColor: 'var(--ao-emphasis)',
                          }}
                        >
                          <Check size={16} aria-hidden="true" /> {approvazioneInCorso(p) ? 'Completa approvazione' : 'Approva e crea cantiere'}
                        </button>
                      )}

                      <button data-guida="pr-salva-testata" data-visual-action="primary" aria-label="Salva modifica preventivo"
                        disabled={testataBloccata(p)}
                        onClick={() => salvaModificaRegistroPreventivo(p.id)}
                        style={buttonPrimary}
                      >
                        <Save size={16} aria-hidden="true" />
                      </button>

                      <button data-guida="pr-annulla-testata" aria-label="Annulla modifica preventivo"
                        onClick={() => {
                          setPreventivoRegistroEdit(null)
                          setPreventivoRegistroCantiere('')
                          setPreventivoRegistroNomeFile('')
                          setPreventivoRegistroImporto('')
                          setPreventivoRegistroNote('')
                        }}
                        style={buttonSecondary}
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 6 }}>
                      {daQuaderno(p) && !p.approvato && <button data-guida="pr-riapri" type="button" disabled={occupato || !!preventivoRegistroEdit}
                        onClick={() => apriManuale(p)} style={buttonSecondary}><IconaApp nome="NotebookPen" /> Riapri preventivo</button>}
                      <button data-guida="pr-modifica" aria-label="Modifica preventivo"
                        onClick={() => {
                          setPreventivoRegistroEdit(String(p.id))
                          setPreventivoRegistroCantiere(p.cantiere || '')
                          setPreventivoRegistroNomeFile(p.nome_file || '')
                          setPreventivoRegistroImporto(
                            String(p.importo_totale || '')
                          )
                          setPreventivoRegistroNote(p.note || '')
                        }}
                        style={buttonSecondary}
                      >
                        <Pencil size={16} aria-hidden="true" />
                      </button>

                      <button data-guida="pr-elimina" data-visual-action="destructive" aria-label="Elimina preventivo" disabled={occupato || approvazioneInCorso(p)}
                        onClick={() => eliminaPreventivoCantiere(p.id)}
                        style={{
                          ...buttonSecondary,
                          backgroundColor: 'var(--ao-negative-bg)',
                          color: 'var(--ao-negative)',
                        }}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </td>
              </tr>
              {modalitaFocus && String(p.id) === preventivoFocusId && (
                <tr>
                  <td colSpan={5} style={{ padding: 0, border: 0 }}>
                    {pannelloRevisione}
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
    </QuoteWorkspace>
  )
}
