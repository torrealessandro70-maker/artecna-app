'use client'
import { oreRapportino, oreNelRiepilogoOperai } from './oreRapportino'
import { IconaApp } from '../design/IconaApp'
import DateLabel from '../design/final/DateLabel'

import type { CSSProperties } from 'react'

type Props = {
  rapportini: any[]
  registroCerca: string

  ordinaRegistro: (...args: any[]) => void

  ordinaRapportiniCampo: string
  ordinaRapportiniDirezione: 'asc' | 'desc'

  setOrdinaRapportiniCampo: (v: any) => void
  setOrdinaRapportiniDirezione: (v: any) => void

  rapportinoRegistroEdit: string | null

  rapportinoRegistroData: string
  setRapportinoRegistroData: (v: string) => void

  rapportinoRegistroCantiere: string
  setRapportinoRegistroCantiere: (v: string) => void

  rapportinoRegistroOperaio: string
  setRapportinoRegistroOperaio: (v: string) => void

  rapportinoRegistroOre: string
  setRapportinoRegistroOre: (v: string) => void

  rapportinoRegistroDescrizione: string
  setRapportinoRegistroDescrizione: (v: string) => void

  salvaModificaRegistroRapportino: (id: any) => void | Promise<void>
  annullaModificaRegistroRapportino: () => void

  preparaModificaRegistroRapportino: (r: any) => void
  eliminaRapportino: (id: any) => void | Promise<void>

  excelBox: CSSProperties
  excelToolbar: CSSProperties
  excelTable: CSSProperties
  excelTh: CSSProperties
  excelTd: CSSProperties
  excelInput: CSSProperties

  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
}

export default function RegistroRapportiniPanel({
  rapportini,
  registroCerca,
  ordinaRegistro,
  ordinaRapportiniCampo,
  ordinaRapportiniDirezione,
  setOrdinaRapportiniCampo,
  setOrdinaRapportiniDirezione,
  rapportinoRegistroEdit,
  rapportinoRegistroData,
  setRapportinoRegistroData,
  rapportinoRegistroCantiere,
  setRapportinoRegistroCantiere,
  rapportinoRegistroOperaio,
  setRapportinoRegistroOperaio,
  rapportinoRegistroOre,
  setRapportinoRegistroOre,
  rapportinoRegistroDescrizione,
  setRapportinoRegistroDescrizione,
  salvaModificaRegistroRapportino,
  annullaModificaRegistroRapportino,
  preparaModificaRegistroRapportino,
  eliminaRapportino,
  excelBox,
  excelToolbar,
  excelTable,
  excelTh,
  excelTd,
  excelInput,
  buttonPrimary,
  buttonSecondary,
}: Props) {
  const rapportiniFiltrati = [...rapportini]
    .filter(
      (r) =>
        String(r.cantiere || '')
          .toLowerCase()
          .includes(registroCerca.toLowerCase()) ||
        String(r.note || '-')
          .toLowerCase()
          .includes(registroCerca.toLowerCase())
    )
    .sort((a, b) => {
      const valoreA = (a as any)[ordinaRapportiniCampo] || ''
      const valoreB = (b as any)[ordinaRapportiniCampo] || ''

      if (typeof valoreA === 'number') {
        return ordinaRapportiniDirezione === 'asc'
          ? valoreA - valoreB
          : valoreB - valoreA
      }

      return ordinaRapportiniDirezione === 'asc'
        ? String(valoreA).localeCompare(String(valoreB))
        : String(valoreB).localeCompare(String(valoreA))
    })

  return (
    <div className="staff-owner" style={excelBox}>
      <div style={excelToolbar}>
        <strong><IconaApp nome="ClipboardList" /> Registro rapportini</strong>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={excelTable}>
          <thead>
            <tr>
              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'data',
                    setOrdinaRapportiniCampo,
                    setOrdinaRapportiniDirezione,
                    ordinaRapportiniCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Data 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'cantiere',
                    setOrdinaRapportiniCampo,
                    setOrdinaRapportiniDirezione,
                    ordinaRapportiniCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Cantiere 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'operai',
                    setOrdinaRapportiniCampo,
                    setOrdinaRapportiniDirezione,
                    ordinaRapportiniCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Operaio 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'ore',
                    setOrdinaRapportiniCampo,
                    setOrdinaRapportiniDirezione,
                    ordinaRapportiniCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Ore 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'note',
                    setOrdinaRapportiniCampo,
                    setOrdinaRapportiniDirezione,
                    ordinaRapportiniCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Descrizione 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th style={excelTh}>Azioni</th>
            </tr>
          </thead>

          <tbody>
            {rapportiniFiltrati.map((r, i) => (
              <tr
                key={r.id || i}
                style={{
                  backgroundColor:
                    rapportinoRegistroEdit === String(r.id)
                      ? 'var(--ao-soft)'
                      : 'var(--ao-surface)',
                }}
              >
                <td style={excelTd}>
                  {rapportinoRegistroEdit === String(r.id) ? (
                    <input aria-label="rapportino Registro Data" data-festivi-cantiere={r.cantiere_id}
                      type="date"
                      value={rapportinoRegistroData}
                      onChange={(e) =>
                        setRapportinoRegistroData(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    <DateLabel value={r.data}/>
                  )}
                </td>

                <td style={excelTd}>
                  {rapportinoRegistroEdit === String(r.id) ? (
                    <input aria-label="rapportino Registro Cantiere"
                      value={rapportinoRegistroCantiere}
                      onChange={(e) =>
                        setRapportinoRegistroCantiere(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    r.cantiere || '-'
                  )}
                </td>

                <td style={excelTd}>
                  {rapportinoRegistroEdit === String(r.id) ? (
                    <input aria-label="rapportino Registro Operaio"
                      value={rapportinoRegistroOperaio}
                      onChange={(e) =>
                        setRapportinoRegistroOperaio(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    oreNelRiepilogoOperai(r.operai || '-')
                  )}
                </td>

                <td style={excelTd}>
                  {rapportinoRegistroEdit === String(r.id) ? (
                    <input aria-label="rapportino Registro Ore"
                      value={rapportinoRegistroOre}
                      onChange={(e) =>
                        setRapportinoRegistroOre(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    oreRapportino(r.ore, '-')
                  )}
                </td>

                <td style={excelTd}>
                  {rapportinoRegistroEdit === String(r.id) ? (
                    <input aria-label="rapportino Registro Descrizione"
                      value={rapportinoRegistroDescrizione}
                      onChange={(e) =>
                        setRapportinoRegistroDescrizione(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    r.note || '-'
                  )}
                </td>

                <td style={excelTd}>
                  {rapportinoRegistroEdit === String(r.id) ? (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button aria-label="Salva modifiche" title="Salva modifiche" data-visual-action="primary" data-ao-compact=""
                        onClick={() => salvaModificaRegistroRapportino(r.id)}
                        style={buttonPrimary}
                      >
                        <IconaApp nome="Save" />
                      </button>

                      <button aria-label="Annulla modifiche" title="Annulla modifiche" data-visual-action="secondary" data-ao-compact=""
                        onClick={annullaModificaRegistroRapportino}
                        style={buttonSecondary}
                      >
                        <IconaApp nome="X" />
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button aria-label="Modifica rapportino" title="Modifica rapportino" data-visual-action="secondary" data-ao-compact=""
                        onClick={() => preparaModificaRegistroRapportino(r)}
                        style={buttonSecondary}
                      >
                        <IconaApp nome="Pencil" />
                      </button>

                      <button aria-label="Elimina rapportino" title="Elimina rapportino" data-visual-action="destructive" data-ao-compact=""
                        onClick={() => eliminaRapportino(r.id)}
                        style={{
                          ...buttonSecondary,
                          backgroundColor: 'var(--ao-negative-bg)',
                          color: 'var(--ao-negative)',
                        }}
                      >
                        <IconaApp nome="Trash2" />
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}