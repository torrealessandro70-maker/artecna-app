'use client'

import dynamic from 'next/dynamic'
import { useState, type CSSProperties } from 'react'
import { IconaApp } from '../design/IconaApp'
import { formato3D, formatiLocali } from '../quaderno-locale/fileLocale'
import { useAvvisoModulo, useModulo } from './avvio/ModuliAbbonamento'

const Locale = dynamic(() => import('../quaderno-locale/QuadernoLocale'), {
  ssr: false, loading: () => <span role="status">Apertura del Quaderno locale…</span>
})

type Props = {
  stile: CSSProperties
  disabilitato: boolean
  nelQuadernoLocale?: (file: File) => void
}

export default function ApriFileQuaderno({ stile, disabilitato, nelQuadernoLocale }: Props) {
  const [documento, seleziona] = useState<File>()
  const incluso = useModulo()
  const avvisa = useAvvisoModulo()
  function apri(file?: File) {
    if (!file || disabilitato || documento) return
    if (formato3D(file.name) && !incluso('quaderno3D')) {
      avvisa('quaderno3D')
      return
    }
    if (nelQuadernoLocale) nelQuadernoLocale(file)
    else seleziona(file)
  }
  const bloccato = disabilitato || !!documento
  return <>
    <label data-guida="qu-file" role="button" aria-disabled={bloccato} tabIndex={bloccato ? -1 : 0}
      title="Apri sul dispositivo un Quaderno 2D (.artecna), un modello 3D (.json) o SketchUp (.skp)"
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          e.currentTarget.querySelector('input')?.click()
        }
      }} style={stile}>
      <IconaApp nome="FolderOpen" /> Apri da file
      <input aria-label="Apri da file" type="file" accept={formatiLocali} hidden disabled={bloccato}
        onChange={e => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          apri(file)
        }}/>
    </label>
    {documento && <Locale iniziale={documento} chiudi={() => seleziona(undefined)}/>}
  </>
}
