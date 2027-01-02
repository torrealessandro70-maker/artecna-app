'use client'

import { IconaApp } from '../design/IconaApp'
import { useState, type CSSProperties, type ReactNode } from 'react'
import VistaOperativa from './VistaOperativa'

type Props = {
  soloAzioni?: boolean
  classificazione?: ReactNode
  cantieri: any[]
  registroCerca: string
  formatMoney: (v: any) => string

  ordinaRegistro: (...args: any[]) => void
  ordinaCantieriCampo: string
  ordinaCantieriDirezione: 'asc' | 'desc'
  setOrdinaCantieriCampo: (v: any) => void
  setOrdinaCantieriDirezione: (v: any) => void

  cantiereRegistroEdit: string | null

  cantiereRegistroNome: string
  setCantiereRegistroNome: (v: string) => void

  cantiereRegistroPreventivo: string
  setCantiereRegistroPreventivo: (v: string) => void

  cantiereRegistroInizio: string
  setCantiereRegistroInizio: (v: string) => void

  cantiereRegistroFine: string
  setCantiereRegistroFine: (v: string) => void

  cantiereRegistroConcluso: boolean
  setCantiereRegistroConcluso: (v: boolean) => void

  salvaModificaRegistroCantiere: (id: any) => void | Promise<void>
  annullaModificaRegistroCantiere: () => void
  preparaModificaRegistroCantiere: (c: any) => void
  eliminaCantiere: (nome: string, idCantiereCancellato: string) => void | Promise<void>

  excelBox: CSSProperties
  excelToolbar: CSSProperties
  excelTable: CSSProperties
  excelTh: CSSProperties
  excelTd: CSSProperties
  excelInput: CSSProperties

  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
}

export default function RegistroCantieriPanel({
  cantieri,
  soloAzioni = false,
  classificazione,
  registroCerca,
  formatMoney,
  ordinaRegistro,
  ordinaCantieriCampo,
  ordinaCantieriDirezione,
  setOrdinaCantieriCampo,
  setOrdinaCantieriDirezione,
  cantiereRegistroEdit,
  cantiereRegistroNome,
  setCantiereRegistroNome,
  cantiereRegistroPreventivo,
  setCantiereRegistroPreventivo,
  cantiereRegistroInizio,
  setCantiereRegistroInizio,
  cantiereRegistroFine,
  setCantiereRegistroFine,
  cantiereRegistroConcluso,
  setCantiereRegistroConcluso,
  salvaModificaRegistroCantiere,
  annullaModificaRegistroCantiere,
  preparaModificaRegistroCantiere,
  eliminaCantiere,
  excelBox,
  excelToolbar,
  excelTable,
  excelTh,
  excelTd,
  excelInput,
  buttonPrimary,
  buttonSecondary,
}: Props) {
  const [mostraModifica, setMostraModifica] = useState(false)
  const cantieriFiltrati = [...cantieri]
    .filter((c) =>
      String(c.nome || '')
        .toLowerCase()
        .includes(registroCerca.toLowerCase())
    )
    .sort((a, b) => {
      const valoreA = (a as any)[ordinaCantieriCampo] || ''
      const valoreB = (b as any)[ordinaCantieriCampo] || ''

      if (typeof valoreA === 'number') {
        return ordinaCantieriDirezione === 'asc'
          ? valoreA - valoreB
          : valoreB - valoreA
      }

      return ordinaCantieriDirezione === 'asc'
        ? String(valoreA).localeCompare(String(valoreB))
        : String(valoreB).localeCompare(String(valoreA))
    })

  const stileRegistro = (<style>{`.registro-cantieri-tabella input { box-sizing: border-box; max-width: 100%; min-width: 0; }
                    @container registro-cantieri (max-width: 900px) {
                      .registro-cantieri-tabella thead { display: none; }
                      .registro-cantieri-tabella, .registro-cantieri-tabella tbody, .registro-cantieri-tabella tr, .registro-cantieri-tabella td { display: block; width: 100%; min-width: 0; box-sizing: border-box; }
                      .registro-cantieri-tabella td::before { display: block; font-weight: 600; margin-bottom: 4px; }
                      .registro-cantieri-tabella td:nth-child(1)::before { content: 'Nome'; }
                      .registro-cantieri-tabella td:nth-child(2)::before { content: 'Preventivo'; }
                      .registro-cantieri-tabella td:nth-child(3)::before { content: 'Inizio'; }
                      .registro-cantieri-tabella td:nth-child(4)::before { content: 'Fine'; }
                      .registro-cantieri-tabella td:nth-child(5)::before { content: 'Concluso'; }
                    }`}</style>)
  const righeRegistro = cantieriFiltrati.map((c, i) => {
              const azioneModifica = (                      <button data-guida="ca-modifica" aria-label="Modifica cantiere" title="Modifica cantiere" data-visual-action="secondary" data-ao-compact=""
                        onClick={() => { preparaModificaRegistroCantiere(c); setMostraModifica(true) }}
                        style={buttonSecondary}
                      >
                        <IconaApp nome="Pencil" />
                      </button>)
              const riga = <tr data-festivi-cantiere={c.id}
                key={c.id || i}
                style={{
                  backgroundColor:
                    mostraModifica && cantiereRegistroEdit === c.id ? 'var(--ao-soft)' : 'var(--ao-surface)',
                }}
              >
                <td style={excelTd}>
                  {mostraModifica && cantiereRegistroEdit === c.id ? (
                    <input
                      data-guida="ca-nome" value={cantiereRegistroNome}
                      onChange={(e) =>
                        setCantiereRegistroNome(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    c.nome || '-'
                  )}
                </td>

                <td style={excelTd}>
                  {mostraModifica && cantiereRegistroEdit === c.id ? (
                    <input
                      data-guida="ca-preventivo" value={cantiereRegistroPreventivo}
                      onChange={(e) =>
                        setCantiereRegistroPreventivo(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    formatMoney(Number(c.preventivo || 0))
                  )}
                </td>

                <td style={excelTd}>
                  {mostraModifica && cantiereRegistroEdit === c.id ? (
                    <input
                      type="date"
                      data-guida="ca-inizio" value={cantiereRegistroInizio}
                      onChange={(e) =>
                        setCantiereRegistroInizio(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    c.data_inizio_lavori || '-'
                  )}
                </td>

                <td style={excelTd}>
                  {mostraModifica && cantiereRegistroEdit === c.id ? (
                    <input
                      type="date"
                      data-guida="ca-fine" value={cantiereRegistroFine}
                      onChange={(e) =>
                        setCantiereRegistroFine(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    c.data_fine_lavori || '-'
                  )}
                </td>

                <td style={excelTd}>
                  {mostraModifica && cantiereRegistroEdit === c.id ? (
                    <input
                      type="checkbox"
                      data-guida="ca-concluso" checked={cantiereRegistroConcluso}
                      onChange={(e) =>
                        setCantiereRegistroConcluso(e.target.checked)
                      }
                    />
                  ) : c.lavori_conclusi ? (
                    'Sì'
                  ) : (
                    'No'
                  )}
                </td>

                <td style={excelTd}>
                  {mostraModifica && cantiereRegistroEdit === c.id ? (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button data-guida="ca-salva" aria-label="Salva modifiche" title="Salva modifiche" data-visual-action="primary" data-ao-compact=""
                        onClick={() => salvaModificaRegistroCantiere(c.id)}
                        style={buttonPrimary}
                      >
                        <IconaApp nome="Save" />
                      </button>

                      <button data-guida="ca-annulla" aria-label="Annulla modifiche" title="Annulla modifiche" data-visual-action="secondary" data-ao-compact=""
                        onClick={annullaModificaRegistroCantiere}
                        style={buttonSecondary}
                      >
                        <IconaApp nome="X" />
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 6 }}>
                      {azioneModifica}

                      <button data-guida="ca-elimina" aria-label="Elimina cantiere" title="Elimina cantiere" data-visual-action="destructive" data-ao-compact=""
                        onClick={() => eliminaCantiere(
                          String(c.nome || ''),
                          String(c.id || '')
                        )}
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
              return mostraModifica && cantiereRegistroEdit === c.id ? (
                <VistaOperativa icona="Building2" key={c.id || i} titolo="Modifica cantiere" contesto={c.nome}
                  etichettaRitorno="← Torna al cantiere" onChiudi={() => setMostraModifica(false)}>
                  <div data-guida-scope="ca-modifica" className="modifica-cantiere-focus" style={{ width: '100%', minWidth: 0, containerType: 'inline-size', containerName: 'registro-cantieri' }}>
                    <table className="registro-cantieri-tabella" style={{ ...excelTable, width: '100%' }}><thead><tr>
                      {['Nome', 'Preventivo', 'Inizio', 'Fine', 'Concluso', 'Azioni'].map(t => <th key={t} style={excelTh}>{t}</th>)}
                    </tr></thead><tbody>{riga}</tbody></table>
                    {classificazione}
                  </div>

                </VistaOperativa>
              ) : soloAzioni ? <span key={c.id || i}>{azioneModifica}</span> : riga
            })
  if (soloAzioni) return <div style={{ minWidth: 0 }}>{stileRegistro}{righeRegistro}</div>

  return (
    <div style={excelBox}>
                  {stileRegistro}
      <div style={excelToolbar}>
        <strong><IconaApp nome="Building2" /> Registro cantieri</strong>
      </div>

      <div style={{ containerType: 'inline-size', containerName: 'registro-cantieri', minWidth: 0 }}>
        <table className="registro-cantieri-tabella" style={excelTable}>
          <thead>
            <tr>
              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'nome',
                    setOrdinaCantieriCampo,
                    setOrdinaCantieriDirezione,
                    ordinaCantieriCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Nome 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'preventivo',
                    setOrdinaCantieriCampo,
                    setOrdinaCantieriDirezione,
                    ordinaCantieriCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Preventivo 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'data_inizio_lavori',
                    setOrdinaCantieriCampo,
                    setOrdinaCantieriDirezione,
                    ordinaCantieriCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Inizio 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'data_fine_lavori',
                    setOrdinaCantieriCampo,
                    setOrdinaCantieriDirezione,
                    ordinaCantieriCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Fine 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'lavori_conclusi',
                    setOrdinaCantieriCampo,
                    setOrdinaCantieriDirezione,
                    ordinaCantieriCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Concluso 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th style={excelTh}>Azioni</th>
            </tr>
          </thead>

          <tbody>
            {righeRegistro}
          </tbody>
        </table>
      </div>
    </div>
  )
}