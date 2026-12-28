'use client'

import type { CSSProperties, RefObject } from 'react'
import { accontiCaricati, messaggioAcconti, type StatoAcconti } from '../engines/economia/accontiCantiere'

type Props = {
  comandoFascicolo?: RefObject<HTMLButtonElement | null>
  totaleAccontiCantiere: number | null
  residuoDaIncassare: number | null
  statoAcconti: StatoAcconti
  authDisponibile: boolean
  mostraAcconti: boolean
  buttonSecondary: CSSProperties
  formatMoney: (value: number) => string
  onGestisci: () => void | Promise<void>
}

export default function AccontiSalPanel({
  comandoFascicolo,
  totaleAccontiCantiere,
  residuoDaIncassare,
  statoAcconti,
  authDisponibile,
  mostraAcconti,
  buttonSecondary,
  formatMoney,
  onGestisci,
}: Props) {
  const azione = comandoFascicolo ? 'Gestione acconti' : 'Gestisci acconti'
  return (
    <div style={comandoFascicolo ? {
      display: 'flex', flexWrap: 'wrap', gap: '10px 20px', alignItems: 'center',
      padding: 12, marginBottom: 16, border: '1px solid var(--ao-border)', borderRadius: 10,
      background: 'var(--ao-soft)', color: 'var(--ao-text)', overflowWrap: 'anywhere',
    } : { padding: 12, border: '1px solid #ddd', borderRadius: 8 }}>
      <span data-guida="sa-acconti-registrati">
        <strong>Acconti registrati:</strong>{' '}
        {accontiCaricati(statoAcconti) && totaleAccontiCantiere !== null
          ? formatMoney(totaleAccontiCantiere)
          : <span role={statoAcconti === 'errore' ? 'alert' : 'status'}>{messaggioAcconti(statoAcconti)}</span>}
      </span>
      <button data-guida="sa-gestisci-acconti"
        ref={comandoFascicolo}
        type="button"
        aria-expanded={mostraAcconti && accontiCaricati(statoAcconti)}
        disabled={!authDisponibile || statoAcconti === 'caricamento'}
        onClick={onGestisci}
        style={comandoFascicolo ? {
          ...buttonSecondary, order: -1, minHeight: 44, maxWidth: '100%',
          backgroundColor: 'var(--ao-action)', color: 'var(--ao-on-action)',
          borderColor: 'var(--ao-action)', fontSize: '1rem',
        } : { ...buttonSecondary, marginLeft: 10 }}
      >
        {statoAcconti === 'errore' ? 'Ricarica acconti' : mostraAcconti && accontiCaricati(statoAcconti) ? 'Nascondi' : azione}
      </button>

      {!authDisponibile && <p role="status">Lettura disponibile dopo la verifica della sessione.</p>}
      {residuoDaIncassare !== null && accontiCaricati(statoAcconti) && <div data-guida="sa-residuo-acconti" style={{ marginTop: comandoFascicolo ? 0 : 10 }}>
        <strong>Residuo su acconti registrati:</strong>{' '}
        <span
          style={{
            color: comandoFascicolo ? 'var(--ao-text)' :
              residuoDaIncassare > 0
                ? 'var(--ao-negative)'
                : residuoDaIncassare === 0
                ? 'var(--ao-positive)'
                : '#f59e0b',
            fontWeight: 700,
          }}
        >
          {formatMoney(residuoDaIncassare)}
        </span>
      </div>}
    </div>
  )
}
