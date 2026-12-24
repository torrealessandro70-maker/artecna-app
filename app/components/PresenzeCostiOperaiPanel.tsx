'use client'

import { IconaApp } from '../design/IconaApp'
import type { CSSProperties, ReactNode } from 'react'

type Props = {
  cardStyle: CSSProperties
  children: ReactNode
}

export default function PresenzeCostiOperaiPanel({
  cardStyle,
  children,
}: Props) {
  return (
    <div className="staff-owner" style={cardStyle}>
      <h2><IconaApp nome="ClipboardList" /> Presenze / costi operai</h2>
      {children}
    </div>
  )
}