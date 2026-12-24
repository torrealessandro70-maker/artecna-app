'use client'

import { IconaApp } from '../design/IconaApp'
type PreventiviCaricatiListProps = {
  preventivi: any[]
  salCantiere: string
  formatMoney: (value: number) => string
  onElimina: (preventivo: any) => void
}

export default function PreventiviCaricatiList({
  preventivi,
  salCantiere,
  formatMoney,
  onElimina,
}: PreventiviCaricatiListProps) {
  const righe = preventivi.filter((p) => p.cantiere === salCantiere)

  return (
    <div className="qw-surface" style={{ marginTop: 14 }}>
      <strong><IconaApp nome="FileText" /> Preventivi caricati per questo cantiere</strong>

      {righe.length === 0 ? (
        <div style={{ marginTop: 8, color: 'var(--ao-muted)' }}>
          Nessun preventivo caricato.
        </div>
      ) : (
        righe.map((p, i) => (
          <div
            key={p.id || i}
            style={{
              marginTop: 8,
              padding: 10,
              border: '1px solid var(--ao-divider)',
              borderRadius: 8,
              background: 'var(--ao-surface)',
              display: 'flex',
              justifyContent: 'space-between',
              gap: 10,
              alignItems: 'center',
            }}
          >
            <div>
              <strong>{p.nome_file || 'Preventivo'}</strong>
              <br />
              Importo: € {formatMoney(Number(p.importo_totale || 0))}
            </div>

            <button
              onClick={() => onElimina(p)}
              style={{
                background: 'var(--ao-negative-bg)',
                color: 'var(--ao-negative)',
                border: 'none',
                borderRadius: 6,
                padding: '6px 10px',
                cursor: 'pointer',
              }}
            >
              Elimina
            </button>
          </div>
        ))
      )}
    </div>
  )
}
