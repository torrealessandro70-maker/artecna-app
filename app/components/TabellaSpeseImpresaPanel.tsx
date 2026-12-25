'use client'
import { IconaApp } from '../design/IconaApp'
import DateLabel from '../design/final/DateLabel'

import { useState, type CSSProperties, type Dispatch, type SetStateAction } from 'react'
import { VOCI_SPESE } from '../engines/fatture/speseMezzi'
import { useSpeseFattura } from '../hooks/useSpeseFattura'

const gruppi = [...new Set(VOCI_SPESE.map(v => v.gruppo))]
const normalizzaMezzo = (testo: string) => testo.toLocaleLowerCase('it-IT').replace(/[\s-]+/g, '')

type Props = {
  mostraRiepilogo?: boolean
  speseImpresa: any[]
  filtroSpeseImpresa: string
  setFiltroSpeseImpresa: Dispatch<SetStateAction<string>>
  tabellaSpeseImpresaAperta: boolean
  setTabellaSpeseImpresaAperta: Dispatch<SetStateAction<boolean>>
  ordineSpeseCampo: string
  ordineSpeseDirezione: 'asc' | 'desc'
  ordinaSpeseImpresa: (campo: string) => void

  formatMoney: (valore: any) => string

  inputStyle: CSSProperties
  buttonSecondary: CSSProperties
  excelTable: CSSProperties
  excelTh: CSSProperties
  excelTd: CSSProperties
}

export default function TabellaSpeseImpresaPanel({
  mostraRiepilogo = true,
  speseImpresa,
  filtroSpeseImpresa,
  setFiltroSpeseImpresa,
  tabellaSpeseImpresaAperta,
  setTabellaSpeseImpresaAperta,
  ordineSpeseCampo,
  ordineSpeseDirezione,
  ordinaSpeseImpresa,
  formatMoney,
  inputStyle,
  buttonSecondary,
  excelTable,
  excelTh,
  excelTd,
}: Props) {
  const { perRiga, errore, caricamento } = useSpeseFattura(tabellaSpeseImpresaAperta ? speseImpresa : null)
  const [gruppo, setGruppo] = useState('')
  const [tipo, setTipo] = useState('')
  const [mezzo, setMezzo] = useState('')
  const cercaMezzo = (gruppo || VOCI_SPESE.find(v => v.id === tipo)?.gruppo) !== 'Manutenzioni'
  const ricerca = normalizzaMezzo(mezzo)
  const filtriDisabilitati = caricamento || errore || (!!filtroSpeseImpresa && filtroSpeseImpresa !== 'spesa_generale')
  const campo = { ...inputStyle, marginBottom: 0, minWidth: 0 }
  function azzeraDettaglio() {
    setGruppo('')
    setTipo('')
    setMezzo('')
  }
  const righe = !tabellaSpeseImpresaAperta ? [] : speseImpresa
    .filter(s => !filtroSpeseImpresa || s.categoria === filtroSpeseImpresa)
    .map(spesa => {
      const dato = spesa.categoria === 'spesa_generale' ? perRiga.get(spesa.riga_fattura_id) : undefined
      const dettaglio = dato && dato.fatturaId === spesa.fattura_id ? dato : undefined
      return { spesa, dettaglio }
    })
    .filter(({ dettaglio }) =>
      (!gruppo || dettaglio?.voce.gruppo === gruppo) &&
      (!tipo || dettaglio?.voce.id === tipo) &&
      (!ricerca || (dettaglio && normalizzaMezzo(dettaglio.mezzo).includes(ricerca)))
    )

  return (
    <>
      {mostraRiepilogo && <>
      <h3 style={{ marginTop: 30 }}><IconaApp nome="Building2" /> Costi generali impresa</h3>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 10,
          marginBottom: 16,
        }}
      >
        <div style={{ padding: 12, border: '1px solid var(--ao-divider)', borderRadius: 8 }}>
          <strong><IconaApp nome="Wrench" /> Attrezzi / beni ditta</strong>
          <div style={{ marginTop: 6, fontSize: 20, fontWeight: 700 }}>
            {formatMoney(
              speseImpresa
                .filter((s) => s.categoria === 'attrezzo_ditta')
                .reduce((tot, s) => tot + Number(s.importo || 0), 0)
            )}
          </div>
        </div>

        <div style={{ padding: 12, border: '1px solid var(--ao-divider)', borderRadius: 8 }}>
          <strong><IconaApp nome="Warehouse" /> Magazzino</strong>
          <div style={{ marginTop: 6, fontSize: 20, fontWeight: 700 }}>
            {formatMoney(
              speseImpresa
                .filter((s) => s.categoria === 'magazzino')
                .reduce((tot, s) => tot + Number(s.importo || 0), 0)
            )}
          </div>
        </div>

        <div style={{ padding: 12, border: '1px solid var(--ao-divider)', borderRadius: 8 }}>
          <strong><IconaApp nome="Files" /> Spese generali</strong>
          <div style={{ marginTop: 6, fontSize: 20, fontWeight: 700 }}>
            {formatMoney(
              speseImpresa
                .filter((s) => s.categoria === 'spesa_generale')
                .reduce((tot, s) => tot + Number(s.importo || 0), 0)
            )}
          </div>
        </div>

        <div
          style={{
            padding: 12,
            border: '2px solid #dc2626',
            borderRadius: 8,
            background: 'var(--ao-negative-bg)',
          }}
        >
          <strong><IconaApp nome="TrendingDown" /> Totale costi generali</strong>
          <div
            style={{
              marginTop: 6,
              fontSize: 20,
              fontWeight: 700,
              color: 'var(--ao-negative)',
            }}
          >
            {formatMoney(
              speseImpresa.reduce((tot, s) => tot + Number(s.importo || 0), 0)
            )}
          </div>
        </div>
      </div>

      </>}

      <button
        type="button"
        aria-expanded={tabellaSpeseImpresaAperta}
        onClick={() =>
          setTabellaSpeseImpresaAperta(!tabellaSpeseImpresaAperta)
        }
        style={{ ...buttonSecondary, marginBottom: 10 }}
      >
        {tabellaSpeseImpresaAperta
          ? <><IconaApp nome="ChevronUp" /> Nascondi dettaglio spese</>
          : <><IconaApp nome="ClipboardList" /> Mostra dettaglio spese</>}
      </button>

      {tabellaSpeseImpresaAperta && (
        <>
          <div
            role="group"
            aria-label="Filtri dettaglio spese"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 12rem), 1fr))',
              alignItems: 'end',
              gap: 10,
              marginBottom: 10,
            }}
          >
            <label>Categoria
              <select
                value={filtroSpeseImpresa}
                onChange={e => {
                  setFiltroSpeseImpresa(e.target.value)
                  if (e.target.value && e.target.value !== 'spesa_generale') azzeraDettaglio()
                }}
                style={campo}
              >
                <option value="">Tutte le categorie</option>
                <option value="attrezzo_ditta">Attrezzi / beni ditta</option>
                <option value="magazzino">Magazzino</option>
                <option value="spesa_generale">Spese generali</option>
                <option value="storno_escluso">Storni esclusi</option>
              </select>
            </label>
            <label>Gruppo
              <select value={gruppo} disabled={filtriDisabilitati} style={campo}
                onChange={e => {
                  setGruppo(e.target.value)
                  setTipo('')
                  if (e.target.value === 'Manutenzioni') setMezzo('')
                }}>
                <option value="">Tutti i gruppi</option>
                {gruppi.map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
            <label>Tipo di spesa
              <select value={tipo} disabled={filtriDisabilitati} style={campo}
                onChange={e => {
                  setTipo(e.target.value)
                  if (VOCI_SPESE.find(v => v.id === e.target.value)?.gruppo === 'Manutenzioni') setMezzo('')
                }}>
                <option value="">Tutte le voci</option>
                {VOCI_SPESE.filter(v => !gruppo || v.gruppo === gruppo).map(v =>
                  <option key={v.id} value={v.id}>{v.nome}</option>
                )}
              </select>
            </label>
            <label>Targa o nome del mezzo
              <input type="search" value={mezzo} disabled={filtriDisabilitati || !cercaMezzo} style={campo}
                placeholder="Cerca mezzo" onChange={e => setMezzo(e.target.value)} />
            </label>
            <button type="button" onClick={() => { setFiltroSpeseImpresa(''); azzeraDettaglio() }} style={buttonSecondary}>
              Azzera filtro
            </button>
          </div>
          {caricamento && <p role="status">Caricamento delle voci mezzi e manutenzioni…</p>}
          {errore && <p role="alert">Dettagli di mezzi e manutenzioni non disponibili. Chiudi e riapri il dettaglio spese per riprovare.</p>}
          {!caricamento && !errore && !righe.length && <p role="status">Nessuna spesa corrisponde ai filtri.</p>}

          <div
            style={{
              maxHeight: 360,
              overflow: 'auto',
              border: '1px solid var(--ao-border)',
              borderRadius: 'var(--ao-radius)',
              background: 'var(--ao-surface)',
              marginBottom: 20,
            }}
          >
            <table
              style={{
                ...excelTable,
                tableLayout: 'auto',
                width: 'max-content',
                minWidth: '100%',
              }}
            >
              <thead>
                <tr>
                  <th
                    style={{ ...excelTh, cursor: 'pointer' }}
                    onClick={() => ordinaSpeseImpresa('categoria')}
                  ><button type="button" className="e9-sort-control">
                    Categoria
                  <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

                  <th
                    style={{ ...excelTh, cursor: 'pointer' }}
                    onClick={() => ordinaSpeseImpresa('descrizione')}
                  ><button type="button" className="e9-sort-control">
                    Descrizione
                  <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

                  <th
                    style={{ ...excelTh, cursor: 'pointer' }}
                    onClick={() => ordinaSpeseImpresa('fornitore')}
                  ><button type="button" className="e9-sort-control">
                    Fornitore
                  <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

                  <th
                    style={{ ...excelTh, cursor: 'pointer' }}
                    onClick={() => ordinaSpeseImpresa('data_documento')}
                  ><button type="button" className="e9-sort-control">
                    Data
                  <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

                  <th
                    style={{ ...excelTh, cursor: 'pointer' }}
                    onClick={() => ordinaSpeseImpresa('importo')}
                  ><button type="button" className="e9-sort-control">
                    Importo
                  <span aria-hidden="true" className="e9-sort-indicator"><IconaApp nome="ArrowUpDown" /></span></button></th>

                  <th style={excelTh}>File</th>
                </tr>
              </thead>

              <tbody>
                {righe
                  .sort(({ spesa: a }, { spesa: b }) => {
                    const valoreA = a[ordineSpeseCampo] ?? ''
                    const valoreB = b[ordineSpeseCampo] ?? ''

                    if (
                      typeof valoreA === 'number' &&
                      typeof valoreB === 'number'
                    ) {
                      return ordineSpeseDirezione === 'asc'
                        ? valoreA - valoreB
                        : valoreB - valoreA
                    }

                    return ordineSpeseDirezione === 'asc'
                      ? String(valoreA).localeCompare(String(valoreB))
                      : String(valoreB).localeCompare(String(valoreA))
                  })
                  .map(({ spesa: s, dettaglio }, i) => (
                    <tr key={s.id || i}>
                      <td style={excelTd}>
                        {dettaglio ? <>
                          <strong>{dettaglio.voce.gruppo} · {dettaglio.voce.nome}</strong>
                          {dettaglio.mezzo && <div>{dettaglio.mezzo}</div>}
                        </> : s.categoria}
                      </td>
                      <td style={excelTd}>{s.descrizione}</td>
                      <td style={excelTd}>{s.fornitore}</td>
                      <td style={excelTd}><DateLabel value={s.data_documento}/></td>
                      <td style={excelTd}>
                        {formatMoney(Number(s.importo || 0))}
                      </td>
                      <td style={excelTd}>{s.nome_file || '-'}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  )
}