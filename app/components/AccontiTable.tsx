'use client'
import { IconaApp } from '../design/IconaApp'
import IncassiLordiPanel from './IncassiLordiPanel'
import ContrattoFiscalePanel from './ContrattoFiscalePanel'
import type { CSSProperties } from 'react'
import { propostaAcconto, type AccontoPersistito } from '../engines/economia/compilazioneAcconto'
import { selezionaAcconti, type RigaAcconto } from '../engines/economia/accontiCantiere'

type AccontiTableProps = {
  acconti: RigaAcconto[]
  cantiereScheda: string
  cantiereId?: string
  economiaDataDa: string
  economiaDataA: string
  excelTable: CSSProperties
  excelTh: CSSProperties
  excelTd: CSSProperties
  buttonSecondary: CSSProperties
  formatMoney: (value: number) => string
  onModifica: (acconto: RigaAcconto) => void
  onElimina: (acconto: RigaAcconto) => void
}

export default function AccontiTable({
  acconti,
  cantiereScheda,
  cantiereId,
  economiaDataDa,
  economiaDataA,
  excelTable,
  excelTh,
  excelTd,
  buttonSecondary,
  formatMoney,
  onModifica,
  onElimina,
}: AccontiTableProps) {
  const righe = selezionaAcconti(acconti, cantiereScheda, cantiereId, economiaDataDa, economiaDataA)

  if (righe.length === 0) {
    return <p>{economiaDataDa || economiaDataA ? 'Nessun acconto nel periodo selezionato.' : 'Nessun acconto registrato.'}</p>
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={excelTable}>
        <thead>
          <tr>
            <th style={excelTh}>Data</th>
            <th style={excelTh}>Descrizione</th>
            <th style={excelTh}>Importo</th>
            <th style={excelTh}>Metodo</th>
            <th style={excelTh}>Nota</th>
            <th style={excelTh}>Azioni</th>
          </tr>
        </thead>

        <tbody>
          {righe.map((a, i) => (
            <tr key={a.id || i}>
              <td style={excelTd}>{a.data_incasso || '-'}</td>

              <td style={excelTd}>
                {a.descrizione || 'Acconto'}
              </td>

              <td style={excelTd}>
                <strong>
                  {formatMoney(Number(a.importo || 0))}
                </strong>
              </td>

              <td style={excelTd}>
                {a.metodo || '-'}
              </td>

              <td style={excelTd}>
                {a.nota || '-'}
              </td>

              <td style={excelTd}>
                {a.id && <ContrattoFiscalePanel key={`${a.id}:${(a as AccontoPersistito).compilazione_unica?.richiesta ?? ''}`} id={a.id} acconto dataIncasso={a.data_incasso} descrizione={a.descrizione} proposta={propostaAcconto(a as AccontoPersistito)} />}
                {a.id && a.cantiere_id && <IncassiLordiPanel key={`${a.id}:${(a as AccontoPersistito).compilazione_unica?.richiesta ?? ''}`} id={a.id} contesto="acconto" netto={a.importo} accontoPersistito={a as AccontoPersistito} />}
                <button data-guida="sa-modifica-acconto" aria-label="Modifica acconto" title="Modifica acconto" data-visual-action="secondary" data-ao-compact=""
                  onClick={() => onModifica(a)}
                  style={buttonSecondary}
                >
                  <IconaApp nome="Pencil" />
                </button>

                <button data-guida="sa-elimina-acconto" aria-label="Elimina acconto" title="Elimina acconto" data-visual-action="destructive" data-ao-compact=""
                  onClick={() => onElimina(a)}
                  style={{
                    ...buttonSecondary,
                    backgroundColor: 'var(--ao-negative-bg)',
                    color: 'var(--ao-negative)',
                    marginLeft: 6,
                  }}
                >
                  <IconaApp nome="Trash2" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
