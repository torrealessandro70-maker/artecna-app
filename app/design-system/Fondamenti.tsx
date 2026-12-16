'use client'
import { AlertTriangle, ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { euro, type Duplicato } from './contratti'

export function Stato({ children, tono = 'neutro' }: { children: ReactNode; tono?: 'neutro' | 'verde' | 'ambra' | 'rosso' | 'blu' }) {
  return <span className={`ds-stato ds-stato-${tono}`}>{children}</span>
}
export function Kpi({ titolo, centesimi, natura, nota, attivo, onApri }: { titolo: string; centesimi: number | null; natura: string; nota: string; attivo: boolean; onApri: () => void }) {
  return <button type="button" className="ds-kpi" aria-label={`${titolo}: ${euro(centesimi)}. Apri movimenti`} aria-pressed={attivo} onClick={onApri}>
    <span className="ds-kpi-top">{titolo}<ArrowUpRight size={17} aria-hidden="true" /></span>
    <strong className={centesimi === null ? 'ds-nondeterminato' : ''}>{euro(centesimi)}</strong>
    <Stato tono={natura === 'Previsto' ? 'ambra' : natura === 'Pagato' ? 'verde' : 'blu'}>{natura}</Stato><small>{nota}</small>
  </button>
}
export function AvvisoDuplicato({ valore, onApri, onAnnulla }: { valore: Duplicato; onApri: () => void; onAnnulla: () => void }) {
  const certo = valore.certezza === 'certo'
  return <section className={`ds-duplicato ${certo ? 'ds-duplicato-certo' : 'ds-duplicato-possibile'}`} aria-label="Verifica duplicato">
    <AlertTriangle size={23} aria-hidden="true" /><div><strong>{certo ? 'DUPLICATO RILEVATO' : 'Possibile duplicato · verifica necessaria'}</strong>
      <p>{valore.documento.titolo} · {euro(valore.centesimi)}</p><p>{certo ? 'La nuova creazione è bloccata. Apri la spesa già registrata.' : 'La somiglianza non prova una duplicazione. Conserva i controlli del motore canonico.'}</p>
      <div className="ds-azioni"><button type="button" onClick={onApri}>Apri spesa esistente</button><button type="button" onClick={onAnnulla}>Annulla</button><button type="button" disabled={certo} onClick={onAnnulla}>{certo ? 'Creazione bloccata' : 'Torna alla verifica'}</button></div>
    </div>
  </section>
}
