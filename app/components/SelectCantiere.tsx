'use client'

import { useState } from 'react'
import type { Cantiere } from '../types'

type Props = {
  cantieri: Cantiere[]
  value: string
  onChange: (nome: string) => void
  onChangeId?: (id: string) => void
  inputStyle: React.CSSProperties
  buttonSecondary: React.CSSProperties
}

export default function SelectCantiere({
  cantieri,
  value,
  onChange,
  onChangeId,
  inputStyle,
  buttonSecondary,
}: Props) {
  const [ricerca, setRicerca] = useState('')
  const [mostraConclusi, setMostraConclusi] = useState(false)

  const cantieriFiltrati = cantieri.filter((c) => {
    const nomeOk = String(c.nome || '')
      .toLowerCase()
      .includes(ricerca.toLowerCase())

    const statoOk =
      mostraConclusi || !c.lavori_conclusi

    return nomeOk && statoOk
  })

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div
        style={{
          display: 'flex',
          gap: 8,
          flexWrap: 'wrap',
        }}
      >
        <input
          data-guida="ca-cerca" placeholder="Cerca cantiere..."
          value={ricerca}
          onChange={(e) => setRicerca(e.target.value)}
          style={inputStyle}
        />

        <button
          type="button"
          data-guida="ca-conclusi" onClick={() => setMostraConclusi(!mostraConclusi)}
          style={buttonSecondary}
        >
          {mostraConclusi
            ? 'Nascondi conclusi'
            : 'Mostra conclusi'}
        </button>
      </div>

      <select
        data-guida="ca-seleziona" value={value || ''}
        onChange={(e) => {
          const id = e.currentTarget.selectedOptions[0]?.dataset.cantiereId ?? ''
          onChange(e.target.value)
          onChangeId?.(id)
        }}
        style={inputStyle}
      >
        <option value="">Seleziona cantiere...</option>

        {cantieriFiltrati.map((c) => (
          <option key={c.id || c.nome} value={c.nome} data-cantiere-id={String(c.id ?? '')}>
            {c.lavori_conclusi ? 'Concluso · ' : 'In corso · '}
            {c.nome}
          </option>
        ))}
      </select>
    </div>
  )
}