'use client'

import { statoFattura } from '../engines/contabilita-ditta/filtriIncassi'
import DateLabel from '../design/final/DateLabel';
import { scegliSituazione, situazioneDichiarata } from '../engines/contabilita-ditta/dichiarazioniIncassi'
import { problemiOperazione, residuoImpresa, statiIncasso, type FatturaImpresa, type OperazioneIncasso } from '../engines/contabilita-ditta/incassiImpresa'

const euro = (n: number | null) => n === null ? 'Da verificare' : (n / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' })
export default function IncassiSempliciTable({ righe, filtriAttivi, disabled, onSelect, onChange }: {
  filtriAttivi?: boolean
  righe: { key: string; fattura: FatturaImpresa; operazione: OperazioneIncasso; selezionata: boolean; problema?: string }[]
  disabled: boolean; onSelect: (key: string, value: boolean) => void; onChange: (key: string, op: OperazioneIncasso) => void
}) {
  return <section aria-label="Situazione incassi delle fatture">
    <p>Indica quanto hai effettivamente ricevuto. La conferma registra la tua dichiarazione, distinta dalla verifica documentale e dallo stato SdI. Nessuna data di pagamento viene inventata.</p>
    {!filtriAttivi && <button type="button" disabled={disabled} onClick={() => { for (const r of righe) if (!r.problema && (residuoImpresa(r.fattura) ?? 0) > 0) { onChange(r.key, scegliSituazione(r.operazione, r.fattura, 'interamente_incassata')); onSelect(r.key, true) } }}>Seleziona come interamente incassate</button>}
    <div style={{ overflowX: 'auto', maxWidth: '100%' }}><table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <caption>Selezione cumulativa · i documenti già riconciliati non generano nuovi pagamenti</caption>
      <thead><tr>{['Includi', 'Fattura / cliente', 'Totale', 'Situazione incasso'].map(h => <th key={h} scope="col" style={{ textAlign: 'left', padding: 8 }}>{h}</th>)}</tr></thead>
      <tbody>{righe.map(r => {
        const f = r.fattura, residuo = residuoImpresa(f), s = situazioneDichiarata(f), completa = residuo === 0 || (filtriAttivi && statoFattura(f) === 'Incassate')
        return <tr key={r.key} style={{ borderTop: '1px solid var(--ao-border)' }}>
          <td><input type="checkbox" aria-label={`Includi ${f.numero} del ${f.data}`} disabled={disabled || !!r.problema || (filtriAttivi && !f.data) || completa || residuo === null} checked={r.selezionata} onChange={e => onSelect(r.key, e.target.checked)} /></td>
          <th scope="row" style={{ padding: 8, textAlign: 'left', overflowWrap: 'anywhere' }}>{f.numero} · <DateLabel value={f.data}/><br />{f.cliente}<br /><small>Storico dichiarato: {euro(s.dichiarato)} · Quote: {euro(s.quote)}</small></th>
          <td style={{ padding: 8 }}>{euro(f.totale === null ? null : Math.round(f.totale * 100))}</td>
          <td style={{ padding: 8 }}>{completa ? <p>{residuo === 0 ? 'Già riconciliata · residuo zero' : 'Incassata · dichiarata per intero'}</p> : <>
            {filtriAttivi && statoFattura(f) === 'Da incassare' && <p>Da incassare: {euro(s.residuoDichiarato)}</p>}
            <select aria-label={`Situazione ${f.numero} del ${f.data}`} disabled={disabled || !!r.problema || residuo === null} value={r.operazione.stato} onChange={e => onChange(r.key, scegliSituazione(r.operazione, f, e.target.value as OperazioneIncasso['stato']))} style={{ minHeight: 44, maxWidth: '100%' }}>{statiIncasso.map(([v, label]) => <option key={v} value={v}>{(f.totale ?? 0) < 0 ? label.replace('incassata', 'rimborsata') : label}</option>)}</select>
            {r.operazione.stato === 'parzialmente_incassata' && <label>Importo ricevuto oltre le quote già registrate (€)<input aria-label={`Importo parziale ${f.numero} del ${f.data}`} inputMode="decimal" value={r.operazione.quota} disabled={disabled} onChange={e => onChange(r.key, { ...r.operazione, quota: e.target.value, documentata: false })} style={{ minHeight: 44, width: '100%' }} /></label>}
            {r.operazione.stato === 'interamente_incassata' && <p>Quota dichiarata proposta: {euro(residuo)}</p>}
          </>}{!completa && problemiOperazione({ ...r.operazione, documentata: false }, f, []).map(p => <p role="alert" key={p}>{p}</p>)}{r.problema && <p role="alert">{r.problema}. Le altre fatture restano selezionabili.</p>}</td>
        </tr>
      })}</tbody>
    </table></div>
  </section>
}
