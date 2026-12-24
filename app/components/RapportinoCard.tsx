'use client'

import { oreRapportino } from './oreRapportino'
import { IconaApp } from '../design/IconaApp'
import DateLabel from '../design/final/DateLabel';
import type { CSSProperties } from 'react'
import type { FotoCantiere, Rapportino } from '../types'
import RapportinoPrestazioniLetturaV1 from './RapportinoPrestazioniLetturaV1'

type Props = {
  rapportino: Rapportino
  index: number
  fotoCantiere: FotoCantiere[]
  setFotoRapportinoAperte: (foto: FotoCantiere[]) => void
  preparaModificaRapportino: (r: Rapportino) => void
  eliminaRapportino: (id?: string) => void | Promise<void>
  generaPdfRapportinoFotografico: (r: Rapportino) => void | Promise<void>
  buttonSecondary: CSSProperties
}

const normalizzaDataFotoRapportino = (valore?: string | null) =>
  String(valore || '').slice(0, 10)

export const fotoCollegataAlRapportino = (
  foto: FotoCantiere,
  rapportino: Rapportino
) => {
  const fotoRapportinoId = (foto as any).rapportino_id

  if (foto.allegato_v1_id) {
    return !!rapportino.id && fotoRapportinoId === rapportino.id
  }

  if (fotoRapportinoId && rapportino.id) {
    return String(fotoRapportinoId) === String(rapportino.id)
  }

  const stessoCantiere =
    String(foto.cantiere || '').trim() ===
    String(rapportino.cantiere || '').trim()
  const stessaData =
    normalizzaDataFotoRapportino(foto.data_foto) ===
    normalizzaDataFotoRapportino(rapportino.data)
  const categoriaCompatibile =
    !foto.categoria ||
    String(foto.categoria).toLowerCase() === 'rapportino'

  return stessoCantiere && stessaData && categoriaCompatibile
}

export const apriFotoRapportino = (
  fotoCollegate: FotoCantiere[],
  setFotoRapportinoAperte: (foto: FotoCantiere[]) => void
) => {
  if (fotoCollegate.length === 0) {
    alert('Nessuna foto collegata a questo rapportino')
    return
  }
  setFotoRapportinoAperte(fotoCollegate)
}
export default function RapportinoCard({
  rapportino: r,
  index,
  fotoCantiere,
  setFotoRapportinoAperte,
  preparaModificaRapportino,
  eliminaRapportino,
  generaPdfRapportinoFotografico,
  buttonSecondary,
}: Props) {
  const fotoCollegate = fotoCantiere.filter((foto) =>
    fotoCollegataAlRapportino(foto, r)
  )

  return (
    <div
      key={r.id || index}
      style={{
        padding: 12,
        border: '1px solid var(--ao-divider)',
        borderRadius: 8,
        background: 'var(--ao-surface)',
      }}
    >
      <strong>{r.cantiere}</strong> — <DateLabel value={r.data}/> — {oreRapportino(r.ore)} ore
      <br />
{r.compilato_da_nome && (
  <>
    <span style={{ color: 'var(--ao-muted)' }}>
      Compilato da: <strong>{r.compilato_da_nome}</strong>
    </span>
    <br />
  </>
)}
      {r.note}
      <div style={{ marginTop: 6, color: 'var(--ao-muted)' }}>
        Foto collegate: {fotoCollegate.length}
      </div>
      {r.versione_prestazioni === 1 && <p>
        Rapportino strutturato: usa «Modifica» per aprire l’editor condiviso.
        L’eliminazione completa V1 non è disponibile; prestazioni e collegamenti restano conservati.
      </p>}
      {r.versione_prestazioni === 1 && <RapportinoPrestazioniLetturaV1
        key={`${r.id}/${r.cantiere_id}/${r.data}`} rapportino={r} />}

      <div style={{ marginTop: 8 }}>
        <button
          onClick={() => preparaModificaRapportino(r)}
          style={buttonSecondary}
        >
          Modifica
        </button>

        <button
          onClick={() => apriFotoRapportino(fotoCollegate, setFotoRapportinoAperte)}
          style={{
            ...buttonSecondary,
            marginLeft: 6,
            backgroundColor: 'var(--ao-action)',
            color: 'var(--ao-on-action)',
          }}
        >
          <IconaApp nome="Camera" /> Apri foto
        </button>

        <button
          disabled={r.versione_prestazioni === 1}
          onClick={() => eliminaRapportino(r.id)}
          style={{
            marginLeft: 8,
            padding: '10px 14px',
            backgroundColor: 'var(--ao-negative-bg)',
            color: 'var(--ao-negative)',
            border: 'none',
            borderRadius: 8,
            cursor: 'pointer',
            fontWeight: 600,
          }}
        >
          Elimina
        </button>

        <button
          onClick={() => generaPdfRapportinoFotografico(r)}
          style={{
            ...buttonSecondary,
            marginLeft: 6,
            backgroundColor: 'var(--ao-action)',
            color: 'var(--ao-on-action)',
          }}
        >
          <IconaApp nome="FileText" /> PDF foto
        </button>
      </div>
    </div>
  )
}
