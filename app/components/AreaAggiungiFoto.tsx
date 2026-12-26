'use client'

import { useId, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react'
import { IconaApp } from '../design/IconaApp'

type Props = {
  buttonPrimary: CSSProperties
  scegli: (file: File[]) => void
  apriGalleria?: () => boolean
  rilascia?: (dati: DataTransfer) => void
  occupato?: boolean
  children?: ReactNode
}

export default function AreaAggiungiFoto({ buttonPrimary, scegli, apriGalleria, rilascia, occupato, children }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const istruzioni = useId()
  const [trascinamento, evidenzia] = useState(false)

  function trascina(e: DragEvent<HTMLDivElement>) {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    e.stopPropagation()
    // Il rilascio apre solo l'anteprima. Windows deve conservare gli originali.
    e.dataTransfer.dropEffect = occupato ? 'none' : 'copy'
    evidenzia(!occupato)
  }

  return <div
    onDragEnter={trascina}
    onDragOver={trascina}
    onDragLeave={e => {
      if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return
      evidenzia(false)
    }}
    onDrop={e => {
      e.preventDefault()
      e.stopPropagation()
      evidenzia(false)
      if (occupato || !e.dataTransfer.types.includes('Files')) return
      if (rilascia) rilascia(e.dataTransfer)
      else scegli(Array.from(e.dataTransfer.files))
    }}
    style={{
      display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center',
      marginBottom: 12, padding: 12, borderRadius: 'var(--ao-radius)',
      border: '2px dashed ' + (trascinamento ? 'var(--ao-accent)' : 'var(--ao-border)'),
      background: trascinamento ? 'var(--ao-soft)' : 'var(--ao-surface)',
    }}
  >
    <input ref={input} type="file" accept="image/*" multiple disabled={occupato} style={{ display: 'none' }}
      onChange={e => {
        const file = Array.from(e.currentTarget.files ?? [])
        e.currentTarget.value = ''
        if (file.length) scegli(file)
      }} />
    <button data-visual-action="primary" type="button" aria-describedby={istruzioni} disabled={occupato}
      onClick={() => { if (!apriGalleria?.()) input.current?.click() }} style={{ ...buttonPrimary, minHeight: 44 }}>
      <IconaApp nome="Plus" /> Aggiungi foto
    </button>
    <div id={istruzioni} style={{ flex: '1 1 210px', fontSize: 14, lineHeight: 1.45 }}>
      <strong style={{ color: trascinamento ? 'var(--ao-accent)' : 'var(--ao-text)' }}>
        {trascinamento ? 'Rilascia qui le foto' : 'Trascina qui una o più foto'}
      </strong>
      {rilascia && <div style={{ color: 'var(--ao-muted)' }}>Nell’anteprima scegli se copiarle o spostarle.</div>}
    </div>
    {children}
  </div>
}
