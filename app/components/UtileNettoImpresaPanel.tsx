'use client'

import { IconaApp } from '../design/IconaApp'
type Props = {
  totaleIncassato: number
  totaleCostiCantieri: number
  totaleCostiGenerali: number
  utileNettoImpresa: number
  formatMoney: (value: number) => string
}

export default function UtileNettoImpresaPanel({
  totaleIncassato,
  totaleCostiCantieri,
  totaleCostiGenerali,
  utileNettoImpresa,
  formatMoney,
}: Props) {
  return (
    <div
      style={{
        marginTop: 20,
        padding: 16,
        borderRadius: 12,
        border:
          utileNettoImpresa >= 0
            ? '2px solid #16a34a'
            : '2px solid #dc2626',
        background:
          utileNettoImpresa >= 0
            ? 'var(--ao-positive-bg)'
            : 'var(--ao-negative-bg)',
      }}
    >
      <h3><IconaApp nome="Wallet" /> Utile netto impresa</h3>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 12,
          marginTop: 12,
        }}
      >
        <div>
          <strong><IconaApp nome="Wallet" /> Totale incassato</strong>
          <div
            style={{
              fontSize: 22,
              fontWeight: 700,
            }}
          >
            {formatMoney(totaleIncassato)}
          </div>
        </div>

        <div>
          <strong><IconaApp nome="Building2" /> Costi cantieri</strong>
          <div
            style={{
              fontSize: 22,
              fontWeight: 700,
              color: 'var(--ao-negative)',
            }}
          >
            {formatMoney(totaleCostiCantieri)}
          </div>
        </div>

        <div>
          <strong><IconaApp nome="Building2" /> Costi generali impresa</strong>
          <div
            style={{
              fontSize: 22,
              fontWeight: 700,
              color: 'var(--ao-negative)',
            }}
          >
            {formatMoney(totaleCostiGenerali)}
          </div>
        </div>

        <div>
          <strong><IconaApp nome="TrendingUp" /> Utile netto</strong>

          <div
            style={{
              fontSize: 28,
              fontWeight: 800,
              color:
                utileNettoImpresa >= 0
                  ? 'var(--ao-positive)'
                  : 'var(--ao-negative)',
            }}
          >
            {formatMoney(utileNettoImpresa)}
          </div>
        </div>
      </div>
    </div>
  )
}