// app/components/RegistroPagamentiOperaiPanel.tsx

'use client'
import { IconaApp } from '../design/IconaApp'
import DateLabel from '../design/final/DateLabel'

import type { CSSProperties } from 'react'

type Props = {
  pagamentiOperai: any[]
  registroCerca: string
  formatMoney: (v: any) => string

  ordinaRegistro: (...args: any[]) => void
  ordinaPagamentiCampo: string
  ordinaPagamentiDirezione: 'asc' | 'desc'
  setOrdinaPagamentiCampo: (v: any) => void
  setOrdinaPagamentiDirezione: (v: any) => void

  pagamentoOperaioRegistroEdit: string | null

  pagamentoOperaioRegistroNome: string
  setPagamentoOperaioRegistroNome: (v: string) => void

  pagamentoOperaioRegistroImporto: string
  setPagamentoOperaioRegistroImporto: (v: string) => void

  pagamentoOperaioRegistroData: string
  setPagamentoOperaioRegistroData: (v: string) => void

  pagamentoOperaioRegistroMetodo: string
  setPagamentoOperaioRegistroMetodo: (v: string) => void

  pagamentoOperaioRegistroNota: string
  setPagamentoOperaioRegistroNota: (v: string) => void

  salvaModificaRegistroPagamentoOperaio: (id: any) => void | Promise<void>
  annullaModificaRegistroPagamentoOperaio: () => void
  preparaModificaRegistroPagamentoOperaio: (p: any) => void
  eliminaPagamentoOperaio: (id: any) => void | Promise<void>

  excelBox: CSSProperties
  excelToolbar: CSSProperties
  excelTable: CSSProperties
  excelTh: CSSProperties
  excelTd: CSSProperties
  excelInput: CSSProperties
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
}

export default function RegistroPagamentiOperaiPanel({
  pagamentiOperai,
  registroCerca,
  formatMoney,
  ordinaRegistro,
  ordinaPagamentiCampo,
  ordinaPagamentiDirezione,
  setOrdinaPagamentiCampo,
  setOrdinaPagamentiDirezione,
  pagamentoOperaioRegistroEdit,
  pagamentoOperaioRegistroNome,
  setPagamentoOperaioRegistroNome,
  pagamentoOperaioRegistroImporto,
  setPagamentoOperaioRegistroImporto,
  pagamentoOperaioRegistroData,
  setPagamentoOperaioRegistroData,
  pagamentoOperaioRegistroMetodo,
  setPagamentoOperaioRegistroMetodo,
  pagamentoOperaioRegistroNota,
  setPagamentoOperaioRegistroNota,
  salvaModificaRegistroPagamentoOperaio,
  annullaModificaRegistroPagamentoOperaio,
  preparaModificaRegistroPagamentoOperaio,
  eliminaPagamentoOperaio,
  excelBox,
  excelToolbar,
  excelTable,
  excelTh,
  excelTd,
  excelInput,
  buttonPrimary,
  buttonSecondary,
}: Props) {
  const pagamentiFiltrati = [...pagamentiOperai]
    .filter((p) =>
      String(p.operaio_nome || '')
        .toLowerCase()
        .includes(registroCerca.toLowerCase())
    )
    .sort((a, b) => {
      const valoreA = (a as any)[ordinaPagamentiCampo] || ''
      const valoreB = (b as any)[ordinaPagamentiCampo] || ''

      if (typeof valoreA === 'number') {
        return ordinaPagamentiDirezione === 'asc'
          ? valoreA - valoreB
          : valoreB - valoreA
      }

      return ordinaPagamentiDirezione === 'asc'
        ? String(valoreA).localeCompare(String(valoreB))
        : String(valoreB).localeCompare(String(valoreA))
    })

  return (
    <div className="staff-owner" style={excelBox}>
      <div
        style={{
          ...excelToolbar,
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: 4,
        }}
      >
        <strong><IconaApp nome="CreditCard" /> Registro pagamenti operai</strong>

        <span
          style={{
            fontSize: 12,
            color: 'var(--ao-muted)',
            fontWeight: 500,
          }}
        >
          Gestione pagamenti e movimenti operai
        </span>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={excelTable}>
          <thead>
            <tr>
              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'operaio_nome',
                    setOrdinaPagamentiCampo,
                    setOrdinaPagamentiDirezione,
                    ordinaPagamentiCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Operaio 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'importo',
                    setOrdinaPagamentiCampo,
                    setOrdinaPagamentiDirezione,
                    ordinaPagamentiCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Importo 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'data_pagamento',
                    setOrdinaPagamentiCampo,
                    setOrdinaPagamentiDirezione,
                    ordinaPagamentiCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Data 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'metodo',
                    setOrdinaPagamentiCampo,
                    setOrdinaPagamentiDirezione,
                    ordinaPagamentiCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Metodo 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'nota',
                    setOrdinaPagamentiCampo,
                    setOrdinaPagamentiDirezione,
                    ordinaPagamentiCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Nota 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th style={excelTh}>Azioni</th>
            </tr>
          </thead>

          <tbody>
            {pagamentiFiltrati.map((p, i) => (
              <tr
                key={p.id || i}
                style={{
                  backgroundColor:
                    pagamentoOperaioRegistroEdit === String(p.id)
                      ? 'var(--ao-soft)'
                      : 'var(--ao-surface)',
                }}
              >
                <td style={excelTd}>
                  {pagamentoOperaioRegistroEdit === String(p.id) ? (
                    <input aria-label="pagamento Operaio Registro Nome"
                      value={pagamentoOperaioRegistroNome}
                      onChange={(e) =>
                        setPagamentoOperaioRegistroNome(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    p.operaio_nome || '-'
                  )}
                </td>

                <td style={excelTd}>
                  {pagamentoOperaioRegistroEdit === String(p.id) ? (
                    <input aria-label="pagamento Operaio Registro Importo"
                      value={pagamentoOperaioRegistroImporto}
                      onChange={(e) =>
                        setPagamentoOperaioRegistroImporto(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    formatMoney(Number(p.importo || 0))
                  )}
                </td>

                <td style={excelTd}>
                  {pagamentoOperaioRegistroEdit === String(p.id) ? (
                    <input aria-label="pagamento Operaio Registro Data"
                      type="date"
                      value={pagamentoOperaioRegistroData}
                      onChange={(e) =>
                        setPagamentoOperaioRegistroData(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    <DateLabel value={p.data_pagamento}/>
                  )}
                </td>

                <td style={excelTd}>
                  {pagamentoOperaioRegistroEdit === String(p.id) ? (
                    <input aria-label="pagamento Operaio Registro Metodo"
                      value={pagamentoOperaioRegistroMetodo}
                      onChange={(e) =>
                        setPagamentoOperaioRegistroMetodo(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    p.metodo || '-'
                  )}
                </td>

                <td style={excelTd}>
                  {pagamentoOperaioRegistroEdit === String(p.id) ? (
                    <input aria-label="pagamento Operaio Registro Nota"
                      value={pagamentoOperaioRegistroNota}
                      onChange={(e) =>
                        setPagamentoOperaioRegistroNota(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    p.nota || '-'
                  )}
                </td>

                <td style={excelTd}>
                  {pagamentoOperaioRegistroEdit === String(p.id) ? (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button aria-label="Salva modifiche" title="Salva modifiche" data-visual-action="primary" data-ao-compact=""
                        onClick={() =>
                          salvaModificaRegistroPagamentoOperaio(p.id)
                        }
                        style={buttonPrimary}
                      >
                        <IconaApp nome="Save" />
                      </button>

                      <button aria-label="Annulla modifiche" title="Annulla modifiche" data-visual-action="secondary" data-ao-compact=""
                        onClick={annullaModificaRegistroPagamentoOperaio}
                        style={buttonSecondary}
                      >
                        <IconaApp nome="X" />
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button aria-label="Modifica pagamento" title="Modifica pagamento" data-visual-action="secondary" data-ao-compact=""
                        onClick={() =>
                          preparaModificaRegistroPagamentoOperaio(p)
                        }
                        style={buttonSecondary}
                      >
                        <IconaApp nome="Pencil" />
                      </button>

                      <button aria-label="Elimina pagamento" title="Elimina pagamento" data-visual-action="destructive" data-ao-compact=""
                        onClick={() => eliminaPagamentoOperaio(p.id)}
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