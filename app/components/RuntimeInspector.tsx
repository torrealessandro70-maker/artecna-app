'use client'

import { IconaApp } from '../design/IconaApp'
import { getRuntimeState } from '../engines/runtime'

export default function RuntimeInspector() {
  const runtime = getRuntimeState()

  return (
    <div
      style={{
        marginTop: 12,
        padding: 12,
        border: '1px solid var(--ao-divider)',
        borderRadius: 10,
        background: 'var(--ao-soft)',
        fontSize: 13,
      }}
    >
      <div style={{ fontWeight: 800, marginBottom: 8 }}>
        <IconaApp nome="Settings" /> Runtime Inspector
      </div>

      <div>
        <strong>State:</strong> {runtime.state}
      </div>

      <div>
        <strong>Updated:</strong> {runtime.updatedAt}
      </div>
    </div>
  )
}