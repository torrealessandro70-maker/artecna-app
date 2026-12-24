'use client'

type Props = {
  totaleCostiCantiere: number
  utileCantiere: number
  margineCantiere: number | string
  formatMoney: (v: number) => string
}

export default function RiepilogoUtilePanel({
  totaleCostiCantiere,
  utileCantiere,
  margineCantiere,
  formatMoney,
}: Props) {
  return (
    <>
      <div
        style={{
          padding: 12,
          border: '2px solid var(--ao-border)',
          borderRadius: 8,
        }}
      >
        <strong>Totale costi:</strong> {formatMoney(totaleCostiCantiere)}
      </div>

      <div
        style={{
          padding: 12,
          border: utileCantiere >= 0 ? '2px solid var(--ao-positive)' : '2px solid var(--ao-negative)',
          borderRadius: 8,
          background: utileCantiere >= 0 ? 'var(--ao-positive-bg)' : 'var(--ao-negative-bg)',
        }}
      >
        <strong>Utile:</strong>{' '}
        <span
          style={{
            color: utileCantiere >= 0 ? 'var(--ao-positive)' : 'var(--ao-negative)',
            fontWeight: 700,
          }}
        >
          {formatMoney(utileCantiere)}
        </span>
        <br />
        <strong>Margine:</strong> {margineCantiere}%
      </div>
    </>
  )
}