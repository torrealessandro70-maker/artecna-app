import type { CSSProperties, ReactNode } from 'react'

type Props = {
  title: string
  value: ReactNode
  subtitle?: ReactNode
  style?: CSSProperties
}

export default function StatCard({
  title,
  value,
  subtitle,
  style,
}: Props) {
  return (
    <div
      style={{
        padding: 'var(--ao-space)',
        borderRadius: 'var(--ao-radius)',
        background: 'var(--ao-surface)',
        border: '1px solid var(--ao-divider)',
        ...style,
      }}
    >
      <div style={{ color: 'var(--ao-muted)', marginBottom: 6 }}>
        {title}
      </div>

      <strong style={{ fontSize: 20 }}>
        {value}
      </strong>

      {subtitle && (
        <div style={{ marginTop: 6 }}>
          {subtitle}
        </div>
      )}
    </div>
  )
}