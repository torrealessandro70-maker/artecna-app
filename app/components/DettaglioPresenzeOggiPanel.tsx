'use client'

import { IconaApp } from '../design/IconaApp'
import type { CSSProperties } from 'react'

type Props = {
  timbratureOggi: any[]
  formatMoney: (v: number) => string
  calcolaCostoTimbratura: (t: any) => number
  erroreTimbratura: (t: any) => string | null | undefined
  setTimbraturaInModifica: (v: any) => void
  setDataTimbraturaModifica: (v: string) => void
  setOraEntrataModifica: (v: string) => void
  setOraUscitaModifica: (v: string) => void
  setStatoTimbraturaModifica: (v: string) => void
  eliminaTimbratura: (id: any) => void | Promise<void>
  buttonSecondary: CSSProperties
}

export default function DettaglioPresenzeOggiPanel({
  timbratureOggi,
  formatMoney,
  calcolaCostoTimbratura,
  erroreTimbratura,
  setTimbraturaInModifica,
  setDataTimbraturaModifica,
  setOraEntrataModifica,
  setOraUscitaModifica,
  setStatoTimbraturaModifica,
  eliminaTimbratura,
  buttonSecondary,
}: Props) {
  return (
    <div className="staff-owner">
      <h3>Dettaglio presenze oggi</h3>

      {timbratureOggi.length === 0 ? (
        <p>Nessuna presenza registrata oggi.</p>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {timbratureOggi.map((t, i) => (
            <div
              key={t.id || i}
              style={{
                padding: 12,
                border: '1px solid var(--ao-divider)',
                borderRadius: 8,
                background: 'var(--ao-surface)',
              }}
            >
              <strong>{t.operaio_nome}</strong>
              <br />
              Cantiere: {t.cantiere || '-'}
              <br />
              Entrata: {t.ora_entrata || '-'} | Uscita:{' '}
              {t.ora_uscita || '-'}
              <br />
              Stato: {t.stato || '-'}
              <br />
              <strong>Costo:</strong> {formatMoney(calcolaCostoTimbratura(t))}

              {erroreTimbratura(t) && (
                <div
                  style={{
                    marginTop: 8,
                    padding: 8,
                    borderRadius: 8,
                    background: 'var(--ao-negative-bg)',
                    color: 'var(--ao-negative)',
                    fontWeight: 700,
                  }}
                >
                  <IconaApp nome="TriangleAlert" /> {erroreTimbratura(t)?.replace(/^(?:⚠️?|🚨)\s*/, '')}
                </div>
              )}

              <div style={{ marginTop: 8 }}>
                <button
                  onClick={() => {
                    setTimbraturaInModifica(t.id || null)
                    setDataTimbraturaModifica(t.data || '')
                    setOraEntrataModifica(t.ora_entrata || '')
                    setOraUscitaModifica(t.ora_uscita || '')
                    setStatoTimbraturaModifica(t.stato || 'aperto')
                  }}
                  style={buttonSecondary}
                >
                  <IconaApp nome="Pencil" /> Modifica
                </button>

                <button
                  onClick={() => eliminaTimbratura(t.id)}
                  style={{
                    ...buttonSecondary,
                    marginLeft: 8,
                    backgroundColor: 'var(--ao-negative-bg)',
                    color: 'var(--ao-negative)',
                  }}
                >
                  Elimina
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}