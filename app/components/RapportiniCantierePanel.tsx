'use client'

import { useModulo } from './avvio/ModuliAbbonamento'
import { IconaApp } from '../design/IconaApp'
import { useEffect, useRef, useState, type ComponentProps } from 'react'
import type { Cantiere, Rapportino } from '../types'
import RapportinoForm from './RapportinoForm'
import RapportiniTable from './RapportiniTable'

type Props = {
  cantiere: Cantiere
  rapportini: Rapportino[]
  formProps: Omit<ComponentProps<typeof RapportinoForm>, 'onClose'> & { onNuovoStrutturato?: (cantiereId?: string) => void }
  resetFormRapportino: () => void
  preparaModificaRapportino: (rapportino: Rapportino) => void
  eliminaRapportino: (id?: string) => void | Promise<void>
  generaPdfRapportinoFotografico: (rapportino: Rapportino) => void | Promise<void>
}

export default function RapportiniCantierePanel({
  cantiere, rapportini, formProps, resetFormRapportino, preparaModificaRapportino,
  eliminaRapportino, generaPdfRapportinoFotografico,
}: Props) {
  const incluso = useModulo()
  const [mostraForm, setMostraForm] = useState(false)
  const formRef = useRef<HTMLDivElement>(null)
 const rapportiniCantiere = cantiere.id && cantiere.nome
  ? rapportini
      .filter((r) =>
        r.cantiere_id
          ? r.cantiere_id === cantiere.id
          : r.cantiere === cantiere.nome
      )
      .sort((a, b) =>
        String(b.data || '').localeCompare(String(a.data || ''))
      )
  : []

  useEffect(() => {
    if (mostraForm) formRef.current?.focus()
  }, [mostraForm])

  if (!incluso('rapportini') && !mostraForm) return <p role="status">Rapportini non inclusi nell’abbonamento.</p>
  return (
    <section aria-label="Rapportini del cantiere" style={{ border: '1px solid var(--ao-divider)', borderRadius: 'var(--ao-radius)', background: 'var(--ao-surface)', overflow: 'hidden' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 18 }}>
        <h4 style={{ margin: 0, fontSize: 18, color: 'var(--ao-text)' }}>Rapportini del cantiere</h4>
        {incluso('rapportini') && <button data-guida="ca-nuovo-rapportino" data-visual-action="primary" type="button" style={{ ...formProps.buttonPrimary, minHeight: 44 }} onClick={() => {
          if (formProps.onNuovoStrutturato) { formProps.onNuovoStrutturato(cantiere.id); return }
          resetFormRapportino()
          formProps.setCantiereRapporto(cantiere.nome)
          setMostraForm(true)
        }}>
          <IconaApp nome="Plus" /> Aggiungi rapportino
        </button>}
      </div>
      {mostraForm && (
        <div ref={formRef} tabIndex={-1} style={{ padding: '0 18px 18px' }}>
          <RapportinoForm
            {...formProps}
            operaiRapportino={formProps.rapportinoInModifica === null ? formProps.operaiRapportino : undefined}
            onChangeOperaiRapportino={formProps.rapportinoInModifica === null ? formProps.onChangeOperaiRapportino : undefined}
            onApplicaOperaiRiconosciuti={formProps.rapportinoInModifica === null ? formProps.onApplicaOperaiRiconosciuti : undefined}
            onClose={() => setMostraForm(false)}
          />
        </div>
      )}
      {!incluso('rapportini') ? null : rapportiniCantiere.length === 0 ? (
        <p style={{ padding: '0 18px 18px', color: 'var(--ao-muted)' }}>Nessun rapportino registrato per questo cantiere.</p>
      ) : (
        <RapportiniTable
          rapportini={rapportiniCantiere}
          mostraCantiere={false}
          fotoCantiere={formProps.fotoCantiere}
          setFotoRapportinoAperte={formProps.setFotoRapportinoAperte}
          onModifica={(rapportino) => {
            preparaModificaRapportino(rapportino)
            if ((rapportino.versione_prestazioni ?? 0) < 1) setMostraForm(true)
            formRef.current?.focus()
          }}
          eliminaRapportino={eliminaRapportino}
          generaPdfRapportinoFotografico={generaPdfRapportinoFotografico}
        />
      )}
    </section>
  )
}
