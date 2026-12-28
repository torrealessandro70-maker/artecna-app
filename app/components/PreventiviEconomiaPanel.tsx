'use client'

import { approvazioneInCorso } from '../engines/preventivo/salvataggio'
import { eliminaPreventivoConFile } from '../utils/eliminazionePreventivo'
import { importoContrattoPreventivo } from '../engines/economia/accordiContrattuali'

import { useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { PreventivoCantiere } from '../types'

type Props = {
  contratto?: { cantiereId: string; preventivoId?: string | null; seleziona: (cantiereId: string, preventivoId: string) => Promise<void> }
  preventivoCantiere: number
  mostraPreventiviCantiere: boolean
  setMostraPreventiviCantiere: (v: boolean) => void
  preventivi: PreventivoCantiere[]
  setPreventivi: React.Dispatch<React.SetStateAction<PreventivoCantiere[]>>
  cantiereScheda: string
  formatMoney: (v: number) => string
  parseImporto: (v: string | number | undefined) => number
  supabase: SupabaseClient
  caricaEconomia: () => Promise<void>
  buttonSecondary: React.CSSProperties
}

export default function PreventiviEconomiaPanel({
  contratto,
  mostraPreventiviCantiere,
  setMostraPreventiviCantiere,
  preventivi,
  setPreventivi,
  cantiereScheda,
  formatMoney,
  parseImporto,
  supabase,
  caricaEconomia,
  buttonSecondary,
}: Props) {
  const [contrattoOccupato, setContrattoOccupato] = useState(false)
  const contrattoInCorso = useRef(false)
  const scegliContratto = async (p: PreventivoCantiere) => {
    if (!contratto || p.natura === 'integrativo' || !p.id || p.cantiere_id !== contratto.cantiereId || contrattoInCorso.current) return
    const vecchio = preventivi.find(v => v.id === contratto.preventivoId && v.natura !== 'integrativo')
    const descrivi = (v: PreventivoCantiere) => `${v.nome_file || 'Preventivo'} — ${formatMoney(Number(v.importo_totale || 0))}`
    const testo = contratto.preventivoId
      ? `Questo cantiere ha già un preventivo contrattuale. Vuoi sostituirlo con questo preventivo?${vecchio ? `\nAttuale: ${descrivi(vecchio)}` : ''}`
      : 'Impostare questo preventivo come preventivo contrattuale del cantiere?'
    if (!confirm(`${testo}\nNuovo: ${descrivi(p)}`)) return
    contrattoInCorso.current = true
    setContrattoOccupato(true)
    try { await contratto.seleziona(contratto.cantiereId, p.id) }
    catch (error) { alert(error instanceof Error ? error.message : 'Salvataggio non riuscito.') }
    finally { contrattoInCorso.current = false; setContrattoOccupato(false) }
  }
  const [anteprimeAperte, setAnteprimeAperte] = useState<Record<string, boolean>>({})
  const preventiviCantiere = preventivi.filter(
    (preventivo) => contratto
      ? preventivo.cantiere_id === contratto.cantiereId || (!preventivo.cantiere_id && preventivo.cantiere === cantiereScheda)
      : preventivo.cantiere === cantiereScheda
  )
  const importoUsato = (preventivo: PreventivoCantiere) =>
    parseImporto(
      preventivo.importo_corretto &&
        String(preventivo.importo_corretto).trim() !== ''
        ? preventivo.importo_corretto
        : preventivo.importo_totale
    )
  const preventivoContrattuale = contratto?.preventivoId
    ? preventiviCantiere.find(p => p.id === contratto.preventivoId && p.natura !== 'integrativo')
    : undefined

  return (
    <div className="qw-surface" style={{ padding: 12, border: '1px solid var(--ao-divider)', borderRadius: 8 }}>
      <strong>
        Documenti caricati: {preventiviCantiere.length}
      </strong>
      {preventivoContrattuale && <div style={{ marginTop: 6 }}>
        <strong>Preventivo contrattuale:</strong>{' '}
        {preventivoContrattuale.accordo_contrattuale
          ? importoContrattoPreventivo(preventivoContrattuale) === null ? 'Non verificabile' : formatMoney(importoContrattoPreventivo(preventivoContrattuale)!)
          : formatMoney(importoUsato(preventivoContrattuale))}
      </div>}
      {contratto && !preventivoContrattuale && <p style={{ margin: '6px 0', color: 'var(--ao-muted)' }}>
        {contratto.preventivoId ? 'Preventivo contrattuale non disponibile.' : 'Nessun preventivo contrattuale impostato.'}
      </p>}

      <button
        data-guida="ca-preventivi" onClick={() => setMostraPreventiviCantiere(!mostraPreventiviCantiere)}
        style={{ ...buttonSecondary, marginLeft: 10 }}
      >
        {mostraPreventiviCantiere ? 'Nascondi elenco' : 'Mostra preventivi'}
      </button>

      {mostraPreventiviCantiere && (
        <div style={{ marginTop: 12, display: 'grid', gap: 10 }}>
          {preventiviCantiere.length === 0 ? (
            <p>Nessun preventivo caricato.</p>
          ) : (
            preventiviCantiere.map((p, i) => {
              const chiaveAnteprima = String(
                p.id || p.file_path || `${p.nome_file || 'preventivo'}-${i}`
              )
              const anteprimaAperta = Boolean(anteprimeAperte[chiaveAnteprima])
              const haAnteprima = Boolean(
                (p.file_tipo === 'pdf' && p.file_url) ||
                  (p.file_tipo === 'excel' && p.anteprima_testo)
              )
              const haVoci = Array.isArray(p.json_voci_ai) && p.json_voci_ai.length > 0
              const importoEffettivo = haVoci ? Number(p.importo_totale) : importoUsato(p)
              const importoCorretto = String(p.importo_corretto ?? '').trim()

              return (
                <div
                  key={p.id || i}
                  style={{
                    minWidth: 0,
                    overflowWrap: 'anywhere',
                    padding: 12,
                    border: '1px solid var(--ao-divider)',
                    borderRadius: 8,
                    background: 'var(--ao-surface)',
                  }}
                >
                  <strong>{p.nome_file || `Preventivo ${i + 1}`}</strong>
                  {p.natura === 'integrativo' ? <div>Preventivo integrativo della variante</div>
                    : contratto && p.cantiere_id === contratto.cantiereId && p.id && (
                    <div style={{ marginTop: 8 }}>
                      {contratto.preventivoId === p.id
                        ? <strong role="status" style={{ display: 'inline-block', padding: '6px 10px', background: '#e0f2fe', color: '#075985', borderRadius: 6 }}>Preventivo contrattuale</strong>
                        : <button type="button" disabled={contrattoOccupato} data-guida="ca-contrattuale" onClick={() => scegliContratto(p)}
                            style={{ ...buttonSecondary, minHeight: 44 }}>Imposta come contrattuale</button>}
                    </div>
                  )}
                  <br />

                  <div style={{ marginTop: 8 }}>
                    <strong>Importo documento:</strong>{' '}
                    {formatMoney(importoEffettivo)}
                  </div>

                  {importoCorretto && (
                    <div style={{ marginTop: 5, color: 'var(--ao-muted)' }}>
                      <strong>Importo corretto:</strong>{' '}
                      {formatMoney(parseImporto(importoCorretto))}
                    </div>
                  )}

                  {!haVoci && importoEffettivo <= 0 && (
                    <div
                      role="alert"
                      style={{
                        marginTop: 10,
                        padding: 10,
                        border: '1px solid var(--ao-warning)',
                        borderRadius: 8,
                        background: 'var(--ao-warning-bg)',
                        color: 'var(--ao-warning)',
                        fontWeight: 700,
                      }}
                    >
                      Totale non rilevato automaticamente, inserisci importo manualmente.
                    </div>
                  )}

                  {haVoci ? <p>Totale calcolato dalle lavorazioni del preventivo.</p> : <>
                  <label style={{ display: 'block', marginTop: 8 }}>
                    <strong>Correggi importo:</strong>

                    <input
                      disabled={!!p.accordo_contrattuale}
                      data-guida="ca-correggi-preventivo" value={String(p.importo_corretto ?? '')}
                      onChange={(e) => {
                        const valore = e.target.value

                        setPreventivi((prev) =>
                          prev.map((item) =>
                            item.id === p.id
                              ? { ...item, importo_corretto: valore }
                              : item
                          )
                        )
                      }}
                      placeholder="Es. 53845.20"
                      style={{
                        marginTop: 6,
                        maxWidth: 180,
                        padding: 8,
                        borderRadius: 8,
                        border: '1px solid var(--ao-border)',
                      }}
                    />
                  </label>

                  <button
                    disabled={!!p.accordo_contrattuale}
                    data-guida="ca-salva-correzione" onClick={async () => {
                      if (!p.id) return alert('ID preventivo mancante')

                      const valoreCorretto = p.importo_corretto

                      if (!valoreCorretto || String(valoreCorretto).trim() === '') {
                        alert('Inserisci prima un importo corretto')
                        return
                      }

                      const importo = parseImporto(valoreCorretto)

                      if (!importo || importo <= 0) {
                        alert('Importo non valido')
                        return
                      }

                      const { data, error } = await supabase
                        .from('preventivi_cantiere')
                        .update({ importo_totale: importo })
                        .eq('id', p.id).is('json_voci_ai->0', null).select('id').single()

                      if (error || data?.id !== p.id) {
                        alert('Correzione non confermata. Riapri il preventivo.')
                        return
                      }

                      await caricaEconomia()
                      alert('Importo corretto salvato')
                    }}
                    style={{ ...buttonSecondary, marginTop: 8 }}
                  >
                    Salva correzione
                  </button>
                  </>}

                  <br />
                  Note: {p.note || '-'}

                  <div style={{ marginTop: 10 }}>
                    {haAnteprima ? (
                      <button
                        type="button"
                        data-guida="ca-anteprima-preventivo" onClick={() =>
                          setAnteprimeAperte((correnti) => ({
                            ...correnti,
                            [chiaveAnteprima]: !anteprimaAperta,
                          }))
                        }
                        style={buttonSecondary}
                      >
                        {anteprimaAperta ? 'Nascondi anteprima' : 'Mostra anteprima'}
                      </button>
                    ) : (
                      <span style={{ color: 'var(--ao-muted)', fontSize: 13 }}>
                        Anteprima non disponibile
                      </span>
                    )}
                  </div>

                  {anteprimaAperta && p.file_tipo === 'pdf' && p.file_url && (
                    <div
                      style={{
                        width: '100%',
                        height: 500,
                        minWidth: 0,
                        minHeight: 250,
                        maxWidth: '100%',
                        resize: 'vertical',
                        boxSizing: 'border-box',
                        overflow: 'auto',
                        border: '1px solid var(--ao-divider)',
                        borderRadius: 8,
                        marginTop: 10,
                      }}
                    >
                      <iframe
                        src={p.file_url}
                        style={{
                          display: 'block',
                          width: '100%',
                          height: '100%',
                          border: 'none',
                        }}
                      />
                    </div>
                  )}

                  {anteprimaAperta && p.file_tipo === 'excel' && p.anteprima_testo && (
                    <div
                      style={{
                        marginTop: 12,
                        border: '1px solid var(--ao-border)',
                        borderRadius: 'var(--ao-radius)',
                        background: 'var(--ao-surface)',
                        overflow: 'visible',
                      }}
                    >
                      <div
                        style={{
                          padding: '10px 12px',
                          background: 'var(--ao-soft)',
                          borderBottom: '1px solid var(--ao-border)',
                          fontWeight: 700,
                        }}
                      >
                        Anteprima Excel
                      </div>

                      <div
                        style={{
                          width: 700,
                          height: 400,
                          minWidth: 300,
                          minHeight: 250,
                          maxWidth: '100%',
                          resize: 'both',
                          overflow: 'auto',
                        }}
                      >
                        <table
                          style={{
                            width: '100%',
                            borderCollapse: 'collapse',
                            fontSize: 13,
                            minWidth: 900,
                          }}
                        >
                          <tbody>
                            {(() => {
                              try {
                                const righe = JSON.parse(p.anteprima_testo)

                                return righe.map((row: unknown[], i: number) => (
                                  <tr key={i}>
                                    {(Array.isArray(row) ? row : []).map((cell, j) => (
                                      <td
                                        key={j}
                                        style={{
                                          border: '1px solid var(--ao-divider)',
                                          padding: '8px 10px',
                                          whiteSpace: 'normal',
                                          wordBreak: 'break-word',
                                          lineHeight: 1.4,
                                          verticalAlign: 'top',
                                          fontWeight: i === 0 ? 700 : 400,
                                          background: i === 0 ? 'var(--ao-soft)' : 'var(--ao-surface)',
                                          maxWidth: 220,
                                        }}
                                      >
                                        {String(cell ?? '')}
                                      </td>
                                    ))}
                                  </tr>
                                ))
                              } catch {
                                return (
                                  <tr>
                                    <td style={{ padding: 12 }}>
                                      Anteprima Excel non leggibile
                                    </td>
                                  </tr>
                                )
                              }
                            })()}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div style={{ marginTop: 10 }}>
                    <button data-guida="ca-elimina-preventivo" disabled={approvazioneInCorso(p)}
                      onClick={async () => {
                        if (!p.id) return

                        if (!confirm('Vuoi eliminare questo preventivo?')) return

    try {
      const avviso = await eliminaPreventivoConFile(supabase, p.id)
      if (avviso) alert(avviso)
      await caricaEconomia()
      if (!avviso) alert('Preventivo eliminato completamente')
    } catch (error) {
      alert((error as { message?: string } | null)?.message || 'Errore eliminazione preventivo')
    }
                      }}
                      style={{
                        ...buttonSecondary,
                        backgroundColor: 'var(--ao-negative-bg)',
                        color: 'var(--ao-negative)',
                      }}
                    >
                      Elimina preventivo
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
