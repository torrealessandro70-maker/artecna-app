'use client'

import { IconaApp } from '../design/IconaApp'
type Props = {
  fattureEmesse: any[]
  fattureFornitori: any[]
  totalePreventiviImpresa: number
  formatMoney: (value: number) => string
}

export default function EconomiaGeneraleKpiPanel({
  fattureEmesse,
  fattureFornitori,
  totalePreventiviImpresa,
  formatMoney,
}: Props) {
  const totaleFattureEmesse = fattureEmesse.reduce(
    (tot, f) => tot + Number(f.totale || 0),
    0
  )

  const totaleIncassato = fattureEmesse.reduce(
    (tot, f) => tot + Number(f.importo_incassato || 0),
    0
  )

  const totaleFattureFornitori = fattureFornitori.reduce(
    (tot, f) => tot + Number(f.importo_totale || 0),
    0
  )

  const cashFlowReale = totaleIncassato - totaleFattureFornitori

  return (
    <div
      style={{
        padding: 12,
        border: '1px solid var(--ao-divider)',
        borderRadius: 8,
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 10,
          marginBottom: 10,
        }}
      >
        <div
          style={{
            padding: 12,
            border: '1px solid var(--ao-divider)',
            borderRadius: 8,
            background: 'var(--ao-soft)',
          }}
        >
          <strong><IconaApp nome="ReceiptText" /> Totale fatture emesse</strong>
          <div style={{ marginTop: 6, fontSize: 20, fontWeight: 700 }}>
            {formatMoney(totaleFattureEmesse)}
          </div>
        </div>

        <div
          style={{
            padding: 12,
            border: '1px solid var(--ao-divider)',
            borderRadius: 8,
            background: 'var(--ao-positive-bg)',
          }}
        >
          <strong><IconaApp nome="Wallet" /> Incassato storico dichiarato</strong>
          <div
            style={{
              marginTop: 6,
              fontSize: 20,
              fontWeight: 700,
              color: 'var(--ao-positive)',
            }}
          >
            {formatMoney(totaleIncassato)}
          </div>
        </div>

        <div
          style={{
            padding: 12,
            border: '1px solid var(--ao-divider)',
            borderRadius: 8,
            background: 'var(--ao-negative-bg)',
          }}
        >
          <strong><IconaApp nome="FileText" /> Totale fatture fornitori</strong>
          <div
            style={{
              marginTop: 6,
              fontSize: 20,
              fontWeight: 700,
              color: 'var(--ao-negative)',
            }}
          >
            {formatMoney(totaleFattureFornitori)}
          </div>
        </div>

        <div
          style={{
            padding: 12,
            border: '1px solid #ddd',
            borderRadius: 8,
            background: '#faf5ff',
          }}
        >
          <strong><IconaApp nome="TrendingUp" /> Saldo su incassi storici e fatture fornitori</strong>
          <div
            style={{
              marginTop: 6,
              fontSize: 20,
              fontWeight: 700,
              color: cashFlowReale >= 0 ? 'var(--ao-positive)' : 'var(--ao-negative)',
            }}
          >
            {formatMoney(cashFlowReale)}
          </div>
        </div>
      </div>

      <strong>Totale preventivi:</strong> {formatMoney(totalePreventiviImpresa)}
    </div>
  )
}