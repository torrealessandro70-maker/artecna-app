'use client'

import type { CSSProperties } from 'react'
import type { Cantiere } from '../types'
import SelectCantiere from './SelectCantiere'

type Props = {
  cantieri: Cantiere[]
  cantiereScheda: string | null
  setCantiereScheda: (value: string) => void
  setCantiereIdScheda: (id: string) => void

  inputStyle: CSSProperties
  buttonSecondary: CSSProperties
}

export default function EconomiaSelezioneCantierePanel({
  cantieri,
  cantiereScheda,
  setCantiereScheda,
  setCantiereIdScheda,
  inputStyle,
  buttonSecondary,
}: Props) {
  return (
    <SelectCantiere
      cantieri={cantieri}
      value={cantiereScheda || ''}
      onChange={setCantiereScheda}
      onChangeId={setCantiereIdScheda}
      inputStyle={{ ...inputStyle, padding: 8, width: '100%', maxWidth: 360, marginBottom: 15 }}
      buttonSecondary={buttonSecondary}
    />
  )
}
