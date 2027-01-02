'use client'
import { IconaApp } from '../design/IconaApp'
import DateLabel from '../design/final/DateLabel'

import type { CSSProperties } from 'react'
import type { Timbratura } from '../types'
import RegistroTimbratureRiepilogo from './RegistroTimbratureRiepilogo'

type Props = {
  queryRicerca: string
  timbratureFiltrateRegistro: any[]
  calcolaOre: (t: Timbratura) => number
  calcolaCostoTimbratura: (t: any) => number
  formatMoney: (v: any) => string
  excelTable: CSSProperties
  excelTh: CSSProperties
  excelTd: CSSProperties
  excelInput: CSSProperties
  ordinaRegistro: (...args: any[]) => void
  setOrdinaTimbratureCampo: (v: any) => void
  setOrdinaTimbratureDirezione: (v: any) => void
  ordinaTimbratureCampo: string
  ordinaTimbratureDirezione: 'asc' | 'desc'
  timbraturaRegistroEdit: string | null
  timbraturaRegistroData: string
  setTimbraturaRegistroData: (v: string) => void
  timbraturaRegistroOperaio: string
  setTimbraturaRegistroOperaio: (v: string) => void
  timbraturaRegistroCantiere: string
  setTimbraturaRegistroCantiere: (v: string) => void
  timbraturaRegistroEntrata: string
  setTimbraturaRegistroEntrata: (v: string) => void
  timbraturaRegistroUscita: string
  setTimbraturaRegistroUscita: (v: string) => void
  timbraturaRegistroPausa: string
  setTimbraturaRegistroPausa: (v: string) => void
  operaiAnagrafica: any[]
  cantieri: any[]
  calcolaOreTimbratura: (entrata?: string, uscita?: string) => any
  salvaModificaRegistroTimbratura: (id: any) => void | Promise<void>
  annullaModificaRegistroTimbratura: () => void
  preparaModificaRegistroTimbratura: (t: any) => void
  eliminaTimbratura: (id: any) => void | Promise<void>
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
}

export default function RegistroTimbraturePanel({
  queryRicerca,
  timbratureFiltrateRegistro,
  calcolaOre,
  calcolaCostoTimbratura,
  formatMoney,
  excelTable,
  excelTh,
  excelTd,
  excelInput,
  ordinaRegistro,
  setOrdinaTimbratureCampo,
  setOrdinaTimbratureDirezione,
  ordinaTimbratureCampo,
  ordinaTimbratureDirezione,
  timbraturaRegistroEdit,
  timbraturaRegistroData,
  setTimbraturaRegistroData,
  timbraturaRegistroOperaio,
  setTimbraturaRegistroOperaio,
  timbraturaRegistroCantiere,
  setTimbraturaRegistroCantiere,
  timbraturaRegistroEntrata,
  setTimbraturaRegistroEntrata,
  timbraturaRegistroUscita,
  setTimbraturaRegistroUscita,
  timbraturaRegistroPausa,
  setTimbraturaRegistroPausa,
  operaiAnagrafica,
  cantieri,
  calcolaOreTimbratura,
  salvaModificaRegistroTimbratura,
  annullaModificaRegistroTimbratura,
  preparaModificaRegistroTimbratura,
  eliminaTimbratura,
  buttonPrimary,
  buttonSecondary,
}: Props) {

  const cerca = queryRicerca.trim().toLowerCase()
  const evidenziaTesto = (testo: string) => {
    if (!cerca) return testo
    const segmenti = []
    const normalizzato = testo.toLowerCase()
    let posizione = 0
    let indice = normalizzato.indexOf(cerca)
    while (indice !== -1) {
      segmenti.push(testo.slice(posizione, indice))
      segmenti.push(<mark key={indice}>{testo.slice(indice, indice + cerca.length)}</mark>)
      posizione = indice + cerca.length
      indice = normalizzato.indexOf(cerca, posizione)
    }
    segmenti.push(testo.slice(posizione))
    return segmenti
  }

  const formattaOreLavorate = (ore: number) => {
    const minutiTotali = Math.round(ore * 60)
    const oreIntere = Math.floor(minutiTotali / 60)
    const minuti = minutiTotali % 60
    return minuti === 0
      ? `${oreIntere} ${oreIntere === 1 ? 'ora' : 'ore'}`
      : `${oreIntere}h ${minuti}m`
  }

  const timbratureOrdinate = [...timbratureFiltrateRegistro].sort((a, b) => {
    const valoreA = (a as any)[ordinaTimbratureCampo] || ''
    const valoreB = (b as any)[ordinaTimbratureCampo] || ''

    return ordinaTimbratureDirezione === 'asc'
      ? String(valoreA).localeCompare(String(valoreB))
      : String(valoreB).localeCompare(String(valoreA))
  })

  return (
    <div className="staff-owner">
     <RegistroTimbratureRiepilogo
  timbratureFiltrateRegistro={timbratureFiltrateRegistro}
  calcolaOre={calcolaOre}
  calcolaCostoTimbratura={calcolaCostoTimbratura}
  formatMoney={formatMoney}
/>

      <div style={{ overflowX: 'auto' }}>
        <table style={excelTable}>
          <thead>
            <tr>
              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'data',
                    setOrdinaTimbratureCampo,
                    setOrdinaTimbratureDirezione,
                    ordinaTimbratureCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Data 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'operaio_nome',
                    setOrdinaTimbratureCampo,
                    setOrdinaTimbratureDirezione,
                    ordinaTimbratureCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Operaio 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'cantiere',
                    setOrdinaTimbratureCampo,
                    setOrdinaTimbratureDirezione,
                    ordinaTimbratureCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Cantiere 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'ora_entrata',
                    setOrdinaTimbratureCampo,
                    setOrdinaTimbratureDirezione,
                    ordinaTimbratureCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Entrata 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th
                style={{ ...excelTh, cursor: 'pointer' }}
                onClick={() =>
                  ordinaRegistro(
                    'ora_uscita',
                    setOrdinaTimbratureCampo,
                    setOrdinaTimbratureDirezione,
                    ordinaTimbratureCampo
                  )
                }
              ><button type="button" className="e9-sort-control">
                Uscita 
              <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

              <th style={excelTh}>Pausa</th>
              <th style={excelTh}>Fascia oraria</th>
              <th style={excelTh}>Ore lavorate</th>
              <th style={excelTh}>Azioni</th>
            </tr>
          </thead>

          <tbody>
            {timbratureOrdinate.map((t, i) => (
              <tr
                key={t.id || i}
                style={{
                  backgroundColor:
                    timbraturaRegistroEdit === String(t.id)
                      ? 'var(--ao-soft)'
                      : 'var(--ao-surface)',
                }}
              >
                <td style={excelTd}>
                  {timbraturaRegistroEdit === String(t.id) ? (
                    <input aria-label="timbratura Registro Data" data-festivi-cantiere={t.cantiere_id}
                      type="date"
                      value={timbraturaRegistroData}
                      onChange={(e) =>
                        setTimbraturaRegistroData(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    <DateLabel value={t.data}/>
                  )}
                </td>

                <td style={excelTd}>
                  {timbraturaRegistroEdit === String(t.id) ? (
                    <select aria-label="timbratura Registro Operaio"
                      value={timbraturaRegistroOperaio}
                      onChange={(e) =>
                        setTimbraturaRegistroOperaio(e.target.value)
                      }
                      style={excelInput}
                    >
                      <option value="">Seleziona operaio</option>
                      {operaiAnagrafica
                        .filter((o) => o.stato !== 'inattivo')
                        .map((o) => (
                          <option key={o.id || o.nome} value={o.nome}>
                            {o.nome}
                          </option>
                        ))}
                    </select>
                  ) : (
                    evidenziaTesto(t.operaio_nome || '-')
                  )}
                </td>

                <td style={excelTd}>
                  {timbraturaRegistroEdit === String(t.id) ? (
                    <select aria-label="timbratura Registro Cantiere"
                      value={timbraturaRegistroCantiere}
                      onChange={(e) =>
                        setTimbraturaRegistroCantiere(e.target.value)
                      }
                      style={excelInput}
                    >
                      <option value="">Seleziona cantiere</option>
                      {cantieri
                        .filter((c) => !c.lavori_conclusi)
                        .map((c) => (
                          <option key={c.id || c.nome} value={c.nome}>
                            {c.nome}
                          </option>
                        ))}
                    </select>
                  ) : (
                    evidenziaTesto(t.cantiere || '-')
                  )}
                </td>

                <td style={excelTd}>
                  {timbraturaRegistroEdit === String(t.id) ? (
                    <input aria-label="timbratura Registro Entrata"
                      type="time"
                      value={timbraturaRegistroEntrata}
                      onChange={(e) =>
                        setTimbraturaRegistroEntrata(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    t.ora_entrata || '-'
                  )}
                </td>

                <td style={excelTd}>
                  {timbraturaRegistroEdit === String(t.id) ? (
                    <input aria-label="timbratura Registro Uscita"
                      type="time"
                      value={timbraturaRegistroUscita}
                      onChange={(e) =>
                        setTimbraturaRegistroUscita(e.target.value)
                      }
                      style={excelInput}
                    />
                  ) : (
                    t.ora_uscita || '-'
                  )}
                </td>

                <td style={excelTd}>
                  {timbraturaRegistroEdit === String(t.id) ? (
                    <select
                      value={timbraturaRegistroPausa}
                      onChange={(e) => setTimbraturaRegistroPausa(e.target.value)}
                      style={excelInput}
                      aria-label="Pausa"
                    >
                      <option value="0">Nessuna</option>
                      <option value="15">15 minuti</option>
                      <option value="30">30 minuti</option>
                      <option value="45">45 minuti</option>
                      <option value="60">60 minuti</option>
                      <option value="90">90 minuti</option>
                    </select>
                  ) : Number(t.pausa_minuti || 0) > 0 ? (
                    `${Number(t.pausa_minuti)} min`
                  ) : (
                    '-'
                  )}
                </td>

                <td style={excelTd}>
                  {timbraturaRegistroEdit === String(t.id)
                    ? calcolaOreTimbratura(
                        timbraturaRegistroEntrata,
                        timbraturaRegistroUscita
                      )
                    : calcolaOreTimbratura(t.ora_entrata, t.ora_uscita)}
                </td>

                <td style={excelTd}>
                  {formattaOreLavorate(calcolaOre(
                    timbraturaRegistroEdit === String(t.id)
                      ? {
                          ...t,
                          ora_entrata: timbraturaRegistroEntrata,
                          ora_uscita: timbraturaRegistroUscita,
                          pausa_minuti: Number(timbraturaRegistroPausa || 0),
                        }
                      : t
                  ))}
                </td>

                <td style={excelTd}>
                  {timbraturaRegistroEdit === String(t.id) ? (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button aria-label="Salva modifiche" title="Salva modifiche" data-visual-action="primary" data-ao-compact=""
                        onClick={() => salvaModificaRegistroTimbratura(t.id)}
                        style={buttonPrimary}
                      >
                        <IconaApp nome="Save" />
                      </button>

                      <button aria-label="Annulla modifiche" title="Annulla modifiche" data-visual-action="secondary" data-ao-compact=""
                        onClick={annullaModificaRegistroTimbratura}
                        style={buttonSecondary}
                      >
                        <IconaApp nome="X" />
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button aria-label="Modifica timbratura" title="Modifica timbratura" data-visual-action="secondary" data-ao-compact=""
                        onClick={() => preparaModificaRegistroTimbratura(t)}
                        style={buttonSecondary}
                      >
                        <IconaApp nome="Pencil" />
                      </button>

                      <button aria-label="Elimina timbratura" title="Elimina timbratura" data-visual-action="destructive" data-ao-compact=""
                        onClick={() => eliminaTimbratura(t.id)}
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