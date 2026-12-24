'use client'
import { IconaApp } from '../design/IconaApp'
import DettaglioResiduiOperaio from './DettaglioResiduiOperaio'
import DateLabel from '../design/final/DateLabel'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Timbratura } from '../types'

type Props = {
  cardStyle: CSSProperties
  buttonPrimary: CSSProperties
  buttonSecondary: CSSProperties
  excelTable: CSSProperties
  excelTh: CSSProperties
  excelTd: CSSProperties

  formatMoney: (v: number) => string
  calcolaOreNumero: (entrata: string, uscita: string) => number
  totaleOreOperaio: (nome: string) => number
  calcolaOre: (t: Timbratura) => number
  calcolaCostoTimbratura: (t: any) => number
  parseOra: (ora: string) => number | null

  totaleMaturatoOperai: number
  totalePagatoOperai: number
  residuoPagamentiOperai: number
  scadenzaPagamentiOperai: string
  statoScadenzaPagamenti: string
 giorniAllaScadenzaPagamenti: number | null

  costoOperaiPerCantiere: Record<string, number>
  situazioneCantieri: any[]
  cantieri: any[]
  timbrature: any[]
  operaiAnagrafica: any[]
  pagamentiOperai: any[]

  mostraValutazioneFondi: boolean
  setMostraValutazioneFondi: (v: boolean) => void
  mostraCostiPresenze: boolean
  setMostraCostiPresenze: (v: boolean) => void
  mostraRiepilogoOperai: boolean
  setMostraRiepilogoOperai: (v: boolean) => void

  pagamentiDataDa: string
  setPagamentiDataDa: (v: string) => void
  pagamentiDataA: string
  setPagamentiDataA: (v: string) => void

  operaioPagamento: string
  setOperaioPagamento: (v: string) => void
  importoPagamento: string
  setImportoPagamento: (v: string) => void
  dataPagamento: string
  setDataPagamento: (v: string) => void
  metodoPagamento: string
  setMetodoPagamento: (v: string) => void
  notaPagamento: string
  setNotaPagamento: (v: string) => void

  salvaPagamentoOperaio: () => Promise<boolean>
  preparaPagamentoRapidoOperaio: (
    nome: string,
    importo: number,
    tipo: 'saldo' | 'acconto'
  ) => void
}

export default function PagamentiOperaiPanel({
  cardStyle,
  buttonPrimary,
  buttonSecondary,
  excelTable,
  excelTh,
  excelTd,

  formatMoney,
  calcolaOreNumero,
  totaleOreOperaio,
  calcolaOre,
  calcolaCostoTimbratura,
  parseOra,

  totaleMaturatoOperai,
  totalePagatoOperai,
  residuoPagamentiOperai,
  scadenzaPagamentiOperai,
  statoScadenzaPagamenti,
  giorniAllaScadenzaPagamenti,

  costoOperaiPerCantiere,
  situazioneCantieri,
  cantieri,
  timbrature,
  operaiAnagrafica,
  pagamentiOperai,

  mostraValutazioneFondi,
  setMostraValutazioneFondi,
  mostraCostiPresenze,
  setMostraCostiPresenze,

  pagamentiDataDa,
  setPagamentiDataDa,
  pagamentiDataA,
  setPagamentiDataA,

  operaioPagamento,
  setOperaioPagamento,
  importoPagamento,
  setImportoPagamento,
  dataPagamento,
  setDataPagamento,
  metodoPagamento,
  setMetodoPagamento,
  notaPagamento,
  setNotaPagamento,

  salvaPagamentoOperaio,
  preparaPagamentoRapidoOperaio,
}: Props) {
  const [tipoPagamentoAperto, setTipoPagamentoAperto] = useState<'saldo' | 'acconto' | null>(null)
  const [salvataggioInCorso, setSalvataggioInCorso] = useState(false)
  const salvataggioBusyRef = useRef(false)
  const dialogPagamentoRef = useRef<HTMLDialogElement | null>(null)
  useEffect(() => {
    if (!tipoPagamentoAperto) return
    const dialog = dialogPagamentoRef.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [tipoPagamentoAperto])
  const apriPagamento = (nome: string, importo: number, tipo: 'saldo' | 'acconto') => {
    if (salvataggioBusyRef.current) return
    preparaPagamentoRapidoOperaio(nome, importo, tipo)
    setTipoPagamentoAperto(tipo)
  }
  const salvaDalForm = async () => {
    if (salvataggioBusyRef.current) return
    salvataggioBusyRef.current = true
    setSalvataggioInCorso(true)
    try {
      if (await salvaPagamentoOperaio()) setTipoPagamentoAperto(null)
    } catch {
      alert('Salvataggio non completato. Verifica il riepilogo prima di riprovare.')
    } finally {
      salvataggioBusyRef.current = false
      setSalvataggioInCorso(false)
    }
  }
  const formPagamento = (
    <form onSubmit={(event) => { event.preventDefault(); void salvaDalForm() }}>
    <fieldset disabled={salvataggioInCorso} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: 0, padding: 0, border: 0 }}>
      <select
        aria-label="Operaio"
        value={operaioPagamento || ''}
        onChange={(e) => setOperaioPagamento(e.target.value)}
        style={{ padding: 8, width: 220 }}
      >
        <option value="">Seleziona operaio</option>
        {operaiAnagrafica.map((o, i) => (
          <option key={o.id || i} value={o.nome}>
            {o.nome}
          </option>
        ))}
      </select>

      <input
        aria-label="Importo €"
        placeholder="Importo €"
        value={importoPagamento || ''}
        onChange={(e) => setImportoPagamento(e.target.value)}
        style={{ padding: 8, width: 130 }}
      />

      <input
        type="date"
        aria-label="Data del pagamento"
        placeholder="Data del pagamento"
        value={dataPagamento || ''}
        onChange={(e) => setDataPagamento(e.target.value)}
        style={{ padding: 8 }}
      />

      <input
        aria-label="Metodo"
        placeholder="Metodo"
        value={metodoPagamento || ''}
        onChange={(e) => setMetodoPagamento(e.target.value)}
        style={{ padding: 8, width: 140 }}
      />

      <input
        aria-label="Nota"
        placeholder="Nota"
        value={notaPagamento || ''}
        onChange={(e) => setNotaPagamento(e.target.value)}
        style={{ padding: 8, width: 220 }}
      />

      <button data-visual-action="primary" type="submit" style={buttonPrimary}>
        {salvataggioInCorso ? 'Salvataggio…' : 'Salva pagamento'}
      </button>
    </fieldset>
    </form>
  )
  return (
  <div className="staff-owner" style={cardStyle}>
    <h2><IconaApp nome="CreditCard" /> Pagamenti operai</h2>
    <p className="staff-note">Totali complessivi delle timbrature e dei pagamenti registrati. Il periodo delle schede operaio non restringe questi totali. La valorizzazione operativa resta distinta dal maturato strutturato a tariffa storica.</p>

    <div className="staff-payment-kpis"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 12,
        marginBottom: 20,
      }}
    >
      <div style={{ padding: 14, borderRadius: 'var(--ao-radius)', background: 'var(--ao-surface)', border: '1px solid var(--ao-divider)' }}>
        <div style={{ color: 'var(--ao-muted)', marginBottom: 6 }}>Totale maturato</div>
        <strong style={{ fontSize: 20 }}>{formatMoney(totaleMaturatoOperai)}</strong>
      </div>

      <div style={{ padding: 14, borderRadius: 'var(--ao-radius)', background: 'var(--ao-surface)', border: '1px solid var(--ao-divider)' }}>
        <div style={{ color: 'var(--ao-muted)', marginBottom: 6 }}>Totale pagato</div>
        <strong style={{ fontSize: 20, color: 'var(--ao-positive)' }}>{formatMoney(totalePagatoOperai)}</strong>
      </div>

      <div
        style={{
          padding: 14,
          borderRadius: 10,
          background: residuoPagamentiOperai > 0 ? 'var(--ao-negative-bg)' : 'var(--ao-positive-bg)',
          border: '1px solid var(--ao-divider)',
        }}
      >
        <div style={{ color: 'var(--ao-muted)', marginBottom: 6 }}>Residuo da pagare</div>
        <strong style={{ fontSize: 20, color: residuoPagamentiOperai > 0 ? 'var(--ao-negative)' : 'var(--ao-positive)' }}>
          {formatMoney(residuoPagamentiOperai)}
        </strong>
      </div>

      <div
        style={{
          padding: 14,
          borderRadius: 10,
          background:
            statoScadenzaPagamenti === 'scaduto'
              ? '#fee2e2'
              : statoScadenzaPagamenti === 'attenzione'
              ? '#fef3c7'
              : '#f0fdf4',
          border: '1px solid #ddd',
        }}
      >
        <div style={{ color: 'var(--ao-muted)', marginBottom: 6 }}>Prossima scadenza</div>
        <strong style={{ fontSize: 18 }}>{scadenzaPagamentiOperai || '-'}</strong>

        <div style={{ marginTop: 6 }}>
          {statoScadenzaPagamenti === 'scaduto' && <><IconaApp nome="CircleAlert" /> Scaduta</>}
          {statoScadenzaPagamenti === 'attenzione' &&
            <><IconaApp nome="TriangleAlert" /> Mancano {giorniAllaScadenzaPagamenti} giorni</>}
          {statoScadenzaPagamenti === 'ok' &&
            <><IconaApp nome="CircleCheck" /> Mancano {giorniAllaScadenzaPagamenti} giorni</>}
        </div>
      </div>
    </div>

    <details style={{ marginTop: 25 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 600, padding: '10px 0' }}>Ripartizione costi operai per cantiere</summary>

    {Object.keys(costoOperaiPerCantiere).length === 0 ? (
      <p>Nessun costo presente.</p>
    ) : (
      <div style={{ display: 'grid', gap: 10 }}>
        {Object.entries(costoOperaiPerCantiere).map(([cantiere, totale]) => (
          <div
            key={cantiere}
            style={{
              padding: 14,
              borderRadius: 'var(--ao-radius)',
              background: 'var(--ao-surface)',
              border: '1px solid var(--ao-divider)',
            }}
          >
            <strong>{String(cantiere)}</strong>

            <div style={{ marginTop: 6 }}>Costo operai maturato:</div>

            <strong style={{ fontSize: 20, color: 'var(--ao-negative)' }}>
              {formatMoney(Number(totale || 0))}
            </strong>
          </div>
        ))}
      </div>
    )}

    </details>

    <div
      style={{
        marginTop: 30,
        marginBottom: 12,
        display: 'flex',
        gap: 10,
        alignItems: 'center',
        flexWrap: 'wrap',
      }}
    >
      <button
        onClick={() => setMostraValutazioneFondi(!mostraValutazioneFondi)}
        style={buttonSecondary}
      >
        {mostraValutazioneFondi
          ? 'Nascondi valutazione fondi'
          : 'Mostra valutazione fondi'}
      </button>

      <button
        onClick={() => setMostraCostiPresenze(!mostraCostiPresenze)}
        style={buttonSecondary}
      >
        <IconaApp nome="ChartColumn" /> Costi e presenze
      </button>
    </div>

    {mostraCostiPresenze && (
      <div
        style={{
          marginTop: 15,
          padding: 15,
          border: '1px solid var(--ao-border)',
          borderRadius: 10,
          background: 'var(--ao-soft)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 15,
          }}
        >
          <h3 style={{ margin: 0 }}><IconaApp nome="ChartColumn" /> Costi e presenze operai</h3>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))',
            gap: 12,
            marginBottom: 20,
          }}
        >
          <div style={cardStyle}>
            <strong>Ore totali registrate</strong>

            <div style={{ fontSize: 24, marginTop: 8 }}>
              {timbrature
                .reduce(
                  (tot, t) =>
                    tot + calcolaOre(t),
                  0
                )
                .toFixed(1)}{' '}
              h
            </div>
          </div>

          <div style={cardStyle}>
            <strong>Costo totale manodopera</strong>

            <div style={{ fontSize: 24, marginTop: 8 }}>
              {formatMoney(
                operaiAnagrafica.reduce(
                  (tot, o) =>
                    tot +
                    totaleOreOperaio(o.nome) * Number(o.costo_orario || 0),
                  0
                )
              )}
            </div>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={excelTable}>
            <thead>
              <tr>
                <th style={excelTh}>Operaio</th>
                <th style={excelTh}>Ore totali</th>
                <th style={excelTh}>Costo orario</th>
                <th style={excelTh}>Costo totale</th>
                <th style={excelTh}>Pagato</th>
                <th style={excelTh}>Residuo</th>
              </tr>
            </thead>

            <tbody>
              {operaiAnagrafica.map((o, i) => {
                const ore = totaleOreOperaio(o.nome)
                const costoOrario = Number(o.costo_orario || 0)
                const totale = ore * costoOrario

                const pagato = pagamentiOperai
                  .filter((p) => p.operaio_nome === o.nome)
                  .reduce((tot, p) => tot + Number(p.importo || 0), 0)

                const residuo = totale - pagato

                return (
                  <tr key={o.id || i}>
                    <td style={excelTd}>{o.nome}</td>
                    <td style={excelTd}>{ore.toFixed(1)} h</td>
                    <td style={excelTd}>{formatMoney(costoOrario)}</td>
                    <td style={excelTd}>{formatMoney(totale)}</td>
                    <td style={excelTd}>{formatMoney(pagato)}</td>
                    <td
                      style={{
                        ...excelTd,
                        fontWeight: 700,
                        color: residuo > 0 ? 'var(--ao-negative)' : 'var(--ao-positive)',
                      }}
                    >
                      {formatMoney(residuo)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    )}

    {mostraValutazioneFondi && (
      <>
        {situazioneCantieri.length === 0 ? (
          <p>Nessun cantiere presente.</p>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {situazioneCantieri.map((c) => (
              <div
                key={c.nome}
                style={{
                  padding: 14,
                  borderRadius: 10,
                  background:
                    c.stato === 'critico'
                      ? '#fee2e2'
                      : c.stato === 'attenzione'
                      ? '#fef3c7'
                      : '#f0fdf4',
                  border:
                    c.stato === 'critico'
                      ? '2px solid #dc2626'
                      : c.stato === 'attenzione'
                      ? '2px solid #f59e0b'
                      : '1px solid #bbf7d0',
                }}
              >
                <strong>{c.nome}</strong>

                <div style={{ marginTop: 8 }}>
                  Acconti ricevuti: <strong>{formatMoney(c.acconti)}</strong>
                </div>

                <div>
                  Operai maturati: <strong>{formatMoney(c.costoOperai)}</strong>
                </div>

                <div>
                  Materiali: <strong>{formatMoney(c.costoMateriali)}</strong>
                </div>

                <div>
                  Attrezzi/noli: <strong>{formatMoney(c.costoAttrezzi)}</strong>
                </div>

                <div style={{ marginTop: 8 }}>
                  Costi totali: <strong>{formatMoney(c.costiTotali)}</strong>
                </div>

                <div style={{ marginTop: 8 }}>
                  Saldo reale cantiere:{' '}
                  <strong style={{ color: c.saldo < 0 ? 'var(--ao-negative)' : 'var(--ao-positive)' }}>
                    {formatMoney(c.saldo)}
                  </strong>
                </div>

                <div style={{ marginTop: 8, fontWeight: 700 }}>
                  {c.stato === 'critico' &&
                    <><IconaApp nome="CircleAlert" /> Cantiere scoperto: attenzione ai pagamenti</>}
                  {c.stato === 'attenzione' && <><IconaApp nome="TriangleAlert" /> Margine di sicurezza basso</>}
                  {c.stato === 'ok' && <><IconaApp nome="CircleCheck" /> Cantiere coperto</>}
                </div>

                <div
                  style={{
                    marginTop: 12,
                    padding: 10,
                    borderRadius: 8,
                    background: 'var(--ao-surface)',
                    border: '1px solid var(--ao-divider)',
                  }}
                >
                  <strong><IconaApp nome="Brain" /> Stima costi mancanti</strong>

                  <div style={{ marginTop: 6 }}>
                    Preventivo: <strong>{formatMoney(c.preventivo)}</strong>
                  </div>

                  <div>
                    Materiali stimati:{' '}
                    <strong>{formatMoney(c.stimaMateriali)}</strong>
                  </div>

                  <div>
                    Manodopera stimata:{' '}
                    <strong>{formatMoney(c.stimaManodopera)}</strong>
                  </div>

                  <div>
                    Costi stimati totali:{' '}
                    <strong>{formatMoney(c.stimaCostiTotali)}</strong>
                  </div>

                  <div>
                    Costi ancora da prevedere:{' '}
                    <strong
                      style={{
                        color: c.differenzaCosti > 0 ? 'var(--ao-negative)' : 'var(--ao-positive)',
                      }}
                    >
                      {formatMoney(c.differenzaCosti)}
                    </strong>
                  </div>

                  <div style={{ marginTop: 6 }}>
                    Utile stimato:{' '}
                    <strong style={{ color: c.utileStimato < 0 ? 'var(--ao-negative)' : 'var(--ao-positive)' }}>
                      {formatMoney(c.utileStimato)}
                    </strong>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </>
    )}

    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 15 }}>
      <div className="staff-payment-filters"><h3>Periodo delle schede operaio</h3><label className="staff-form-field"><span>Dal</span><input aria-label="Periodo di lavoro - Dal"
        type="date"
        placeholder="Periodo di lavoro - Dal"
        value={pagamentiDataDa || ''}
        onChange={(e) => setPagamentiDataDa(e.target.value)}
        style={{ padding: 8 }}
      /></label><label className="staff-form-field"><span>Al</span><input aria-label="Periodo di lavoro - Al"
        type="date"
        placeholder="Periodo di lavoro - Al"
        value={pagamentiDataA || ''}
        onChange={(e) => setPagamentiDataA(e.target.value)}
        style={{ padding: 8 }}
      /></label></div>
    </div>

    {tipoPagamentoAperto ? (
      <dialog ref={dialogPagamentoRef} aria-labelledby="titolo-pagamento-operaio"
        onCancel={(event) => { event.preventDefault(); if (!salvataggioBusyRef.current) setTipoPagamentoAperto(null) }}
        style={{ width: 'min(640px, calc(100vw - 32px))', maxHeight: 'calc(100dvh - 32px)', overflow: 'auto', boxSizing: 'border-box', padding: 24, border: '1px solid #cbd5e1', borderRadius: 12 }}>
        <h2 id="titolo-pagamento-operaio">{tipoPagamentoAperto === 'saldo' ? 'Saldo operaio' : 'Acconto operaio'}</h2>
        {formPagamento}
        <button type="button" onClick={() => setTipoPagamentoAperto(null)} disabled={salvataggioInCorso}
          style={{ ...buttonSecondary, marginTop: 16 }}>Annulla</button>
        <style>{`dialog[aria-labelledby="titolo-pagamento-operaio"]::backdrop { background: rgba(15, 23, 42, 0.55); }`}</style>
      </dialog>
    ) : (
      <details style={{ marginTop: 20, marginBottom: 15 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 600, padding: '10px 0' }}>Registra pagamento manuale</summary>
        {formPagamento}
      </details>
    )}

    <div
      style={{
        marginTop: 20,
        marginBottom: 12,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
        flexWrap: 'wrap',
      }}
    >
      <h3 style={{ margin: 0 }}>Prepara un pagamento</h3>


    </div>

      <div style={{ display: 'grid', gap: 10 }}>
        {operaiAnagrafica.map((o, i) => {
          const timbratureOperaioPeriodo = timbrature.filter((t) => {
            if (t.operaio_nome !== o.nome) return false
            if (pagamentiDataDa && t.data < pagamentiDataDa) return false
            if (pagamentiDataA && t.data > pagamentiDataA) return false
            return true
          })

          const costoMaturato = timbratureOperaioPeriodo.reduce(
            (tot, t) => tot + calcolaCostoTimbratura(t),
            0
          )

          const totaleOrePeriodo = timbratureOperaioPeriodo.reduce(
            (tot, t) => tot + calcolaOre(t),
            0
          )

          const pagamentiOperaioPeriodo = pagamentiOperai.filter((p) => {
            if (p.operaio_nome !== o.nome) return false
            if (pagamentiDataDa && (p.data_pagamento || '') < pagamentiDataDa)
              return false
            if (pagamentiDataA && (p.data_pagamento || '') > pagamentiDataA)
              return false
            return true
          })

          const pagato = pagamentiOperaioPeriodo.reduce(
            (tot, p) => tot + Number(p.importo || 0),
            0
          )

          const residuo = costoMaturato - pagato

          return (
            <div
              key={o.id || i}
              style={{
                padding: 12,
                border: '1px solid var(--ao-divider)',
                borderRadius: 8,
                background: 'var(--ao-surface)',
              }}
            >
              <strong>{o.nome}</strong>
              <br />
              Ore lavorate: {totaleOrePeriodo.toFixed(2)}
              <br />
              Costo maturato: {formatMoney(costoMaturato)}
              <br />
              Pagato: {formatMoney(pagato)}
              <br />
              <strong style={{ color: residuo > 0 ? 'var(--ao-negative)' : 'var(--ao-positive)' }}>
                Residuo: {formatMoney(residuo)}
              </strong>

              <div
                style={{
                  marginTop: 10,
                  display: 'flex',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <button data-visual-action="primary"
                  onClick={() =>
                    apriPagamento(
                      o.nome,
                      Math.max(residuo, 0),
                      'saldo'
                    )
                  }
                  disabled={residuo <= 0 || salvataggioInCorso}
                  style={{
                    ...buttonPrimary,
                    opacity: residuo <= 0 ? 0.55 : 1,
                    cursor: residuo <= 0 ? 'not-allowed' : 'pointer',
                  }}
                >
                  <IconaApp nome="CreditCard" /> Prepara saldo
                </button>

                <button
                  onClick={() =>
                    apriPagamento(o.nome, 0, 'acconto')
                  }
                  disabled={salvataggioInCorso}
                  style={buttonSecondary}
                >
                  <IconaApp nome="Plus" /> Prepara acconto
                </button>
              </div>

              <details aria-label={`Dettagli ${o.nome}`} style={{ marginTop: 10 }}>
                <summary style={{ cursor: 'pointer', fontWeight: 600, padding: '8px 0' }}>Dettagli</summary>
              <DettaglioResiduiOperaio key={o.nome} nome={o.nome} residuo={residuo} formatMoney={formatMoney}
                lavori={() => timbratureOperaioPeriodo.map(t => ({
                  data: t.data, cantiere: t.cantiere, idCantiere: t.cantiere_id,
                  costo: calcolaCostoTimbratura(t), ore: calcolaOre(t),
                }))}>
              <div style={{ marginTop: 10 }}>
                <strong>Costi maturati per cantiere:</strong>

                {cantieri.map((c) => {
                  const timbratureOperaioCantiere =
                    timbratureOperaioPeriodo.filter((t) => t.cantiere === c.nome)

                  const costoCantiere = timbratureOperaioCantiere.reduce(
                    (tot, t) => tot + calcolaCostoTimbratura(t),
                    0
                  )

                  const oreCantiere = timbratureOperaioCantiere.reduce(
                    (tot, t) => tot + calcolaOre(t),
                    0
                  )

                  if (costoCantiere <= 0) return null

                  return (
                    <div
                      key={c.nome}
                      style={{
                        marginTop: 6,
                        padding: 8,
                        border: '1px solid var(--ao-divider)',
                        borderRadius: 8,
                        background: 'var(--ao-soft)',
                      }}
                    >
                      <strong>{c.nome}</strong>
                      <br />
                      Ore: {oreCantiere.toFixed(2)}
                      <br />
                      Costo maturato: {formatMoney(costoCantiere)}
                    </div>
                  )
                })}
              </div>

              <div style={{ marginTop: 10 }}>
                <strong>Storico pagamenti:</strong>

                {pagamentiOperaioPeriodo.length === 0 ? (
                  <div style={{ color: 'var(--ao-muted)', marginTop: 4 }}>
                    Nessun pagamento registrato
                  </div>
                ) : (
                  <ul style={{ marginTop: 6 }}>
                    {pagamentiOperaioPeriodo.map((p, idx) => (
                      <li key={p.id || idx}>
                        <DateLabel value={p.data_pagamento}/> —{' '}
                        {formatMoney(Number(p.importo || 0))}
                        {p.metodo ? ` — ${p.metodo}` : ''}
                        {p.nota ? ` — ${p.nota}` : ''}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              </DettaglioResiduiOperaio>
              </details>
            </div>
          )
        })}
      </div>
  </div>
  )
}
