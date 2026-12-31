'use client'
import { IconaApp } from '../design/IconaApp'
import { Save, Trash2 } from 'lucide-react'
import DateLabel from '../design/final/DateLabel'

import { formatInventoryQuantity } from '../inventory/preferences'

import { useId, useState, type CSSProperties } from 'react'
import PrezzoMaterialeInput from './PrezzoMaterialeInput'
import VistaOperativa from './VistaOperativa'

type Props = {
  contestuale?: boolean
  suggerimentiDescrizione?: string[]
  mostraDettaglioMateriali: boolean
  setMostraDettaglioMateriali: (v: boolean) => void
  costiVerificabili?: boolean
  totaleMaterialiEconomia: number
  materialiCantiere: any[]
  cantiereScheda: string
  economiaDataDa: string
  economiaDataA: string
  cercaMaterialeManuale: string
  setCercaMaterialeManuale: (v: string) => void
  materialeManualeDescrizione: string
  setMaterialeManualeDescrizione: (v: string) => void
  materialeManualeQuantita: string
  setMaterialeManualeQuantita: (v: string) => void
  materialeManualePrezzo: string
  setMaterialeManualePrezzo: (v: string) => void
  materialeManualeFornitore: string
  setMaterialeManualeFornitore: (v: string) => void
  materialeManualeNota: string
  setMaterialeManualeNota: (v: string) => void
  salvaMaterialeManuale: () => void | Promise<void>
  eliminaMaterialeCantiere: (id?: string) => void | Promise<void>
  ordinaMateriali: (campo: string) => void
  ordineMaterialiCampo: string
  ordineMaterialiDirezione: 'asc' | 'desc'
  excelTable: CSSProperties
  excelTh: CSSProperties
  excelTd: CSSProperties
  inputStyle: CSSProperties
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
  formatMoney: (v: number) => string
}

export default function MaterialiEconomiaPanel({
  contestuale = false,
  suggerimentiDescrizione,
  mostraDettaglioMateriali,
  setMostraDettaglioMateriali,
  costiVerificabili = true,
  totaleMaterialiEconomia,
  materialiCantiere,
  cantiereScheda,
  economiaDataDa,
  economiaDataA,
  cercaMaterialeManuale,
  setCercaMaterialeManuale,
  materialeManualeDescrizione,
  setMaterialeManualeDescrizione,
  materialeManualeQuantita,
  setMaterialeManualeQuantita,
  materialeManualePrezzo,
  setMaterialeManualePrezzo,
  materialeManualeFornitore,
  setMaterialeManualeFornitore,
  materialeManualeNota,
  setMaterialeManualeNota,
  salvaMaterialeManuale,
  eliminaMaterialeCantiere,
  ordinaMateriali,
  ordineMaterialiCampo,
  ordineMaterialiDirezione,
  excelTable,
  excelTh,
  excelTd,
  inputStyle,
  buttonPrimary,
  buttonSecondary,
  formatMoney,
}: Props) {
  const descrizioniId = useId()
  const [inserimentoAperto, setInserimentoAperto] = useState(false)
  const materialiVisibili = materialiCantiere
    .filter((m) => {
      if (m.cantiere !== cantiereScheda) return false

      if (economiaDataDa && String(m.data_documento || '') < economiaDataDa) {
        return false
      }

      if (economiaDataA && String(m.data_documento || '') > economiaDataA) {
        return false
      }

      if (
        cercaMaterialeManuale &&
        !String(m.descrizione || '')
          .toLowerCase()
          .includes(cercaMaterialeManuale.toLowerCase())
      ) {
        return false
      }

      return true
    })
    .sort((a: any, b: any) => {
      const campo = ordineMaterialiCampo

      let valoreA: any = a[campo] || ''
      let valoreB: any = b[campo] || ''

      if (
        campo === 'quantita' ||
        campo === 'prezzo_unitario' ||
        campo === 'totale'
      ) {
        valoreA = Number(valoreA || 0)
        valoreB = Number(valoreB || 0)

        return ordineMaterialiDirezione === 'asc'
          ? valoreA - valoreB
          : valoreB - valoreA
      }

      valoreA = String(valoreA).toLowerCase()
      valoreB = String(valoreB).toLowerCase()

      return ordineMaterialiDirezione === 'asc'
        ? valoreA.localeCompare(valoreB)
        : valoreB.localeCompare(valoreA)
    })

  const formMateriale = (
          <div
            style={{
              padding: 15,
              border: '1px solid var(--ao-border)',
              borderRadius: 12,
              marginBottom: 20,
              background: 'var(--ao-soft)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <h3><IconaApp nome="Plus" /> Inserimento materiale manuale</h3>


            </div>

            <input
              placeholder="Descrizione materiale"
              list={contestuale && suggerimentiDescrizione ? descrizioniId : undefined}
              value={materialeManualeDescrizione}
              onChange={(e) =>
                setMaterialeManualeDescrizione(e.target.value)
              }
              style={{
                ...inputStyle,
                width: '100%',
                marginBottom: 8,
              }}
            />

            {contestuale && suggerimentiDescrizione && (
              <datalist id={descrizioniId}>
                {suggerimentiDescrizione.filter((nome) => nome.toLocaleLowerCase('it-IT').includes(materialeManualeDescrizione.toLocaleLowerCase('it-IT')))
                  .map((nome) => <option key={nome} value={nome} />)}
              </datalist>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(160px, 100%), 1fr))',
                gap: 10,
              }}
            >
              <input
                placeholder="Quantità"
                value={materialeManualeQuantita}
                onChange={(e) =>
                  setMaterialeManualeQuantita(e.target.value)
                }
                style={inputStyle}
              />

              {contestuale ? (
                <PrezzoMaterialeInput value={materialeManualePrezzo} onChange={setMaterialeManualePrezzo}
                  inputStyle={inputStyle} buttonStyle={buttonSecondary} />
              ) : (
              <input
                placeholder="Prezzo unitario €"
                value={materialeManualePrezzo}
                onChange={(e) =>
                  setMaterialeManualePrezzo(e.target.value)
                }
                style={inputStyle}
              />
              )}

              <input
                placeholder="Fornitore / provenienza"
                value={materialeManualeFornitore}
                onChange={(e) =>
                  setMaterialeManualeFornitore(e.target.value)
                }
                style={inputStyle}
              />
            </div>

            <textarea
              placeholder="Nota"
              value={materialeManualeNota}
              onChange={(e) => setMaterialeManualeNota(e.target.value)}
              style={{
                ...inputStyle,
                width: '100%',
                minHeight: 70,
                marginTop: 10,
              }}
            />

            <button data-visual-action="primary"
              onClick={salvaMaterialeManuale}
              style={{
                ...buttonPrimary,
                marginTop: 12,
              }}
            >
              <Save size={16} aria-hidden="true" /> Salva materiale
            </button>
          </div>
  )

  return (
    <div style={{ padding: 12, border: '1px solid var(--ao-divider)', borderRadius: 8 }}>
      <strong data-visual-money>Totale generale materiali cantiere:</strong> {costiVerificabili ? formatMoney(totaleMaterialiEconomia) : 'Non verificabile'}

      {!contestuale && <button
        onClick={() => setMostraDettaglioMateriali(!mostraDettaglioMateriali)}
        style={{ ...buttonSecondary, marginLeft: 10 }}
      >
        {mostraDettaglioMateriali ? 'Nascondi materiali' : 'Vedi materiali'}
      </button>}

      {!contestuale && <>
        <button type="button" onClick={() => setInserimentoAperto(true)} style={{ ...buttonSecondary, marginLeft: 10, minHeight: 44, maxWidth: '100%', whiteSpace: 'normal' }}>Inserimento materiali manuali</button>
        <VistaOperativa icona="Package" titolo="Inserimento materiali manuali" contesto={cantiereScheda + ' · Economia'} visibile={inserimentoAperto}
          etichettaRitorno="← Torna a Economia" onChiudi={() => setInserimentoAperto(false)}>
          <div className="materiali-inserimento" style={{ width: '100%', minWidth: 0 }}>{formMateriale}</div>
          <style>{`.materiali-inserimento input, .materiali-inserimento textarea { width: 100%; min-width: 0; max-width: 100%; box-sizing: border-box; } .materiali-inserimento button { min-height: 44px; max-width: 100%; white-space: normal; }`}</style>
        </VistaOperativa>
      </>}
      {(contestuale || mostraDettaglioMateriali) && (
        <div
          style={{
            marginTop: 12,
            overflow: 'auto',
            border: '1px solid var(--ao-border)',
            borderRadius: 'var(--ao-radius)',
            background: 'var(--ao-surface)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
            maxHeight: contestuale ? undefined : '65vh',
          }}
        >
          {contestuale && <details className="ao-inventory-entry"><summary>＋ Inserimento materiale manuale</summary>{formMateriale}</details>}
              {!contestuale && <input
                placeholder="Cerca materiale..."
                value={cercaMaterialeManuale}
                onChange={(e) => setCercaMaterialeManuale(e.target.value)}
                style={{
                  ...inputStyle,
                  maxWidth: 280,
                }}
              />}

          {materialiCantiere.filter((m) => m.cantiere === cantiereScheda)
            .length === 0 ? (
            <p style={{ padding: 12 }}>
              Nessun materiale registrato per questo cantiere.
            </p>
          ) : (
            <table
              style={{
                ...excelTable,
                tableLayout: 'auto',
                minWidth: contestuale ? 800 : undefined,
                width: '100%',
                borderCollapse: 'collapse',
              }}
            >
              <thead>
                <tr>
                  <th
                    onClick={() => ordinaMateriali('data_documento')}
                    style={{
                      ...excelTh,
                      cursor: 'pointer',
                      whiteSpace: 'normal',
                    }}
                  ><button type="button" className="e9-sort-control">
                    Data 
                  <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

                  <th
                    onClick={() => ordinaMateriali('descrizione')}
                    style={{
                      ...excelTh,
                      cursor: 'pointer',
                      whiteSpace: 'normal',
                    }}
                  ><button type="button" className="e9-sort-control">
                    Descrizione 
                  <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

                  <th
                    onClick={() => ordinaMateriali('fornitore')}
                    style={{
                      ...excelTh,
                      cursor: 'pointer',
                      whiteSpace: 'normal',
                    }}
                  ><button type="button" className="e9-sort-control">
                    Fornitore 
                  <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

                  <th
                    onClick={() => ordinaMateriali('quantita')}
                    style={{
                      ...excelTh,
                      cursor: 'pointer',
                      whiteSpace: 'normal',
                    }}
                  ><button type="button" className="e9-sort-control">
                    Q.tà 
                  <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

                  <th
                    onClick={() => ordinaMateriali('prezzo_unitario')}
                    style={{
                      ...excelTh,
                      cursor: 'pointer',
                      whiteSpace: 'normal',
                    }}
                  ><button type="button" className="e9-sort-control">
                    Prezzo unit. 
                  <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

                  <th
                    onClick={() => ordinaMateriali('totale')}
                    style={{
                      ...excelTh,
                      cursor: 'pointer',
                      whiteSpace: 'normal',
                    }}
                  ><button type="button" className="e9-sort-control">
                    Totale 
                  <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

                  <th
                    onClick={() => ordinaMateriali('nome_file')}
                    style={{
                      ...excelTh,
                      cursor: 'pointer',
                      whiteSpace: 'normal',
                    }}
                  ><button type="button" className="e9-sort-control">
                    File 
                  <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

                  <th style={{ ...excelTh, whiteSpace: 'normal' }}>
                    Azioni
                  </th>
                </tr>
              </thead>

              <tbody>
                {materialiVisibili.map((m, i) => (
                  <tr key={m.id || i}>
                    <td
                      style={{
                        ...excelTd,
                        padding: '5px 8px',
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                        verticalAlign: 'top',
                      }}
                    >
                      <DateLabel value={m.data_documento}/>
                    </td>

                    <td
                      style={{
                        ...excelTd,
                        padding: '5px 8px',
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                        overflowWrap: 'anywhere',
                        verticalAlign: 'top',
                      }}
                    >
                      {cercaMaterialeManuale &&
                      String(m.descrizione || '')
                        .toLowerCase()
                        .includes(cercaMaterialeManuale.toLowerCase()) ? (
                        <>
                          {String(m.descrizione || '')
                            .split(
                              new RegExp(
                                `(${cercaMaterialeManuale})`,
                                'gi'
                              )
                            )
                            .map((parte: string, idx: number) =>
                              parte.toLowerCase() ===
                              cercaMaterialeManuale.toLowerCase() ? (
                                <mark
                                  key={idx}
                                  style={{
                                    background: '#fde047',
                                    padding: '0 2px',
                                    borderRadius: 3,
                                  }}
                                >
                                  {parte}
                                </mark>
                              ) : (
                                parte
                              )
                            )}
                        </>
                      ) : (
                        m.descrizione || '-'
                      )}
                    </td>

                    <td
                      style={{
                        ...excelTd,
                        padding: '5px 8px',
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                        verticalAlign: 'top',
                      }}
                    >
                      {m.fornitore || '-'}
                    </td>

                    <td
                      style={{
                        ...excelTd,
                        padding: '5px 8px',
                        whiteSpace: 'normal',
                        verticalAlign: 'top',
                      }}
                    >
                      {formatInventoryQuantity(m.quantita)}
                    </td>

                    <td
                      style={{
                        ...excelTd,
                        padding: '5px 8px',
                        whiteSpace: 'normal',
                        verticalAlign: 'top',
                      }}
                    >
                      {formatMoney(Number(m.prezzo_unitario || 0))}
                    </td>

                    <td
                      style={{
                        ...excelTd,
                        padding: '5px 8px',
                        whiteSpace: 'normal',
                        verticalAlign: 'top',
                      }}
                    >
                      <strong>{formatMoney(Number(m.totale || 0))}</strong>
                      {m.quotaUsoImpresa != null && <small> · uso aziendale {m.quotaUsoImpresa}%</small>}
                    </td>

                    <td
                      style={{
                        ...excelTd,
                        padding: '5px 8px',
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                        overflowWrap: 'anywhere',
                        verticalAlign: 'top',
                      }}
                    >
                      {m.nome_file || '-'}
                    </td>

                    <td
                      style={{
                        ...excelTd,
                        padding: '5px 8px',
                        whiteSpace: 'normal',
                        verticalAlign: 'top',
                      }}
                    >
                      <button data-visual-action="destructive"
                        onClick={() => eliminaMaterialeCantiere(String(m.id))}
                        style={{
                          ...buttonSecondary,
                          backgroundColor: 'var(--ao-negative-bg)',
                          color: 'var(--ao-negative)',
                        }}
                      >
                        <Trash2 size={16} aria-hidden="true" /> Elimina
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}